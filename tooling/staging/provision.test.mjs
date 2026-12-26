// Who may reach the backup job (story 11.7), and production's provisioning
// (story 19.1): runs provision.sh against a fake `gcloud` that keeps IAM
// policies in a file and a fake `gh` (../testing/fake-providers.mjs), and checks what
// it leaves behind. It proves the script's logic, not Google's: that a deployment
// still works with these permissions is a staging check
// (docs/staging-checklist.md).
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { parse } from "yaml";
import {
  installCommands,
  runScript,
  startProviders,
} from "../testing/fake-providers.mjs";

const TOOLING = fileURLToPath(new URL("..", import.meta.url));
const account = (name) => `serviceAccount:${name}@p.iam.gserviceaccount.com`;
const DEPLOY = account("gha-deploy");
const DEVELOPER = "roles/run.developer";
const SERVICE = "run services portfolio-api-staging";
const JOB = "run jobs portfolio-backup-staging";
const PROJECT = "projects p";

// One policy row per line in $FAKE/policies: `<group> <resource>|role|member`.
// A command whose text contains $FAKE/refuse fails. Everything that is not
// about IAM succeeds with the shortest answer the script accepts. Plain bash,
// because one run makes about sixty calls.
const FAKE_GCLOUD = String.raw`#!/bin/bash
text="$*"
echo "$text" >>"$FAKE/log"
if [ -s "$FAKE/refuse" ] && [[ "$text" = *"$(<"$FAKE/refuse")"* ]]; then exit 1; fi
group="" key="" verb="" role="" member=""
for arg; do
  case "$arg" in
  --role=*) role="${"$"}{arg#--role=}" ;;
  --member=*) member="${"$"}{arg#--member=}" ;;
  --*) ;;
  *-iam-policy | *-iam-policy-binding) verb="$arg" ;;
  *) if [ -z "$verb" ]; then group+="$arg "; else key="$group$arg"; fi ;;
  esac
done
row="$key|$role|$member" found=0 kept=()
if [ -n "$verb" ]; then
  while IFS= read -r line; do
    if [ "$line" = "$row" ]; then found=1; else kept+=("$line"); fi
    if [ "$verb" = get-iam-policy ] && [ "${"$"}{line%%|*}" = "$key" ]; then
      line="${"$"}{line#*|}"
      printf '%s\t%s\n' "${"$"}{line%%|*}" "${"$"}{line#*|}"
    fi
  done <"$FAKE/policies"
  case "$verb" in
  add-*) [ "$found" = 1 ] || echo "$row" >>"$FAKE/policies" ;;
  remove-*)
    [ "$found" = 1 ] || exit 1
    printf '%s\n' "${"$"}{kept[@]}" >"$FAKE/policies"
    ;;
  esac
  exit 0
fi
case "$text" in
# The project of the other environment is recognised by its API account.
*"service-accounts describe api-"*)
  [[ "$text" = *"$(<"$FAKE/project")@"* ]] || exit 1 ;;
"projects describe staging-p"*) echo 2 ;;
*projectNumber*) echo 1 ;;
*status.url*) echo "https://api.example.run.app" ;;
*"value(cleanupPolicies)"*) [ ! -s "$FAKE/cleanup" ] || echo policies ;;
*set-cleanup-policies*)
  for arg; do case "$arg" in --policy=*) cat "${"$"}{arg#--policy=}" >"$FAKE/cleanup" ;; esac; done ;;
*billingAccountName*) echo billingAccounts/A ;;
"auth print-access-token"*) echo token ;;
"monitoring uptime list-configs"*)
  [ ! -s "$FAKE/uptime" ] || echo projects/p/uptimeCheckConfigs/check-1 ;;
"monitoring uptime create"*) echo "$text" >"$FAKE/uptime" ;;
"monitoring policies list"*) [ ! -s "$FAKE/alert" ] || echo projects/p/alertPolicies/1 ;;
"monitoring policies create"*)
  for arg; do case "$arg" in --policy=*) echo "${"$"}{arg#--policy=}" >"$FAKE/alert" ;; esac; done ;;
*image_summary.digest*) echo "sha256:${"0".repeat(64)}" ;;
*"docker images describe"*) exit 1 ;;
"billing budgets list"* | "secrets versions list"*) echo one ;;
esac
`;

