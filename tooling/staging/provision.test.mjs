// Who may reach the backup job (story 11.7): runs provision.sh against a fake
// `gcloud` that keeps IAM policies in a file, and checks the policies it
// leaves behind. It proves the script's logic, not Google's: that a deployment
// still works with these permissions is a staging check
// (docs/staging-checklist.md).
import { spawnSync } from "node:child_process";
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
import { afterEach, beforeEach, describe, expect, it } from "vitest";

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
*projectNumber*) echo 1 ;;
*billingAccountName*) echo billingAccounts/A ;;
*image_summary.digest*) echo "sha256:${"0".repeat(64)}" ;;
"billing budgets list"* | "secrets versions list"*) echo one ;;
esac
`;

let dir;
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
    ["gh", "#!/bin/sh\necho 1\n"],
    ["docker", "#!/bin/sh\nexit 0\n"],
  ]) {
    writeFileSync(path.join(dir, "bin", name), body);
    chmodSync(path.join(dir, "bin", name), 0o755);
  }
  for (const folder of ["staging", "backup"]) {
    cpSync(path.join(TOOLING, folder), path.join(dir, folder), {
      recursive: true,
    });
  }
  writeFileSync(
    path.join(dir, "backup/recipient.txt"),
    `age1${"q".repeat(58)}\n`,
  );
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

function provision(step) {
  const { status, stdout, stderr } = spawnSync(
    "bash",
    [path.join(dir, "staging/provision.sh"), step],
    {
      encoding: "utf8",
      env: {
        PATH: `${path.join(dir, "bin")}:${path.dirname(process.execPath)}:${process.env.PATH}`,
        FAKE: dir,
        GCP_PROJECT_ID: "p",
        GITHUB_REPOSITORY: "owner/repo",
        NEON_DIRECT_HOST: "ep-x.eu-central-1.aws.neon.tech",
        BACKUP_R2_ENDPOINT: `https://${"0".repeat(32)}.eu.r2.cloudflarestorage.com`,
      },
    },
  );
  return { status, stderr, output: stdout + stderr };
}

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
function start(policies = BEFORE, { refuse = "" } = {}) {
  const rows = Object.entries(policies).flatMap(([key, grants]) =>
    grants.map((grant) => `${[key, ...grant].join("|")}\n`),
  );
  writeFileSync(path.join(dir, "policies"), rows.join(""));
  writeFileSync(path.join(dir, "log"), "");
  writeFileSync(path.join(dir, "refuse"), refuse);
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
  it("moves Cloud Run Developer from the project to the service, in that order, and changes nothing else", () => {
    start();
    expect(provision("deploy-access")).toMatchObject({ status: 0 });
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

  it("can be repeated", () => {
    start();
    provision("deploy-access");
    const { policies } = read();
    expect(provision("deploy-access")).toMatchObject({ status: 0 });
    expect(read().policies).toEqual(policies);
  });

  it("keeps the project-wide grant when the service's cannot be made", () => {
    start(BEFORE, { refuse: "run services add-iam-policy-binding" });
    expect(provision("deploy-access").status).not.toBe(0);
    expect(read().policies).toEqual(BEFORE);
  });

  it("names another project-wide role of a CI account, and leaves it", () => {
    const other = ["roles/editor", account("gha-image-push")];
    start({ ...BEFORE, [PROJECT]: [...BEFORE[PROJECT], other] });
    const { status, stderr } = provision("deploy-access");
    expect(status).toBe(1);
    expect(stderr).toContain(other.join("\t"));
    expect(read().policies[PROJECT]).toContainEqual(other);
  });
});

describe("provision.sh gcp", () => {
  it("gives gha-deploy the same access on a new project, never a project-wide role", () => {
    start({});
    const { status, output } = provision("gcp");
    expect(status, output).toBe(0);
    expect(reach(DEPLOY)).toEqual(LIMITED);
    expect(read().log.join("\n")).not.toContain(
      "projects add-iam-policy-binding",
    );
  });
});

describe("provision.sh backup", () => {
  it.each([
    ["gha-deploy", DEVELOPER],
    ["gha-image-pull", "roles/viewer"],
    ["api-staging", "roles/run.invoker"],
  ])("does nothing while %s holds %s on the project", (name, role) => {
    start();
    provision("deploy-access");
    const { policies } = read();
    policies[PROJECT].push([role, account(name)]);
    start(policies);
    const { status, stderr } = provision("backup");
    expect(status).toBe(1);
    expect(stderr).toContain("deploy-access");
    expect(read().log.every((line) => line.includes("get-iam-policy"))).toBe(
      true,
    );
  });

  it("leaves gha-deploy without any way to the job, its account, its secrets or its images", () => {
    start();
    provision("deploy-access");
    const { status, output } = provision("backup");
    expect(status, output).toBe(0);
    expect(reach(DEPLOY)).toEqual(LIMITED);
    expect(read().policies[JOB]).toEqual([
      ["roles/run.invoker", account("backup-start-staging")],
    ]);
    expect(reach(account("api-staging"))).toEqual({});
    // Repeating it changes no policy.
    const { policies } = read();
    expect(provision("backup")).toMatchObject({ status: 0 });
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
  ])("stops before the schedule when %s is open to CI", (resource, what) => {
    start();
    provision("deploy-access");
    const { policies } = read();
    policies[resource] = [["roles/some.role", DEPLOY]];
    start(policies);
    const { status, stderr } = provision("backup");
    expect(status).toBe(1);
    expect(stderr).toContain(what);
    expect(stderr).toContain(DEPLOY);
    expect(read().log.join("\n")).not.toContain("scheduler jobs create");
  });
});