// Reads the token of `docker login` as the real one does: otherwise the script's
// pipe breaks whenever this command ends first.
const FAKE_DOCKER = `#!/bin/sh
echo "$*" >>"$FAKE/docker"
[ "$1" != login ] || cat >/dev/null
`;

// The two Monitoring calls gcloud has no released command for.
const FAKE_CURL = String.raw`#!/bin/bash
cat >/dev/null
method="" out="" body="" url="${"$"}{@: -1}"
while [ "$#" -gt 0 ]; do
  case "$1" in --request) method="$2" ;; --output) out="$2" ;; --data) body="$2" ;; esac
  shift
done
echo "curl $method $url" >>"$FAKE/log"
channel=projects/p/notificationChannels/5
case "$method ${"$"}{url##*/}" in
"GET notificationChannels"*)
  if [ -s "$FAKE/channel" ]; then jq --arg name "$channel" '{notificationChannels: [. + {name: $name}]}' "$FAKE/channel"
  else echo '{}'; fi >"$out" ;;
"POST notificationChannels") echo "$body" >"$FAKE/channel"; echo "{\"name\": \"$channel\"}" >"$out" ;;
"GET alertPolicies"*) jq '{alertPolicies: [.]}' "$FAKE/alert" >"$out" ;;
*) printf 404; exit 0 ;;
esac
printf 200
`;

let dir;
let providers;
let world;
beforeAll(async () => {
  providers = await startProviders();
});
afterAll(() => providers.close());
const lines = (name) =>
  readFileSync(path.join(dir, name), "utf8").split("\n").filter(Boolean);
const read = () => {
  const policies = {};
  for (const line of lines("policies")) {
    const [key, role, member] = line.split("|");
    (policies[key] ??= []).push([role, member]);
  }
  return { policies, log: lines("log") };
};

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "pf-provision-"));
  mkdirSync(path.join(dir, "bin"));
  for (const [name, body] of [
    ["gcloud", FAKE_GCLOUD],
    ["curl", FAKE_CURL],
    ["docker", FAKE_DOCKER],
  ]) {
    writeFileSync(path.join(dir, "bin", name), body);
    chmodSync(path.join(dir, "bin", name), 0o755);
  }
  installCommands(path.join(dir, "bin"), ["gh"]);
  for (const folder of ["staging", "backup"]) {
    cpSync(path.join(TOOLING, folder), path.join(dir, folder), {
      recursive: true,
    });
  }
  recipient("recipient.txt", "q");
  recipient("recipient.staging.txt", "s");
});
/** Puts one public key, or none, into a recipient file of the copy. */
const recipient = (file, letter) =>
  writeFileSync(
    path.join(dir, "backup", file),
    letter ? `age1${letter.repeat(58)}\n` : "# none yet\n",
  );

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const provision = (step, env = {}) =>
  runScript(path.join(dir, "staging/provision.sh"), [step], {
    PATH: `${path.join(dir, "bin")}:${process.env.PATH}`,
    FAKE: dir,
    FAKE_URL: world.url,
    GCP_PROJECT_ID: "p",
    GITHUB_REPOSITORY: "owner/repo",
    PROVISION_ENVIRONMENT: "staging",
    NEON_DIRECT_HOST: "ep-x.eu-central-1.aws.neon.tech",
    BACKUP_R2_ENDPOINT: `https://${"0".repeat(32)}.eu.r2.cloudflarestorage.com`,
    ...env,
  });

/** Staging's policies as story 4.1 left them, read on 2026-12-23. */
const BEFORE = {
  [PROJECT]: [
    ["roles/owner", "user:owner@example.org"],
    [DEVELOPER, DEPLOY],
    ["roles/run.serviceAgent", "serviceAccount:agent@example.org"],
  ],
  [SERVICE]: [["roles/run.invoker", "allUsers"]],
  "artifacts repositories portfolio": [
    ["roles/artifactregistry.reader", DEPLOY],
  ],
  "iam service-accounts api-staging@p.iam.gserviceaccount.com": [
    ["roles/iam.serviceAccountUser", DEPLOY],
  ],
};
function start(
  policies = BEFORE,
  { refuse = "", project = "api-staging", github = {} } = {},
) {
  const rows = Object.entries(policies).flatMap(([key, grants]) =>
    grants.map((grant) => `${[key, ...grant].join("|")}\n`),
  );
  writeFileSync(path.join(dir, "policies"), rows.join(""));
  writeFileSync(path.join(dir, "log"), "");
  writeFileSync(path.join(dir, "refuse"), refuse);
  writeFileSync(path.join(dir, "project"), project);
  world = providers.world({ github });
  for (const name of ["uptime", "alert", "channel", "cleanup"]) {
    rmSync(path.join(dir, name), { force: true });
  }
}
const changes = () =>
  read().log.filter((line) => /(add|remove)-iam-policy-binding/.test(line));
/** Every resource whose policy names the member, with its roles there. */
const reach = (member) =>
  Object.fromEntries(
    Object.entries(read().policies)
      .map(([key, rows]) => [
        key,
        rows.filter((row) => row[1] === member).map((row) => row[0]),
      ])
      .filter(([, roles]) => roles.length > 0),
  );
/** Everything gha-deploy may reach once its access is limited. */
const LIMITED = {
  [SERVICE]: [DEVELOPER],
  "artifacts repositories portfolio": ["roles/artifactregistry.reader"],
  "iam service-accounts api-staging@p.iam.gserviceaccount.com": [
    "roles/iam.serviceAccountUser",
  ],
};

describe("provision.sh deploy-access", () => {
  it("moves Cloud Run Developer from the project to the service, in that order, and changes nothing else", async () => {
    start();
    expect(await provision("deploy-access")).toMatchObject({ status: 0 });
    expect(reach(DEPLOY)).toEqual(LIMITED);
    expect(read().policies[PROJECT]).toEqual(
      BEFORE[PROJECT].filter(([, member]) => member !== DEPLOY),
    );
    expect(read().policies[SERVICE]).toContainEqual([
      "roles/run.invoker",
      "allUsers",
    ]);
    expect(changes()).toEqual([
      expect.stringMatching(/^run services add-iam-policy-binding /),
      expect.stringMatching(/^projects remove-iam-policy-binding /),
    ]);
  });

  it("can be repeated", async () => {
    start();
    await provision("deploy-access");
    const { policies } = read();
    expect(await provision("deploy-access")).toMatchObject({ status: 0 });
    expect(read().policies).toEqual(policies);
  });

  it("keeps the project-wide grant when the service's cannot be made", async () => {
    start(BEFORE, { refuse: "run services add-iam-policy-binding" });
    expect((await provision("deploy-access")).status).not.toBe(0);
    expect(read().policies).toEqual(BEFORE);
  });

  it("names another project-wide role of a CI account, and leaves it", async () => {
    const other = ["roles/editor", account("gha-image-push")];
    start({ ...BEFORE, [PROJECT]: [...BEFORE[PROJECT], other] });
    const { status, stderr } = await provision("deploy-access");
    expect(status).toBe(1);
    expect(stderr).toContain(other.join("\t"));
    expect(read().policies[PROJECT]).toContainEqual(other);
  });
});

describe("provision.sh gcp", () => {
  it("gives gha-deploy the same access on a new project, never a project-wide role", async () => {
    start({});
    const { status, output } = await provision("gcp");
    expect(status, output).toBe(0);
    expect(reach(DEPLOY)).toEqual(LIMITED);
    expect(read().log.join("\n")).not.toContain(
      "projects add-iam-policy-binding",
    );
  });
});

describe("provision.sh backup, the key each environment encrypts to", () => {
  const backup = async (environment) => {
    const env = { PROVISION_ENVIRONMENT: environment };
    start(
      { [PROJECT]: [["roles/owner", "user:owner@example.org"]] },
      { project: `api-${environment}` },
    );
    await provision("deploy-access", env);
    writeFileSync(path.join(dir, "log"), "");
    writeFileSync(path.join(dir, "docker"), "");
    return provision("backup", env);
  };

  it.each([
    ["staging", "recipient.staging.txt"],
    ["production", "recipient.txt"],
  ])("builds %s's image with %s", async (environment, file) => {
    const { status, output } = await backup(environment);
    expect(status, output).toBe(0);
    const builds = lines("docker").filter((line) => line.startsWith("build "));
    expect(builds).toHaveLength(1);
    expect(builds[0]).toContain(`--build-arg RECIPIENT=${file} `);
  });

  it.each([
    ["staging", "the same key in both files", ["q", "q"], "the same key"],
    ["production", "the same key in both files", ["q", "q"], "the same key"],
    ["staging", "no key of its own", ["q", ""], "recipient.staging.txt must"],
    ["production", "no key of its own", ["", "s"], "recipient.txt must"],
  ])(
    "stops for %s with %s, before any change",
    async (environment, _what, [production, staging], message) => {
      recipient("recipient.txt", production);
      recipient("recipient.staging.txt", staging);
      const { status, stderr } = await backup(environment);
      expect(status).toBe(1);
      expect(stderr).toContain(message);
      expect(lines("docker")).toEqual([]);
      expect(
        lines("log").filter(
          (line) => !/get-iam-policy|accounts describe/.test(line),
        ),
      ).toEqual([]);
    },
  );

  // Story 19.4 deletes staging's file and this test.
  it("has a key for staging that is not production's", () => {
    const keys = (file) =>
      readFileSync(path.join(TOOLING, "backup", file), "utf8").match(
        /^age1[a-z0-9]{58}$/gm,
      ) ?? [];
    const staging = keys("recipient.staging.txt");
    expect(staging).toHaveLength(1);
    expect(keys("recipient.txt")).not.toContain(staging[0]);
  });
});

describe("provision.sh backup", () => {
  it.each([
    ["gha-deploy", DEVELOPER],
    ["gha-image-pull", "roles/viewer"],
    ["api-staging", "roles/run.invoker"],
  ])("does nothing while %s holds %s on the project", async (name, role) => {
    start();
    await provision("deploy-access");
    const { policies } = read();
    policies[PROJECT].push([role, account(name)]);
    start(policies);
    const { status, stderr } = await provision("backup");
    expect(status).toBe(1);
    expect(stderr).toContain("deploy-access");
    // Reads only: whose project it is, and the policies.
    expect(
      read().log.filter(
        (line) => !/get-iam-policy|accounts describe/.test(line),
      ),
    ).toEqual([]);
  });

  it("leaves gha-deploy without any way to the job, its account, its secrets or its images", async () => {
    start();
    await provision("deploy-access");
    const { status, output } = await provision("backup");
    expect(status, output).toBe(0);
    expect(reach(DEPLOY)).toEqual(LIMITED);
    expect(read().policies[JOB]).toEqual([
      ["roles/run.invoker", account("backup-start-staging")],
    ]);
    expect(reach(account("api-staging"))).toEqual({});
    // Repeating it changes no policy.
    const { policies } = read();
    expect(await provision("backup")).toMatchObject({ status: 0 });
    expect(read().policies).toEqual(policies);
  });

  it.each([
    [JOB, "the job"],
    [
      "iam service-accounts backup-staging@p.iam.gserviceaccount.com",
      "the account",
    ],
    ["artifacts repositories portfolio-backup", "the repository"],
    ["secrets staging-backup-r2-secret-access-key", "the secret"],
  ])(
    "stops before the schedule when %s is open to CI",
    async (resource, what) => {
      start();
      await provision("deploy-access");
      const { policies } = read();
      policies[resource] = [["roles/some.role", DEPLOY]];
      start(policies);
      const { status, stderr } = await provision("backup");
      expect(status).toBe(1);
      expect(stderr).toContain(what);
      expect(stderr).toContain(DEPLOY);
      expect(read().log.join("\n")).not.toContain("scheduler jobs create");
    },
  );
});

const PRODUCTION = { PROVISION_ENVIRONMENT: "production" };
const EMPTY = { environments: {}, rulesets: [], variables: {}, secrets: {} };
const github = () => world.github;
const produce = (step, env = {}) => provision(step, { ...PRODUCTION, ...env });

describe("PROVISION_ENVIRONMENT (story 19.1)", () => {
  it.each([undefined, "", "Production", "prod", "staging "])(
    "has no default and takes no other name (%j): nothing runs",
    async (value) => {
      start();
      const { status, stderr } = await provision("gcp", {
        PROVISION_ENVIRONMENT: value,
      });
      expect(status).toBe(2);
      expect(stderr).toContain("PROVISION_ENVIRONMENT must be");
      expect(read().log).toEqual([]);
    },
  );

  it.each([
    ["production", "api-staging"],
    ["staging", "api-production"],
  ])(
    "refuses to provision %s in the project that has %s",
    async (name, project) => {
      for (const step of ["gcp", "github", "media", "image-registry", "auth"]) {
        start(BEFORE, { project });
        const { status, stderr } = await provision(step, {
          PROVISION_ENVIRONMENT: name,
          TRUST_PROXY_HOPS: "1",
        });
        expect(status, step).toBe(1);
        expect(stderr).toContain("'s project (it has the account");
        expect(changes()).toEqual([]);
        expect(github()).toEqual(EMPTY);
      }
    },
  );

  it("names every production resource after production, never after staging", async () => {
    start({}, { project: "api-production" });
    for (const step of ["gcp", "github", "media", "backup"]) {
      const { status, output } = await produce(step, { TRUST_PROXY_HOPS: "1" });
      expect(status, `${step}: ${output}`).toBe(0);
    }
    // The first call of each step asks whose project it is.
    const log = read().log.filter(
      (line) => !line.includes("service-accounts describe api-staging@"),
    );
    expect(log.length).toBeGreaterThan(50);
    expect(log.join("\n")).not.toMatch(/staging/);
    expect(Object.keys(read().policies).join("\n")).not.toMatch(/staging/);
    expect(JSON.stringify(github())).not.toMatch(/staging/i);
    expect(read().policies["run services portfolio-api-production"]).toEqual([
      ["roles/run.invoker", "allUsers"],
      [DEVELOPER, DEPLOY],
    ]);
  });
});

describe("provision.sh for production (story 19.1)", () => {
  const EDITOR = [
    "roles/editor",
    "serviceAccount:123-compute@developer.gserviceaccount.com",
  ];
  const AGENT = [
    "roles/editor",
    "serviceAccount:123@cloudservices.gserviceaccount.com",
  ];

  it("takes Editor from the default compute account only, and leaves staging's", async () => {
    start({ [PROJECT]: [EDITOR, AGENT] }, { project: "api-production" });
    expect(await produce("gcp")).toMatchObject({ status: 0 });
    expect(read().policies[PROJECT]).toEqual([AGENT]);
    start({ [PROJECT]: [EDITOR, AGENT] });
    expect(await provision("gcp")).toMatchObject({ status: 0 });
    expect(read().policies[PROJECT]).toEqual([EDITOR, AGENT]);
  });

  it("never deletes an image of production automatically; staging keeps its policy", async () => {
    start({}, { project: "api-production" });
    expect(await produce("gcp")).toMatchObject({ status: 0 });
    expect(read().log.join("\n")).not.toContain("set-cleanup-policies");
    start();
    expect(await provision("gcp")).toMatchObject({ status: 0 });
    const rules = JSON.parse(readFileSync(path.join(dir, "cleanup"), "utf8"));
    expect(rules[0].mostRecentVersions.keepCount).toBe(5);
    expect(rules[1].condition.olderThan).toBe("14d");
  });

  it.each(["gcp", "image-registry"])(
    "stops at %s when somebody gave production's registry a clean-up policy",
    async (step) => {
      start({}, { project: "api-production" });
      writeFileSync(path.join(dir, "cleanup"), "delete-old");
      const { status, stderr } = await produce(step);
      expect(status).toBe(1);
      expect(stderr).toContain("delete-cleanup-policies");
      expect(github().variables).toEqual({});
    },
  );

  it("creates no media bucket while that account is Editor", async () => {
    start({ [PROJECT]: [EDITOR] }, { project: "api-production" });
    const { status, stderr } = await produce("media");
    expect(status).toBe(1);
    expect(stderr).toContain("the default compute account is Editor");
    expect(read().log.join("\n")).not.toContain("buckets create");
  });

  const variables = {
    CLOUD_RUN_SERVICE: "portfolio-api-production",
    PRODUCTION_URL: "https://api.example.run.app",
    TRUST_PROXY_HOPS: "1",
  };
  const gcp = (project, number) => ({
    GCP_PROJECT_ID: project,
    GCP_REGION: "europe-west3",
    GCP_AR_REPOSITORY: "portfolio",
    GCP_WIF_PROVIDER: `projects/${number}/locations/global/workloadIdentityPools/github/providers/github-actions`,
  });

  it("makes the production environment wait for the Owner, on every run, and touches no repository variable", async () => {
    start({}, { project: "api-production" });
    for (let run = 0; run < 2; run += 1) {
      const { status, output } = await produce("github", {
        TRUST_PROXY_HOPS: "1",
      });
      expect(status, output).toBe(0);
      expect(output).toContain("Allow administrators to bypass");
      expect(github().environments.production).toMatchObject({
        branches: ["main"],
        protection_rules: [
          {
            type: "required_reviewers",
            reviewers: [{ type: "User", reviewer: { id: 77 } }],
          },
        ],
      });
      expect(github().variables.production).toMatchObject({
        ...variables,
        ...gcp("p", 1),
      });
      expect(github().variables.repository ?? {}).toEqual({});
    }
  });

  it("asks staging's environment for no approval, as before", async () => {
    start();
    expect((await provision("github", { TRUST_PROXY_HOPS: "1" })).status).toBe(
      0,
    );
    expect(github().environments.staging).toMatchObject({
      branches: ["main"],
      protection_rules: [],
    });
    // The repository's registry variables have a step of their own.
    expect(github().variables.repository ?? {}).toEqual({});
  });

  describe("the registry switch", () => {
    const REGISTRY = "artifacts repositories portfolio";
    const READER = "roles/artifactregistry.reader";
    const readers = [
      "serviceAccount:gha-image-pull@staging-p.iam.gserviceaccount.com",
      "serviceAccount:gha-deploy@staging-p.iam.gserviceaccount.com",
      "serviceAccount:service-2@serverless-robot-prod.iam.gserviceaccount.com",
    ];
    const staging = (own) => ({
      environments: { staging: { branches: ["main"] } },
      variables: { repository: gcp("staging-p", 2), staging: own },
    });
    const begin = (policies, own = gcp("staging-p", 2)) =>
      start(policies, { project: "api-production", github: staging(own) });

    it("gives staging its own variables and changes nothing else", async () => {
      start({}, { github: staging({}) });
      const env = { GCP_PROJECT_ID: "staging-p" };
      expect((await provision("gcp-variables", env)).status).toBe(0);
      expect(github()).toMatchObject(staging(gcp("staging-p", 2)));
      expect(changes()).toEqual([]);
    });

    it("lets staging's three accounts read production's images, and only read", async () => {
      begin({});
      const { status, output } = await produce("share-registry");
      expect(status, output).toBe(0);
      expect(read().policies).toEqual({
        [REGISTRY]: readers.map((member) => [READER, member]),
      });
      expect(github().variables.repository).toEqual(gcp("staging-p", 2));
    });

    it("moves the repository's variables to production, and back", async () => {
      begin({ [REGISTRY]: readers.map((member) => [READER, member]) });
      const { status, output } = await produce("image-registry");
      expect(status, output).toBe(0);
      expect(github().variables.repository).toEqual(gcp("p", 1));
      // Staging's own stay, so its jobs still act as its own accounts.
      expect(github().variables.staging).toEqual(gcp("staging-p", 2));
      writeFileSync(path.join(dir, "project"), "api-staging");
      expect(
        (await provision("image-registry", { GCP_PROJECT_ID: "staging-p" }))
          .status,
      ).toBe(0);
      expect(github().variables.repository).toEqual(gcp("staging-p", 2));
    });

    it.each([
      [
        "staging has no variables of its own",
        readers.map((member) => [READER, member]),
        {},
      ],
      [
        "staging cannot read the images",
        readers.slice(0, 2).map((member) => [READER, member]),
        undefined,
      ],
      [
        "staging could write them",
        [
          ...readers.map((member) => [READER, member]),
          ["roles/artifactregistry.writer", readers[1]],
        ],
        undefined,
      ],
    ])("does not switch while %s", async (_case, grants, own) => {
      begin({ [REGISTRY]: grants }, own);
      expect((await produce("image-registry")).status).toBe(1);
      expect(github().variables.repository).toEqual(gcp("staging-p", 2));
    });

    it("needs nothing of staging once its environment is gone (19.4)", async () => {
      start({}, { project: "api-production" });
      expect((await produce("image-registry")).status).toBe(0);
      expect(github().variables.repository).toEqual(gcp("p", 1));
    });
  });

  describe("uptime", () => {
    const env = {
      SITE_DOMAIN: "example.test",
      ALERT_EMAIL: "owner@example.org",
    };

    it("checks the public site with a text of its own, and e-mails the Owner", async () => {
      start({}, { project: "api-production" });
      for (let run = 0; run < 2; run += 1) {
        const { status, output } = await produce("uptime", env);
        expect(status, output).toBe(0);
      }
      const { log } = read();
      const created = log.filter((line) => line.includes(" create "));
      expect(created.map((line) => line.split(" ").slice(0, 3))).toEqual([
        ["monitoring", "uptime", "create"],
        ["monitoring", "policies", "create"],
      ]);
      expect(created[0]).toContain("host=example.test,");
      expect(created[0]).toContain("--path=/ ");
      expect(created[0]).toContain(
        '<link rel="canonical" href="https://example.test/',
      );
      // It never calls the API.
      expect(created.join("\n")).not.toMatch(/run\.app|\/api/);
      const alert = JSON.parse(readFileSync(path.join(dir, "alert"), "utf8"));
      // One e-mail when it fails and one when it works again.
      expect(alert.alertStrategy.notificationPrompts).toEqual([
        "OPENED",
        "CLOSED",
      ]);
      expect(alert.notificationChannels).toEqual([
        "projects/p/notificationChannels/5",
      ]);
      expect(alert.conditions[0].conditionThreshold.filter).toContain(
        'check_id="check-1"',
      );
      const channel = readFileSync(path.join(dir, "channel"), "utf8");
      expect(JSON.parse(channel).labels).toEqual({
        email_address: "owner@example.org",
      });
    });

    it("is production's only, and never the pages.dev address", async () => {
      start();
      expect((await provision("uptime", env)).status).toBe(1);
      start({}, { project: "api-production" });
      const pages = { ...env, SITE_DOMAIN: "x.pages.dev" };
      expect((await produce("uptime", pages)).status).toBe(1);
      expect(read().log.join("\n")).not.toContain("monitoring");
    });
  });
});

describe("provision.sh ruleset (story 19.1)", () => {
  it("protects main as approved, with the checks that run on every pull request, and can be repeated", async () => {
    start();
    for (let run = 0; run < 2; run += 1) {
      const { status, output } = await provision("ruleset");
      expect(status, output).toBe(0);
    }
    const { rulesets } = github();
    expect(rulesets).toHaveLength(1);
    const [ruleset] = rulesets;
    expect(ruleset).toMatchObject({
      name: "main",
      target: "branch",
      enforcement: "active",
      bypass_actors: [],
      conditions: { ref_name: { include: ["refs/heads/main"], exclude: [] } },
    });
    const rules = Object.fromEntries(
      ruleset.rules.map(({ type, parameters }) => [type, parameters]),
    );
    expect(Object.keys(rules).sort()).toEqual([
      "deletion",
      "non_fast_forward",
      "pull_request",
      "required_status_checks",
    ]);
    expect(rules.pull_request.required_approving_review_count).toBe(0);
    const checks = rules.required_status_checks;
    expect(checks.strict_required_status_checks_policy).toBe(false);
    // Reported by GitHub Actions only.
    expect(
      checks.required_status_checks.every((c) => c.integration_id === 15368),
    ).toBe(true);
    // Every job a pull request starts: the ones without a push-only condition.
    const { jobs } = parse(
      readFileSync(path.join(TOOLING, "../.github/workflows/ci.yml"), "utf8"),
    );
    const onPullRequests = Object.values(jobs)
      .filter((job) => !String(job.if).includes("event_name == 'push'"))
      .map((job) => job.name);
    expect(
      checks.required_status_checks.map((check) => check.context).sort(),
    ).toEqual(onPullRequests.sort());
    // It is about the repository: no Google Cloud call at all.
    expect(read().log).toEqual([]);
  });
});
