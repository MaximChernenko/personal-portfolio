// The Project page's public metadata (story 8.8): Evidence Label, period and
// technologies, localized from the dictionaries; nothing else of the model.
// Story 13.2: the header's cells, `aria-current` and Contact disclosure, the
// Work level, the Work index, the Profile page and the readout bay, with
// their English Fallback and empty states.
import {
  type Locale,
  routePath,
  type MediaRef,
  type ProfileExperience,
  type ProfileRenderLocale,
  type ProfileRenderModel,
  type ProjectRenderModel,
  type RouteRef,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  accessibilityPageProps,
  adrPageProps,
  currentMonth,
  homePageProps,
  pdfSize,
  profilePageProps,
  projectPageProps,
  readoutProps,
  siteFooterProps,
  siteHeaderProps,
  workIndexProps,
} from "./compose";

const doc = (text: string) => ({
  type: "doc" as const,
  content: [
    {
      type: "paragraph" as const,
      content: [{ type: "text" as const, text }],
    },
  ],
});
const page = {
  title: "Portfolio CMS",
  summary: doc("Summary."),
  role: doc("Role."),
  keyOutcomes: doc("Outcomes."),
  adrs: [],
};

function model(
  overrides: Partial<ProjectRenderModel> = {},
): ProjectRenderModel {
  return {
    kind: "project",
    slug: "portfolio-cms",
    availableLocales: ["en"],
    evidenceLabel: "personal",
    technologies: ["TypeScript", "PostgreSQL", "React"],
    period: { start: { year: 2025, month: 4 }, end: { year: 2026, month: 11 } },
    locales: {
      en: {
        lang: "en",
        fallback: false,
        route: { kind: "project", locale: "en", slug: "portfolio-cms" },
        ...page,
      },
      uk: {
        lang: "en",
        fallback: true,
        route: { kind: "project", locale: "uk", slug: "portfolio-cms" },
        ...page,
      },
    },
    ...overrides,
  };
}

const href = () => "/";
const mediaHref = (ref: MediaRef, width: number) =>
  `/media/${ref.assetId}/${width}`;

describe("projectPageProps: public metadata", () => {
  it("labels the Evidence Label in each Locale, with its hidden prefix", () => {
    expect(
      projectPageProps(model(), "en", href, mediaHref).evidenceLabel,
    ).toEqual({
      kind: "personal",
      text: "Personal",
      prefix: "Evidence label:",
    });
    expect(
      projectPageProps(
        model({ evidenceLabel: "commercial" }),
        "uk",
        href,
        mediaHref,
      ).evidenceLabel,
    ).toEqual({
      kind: "commercial",
      text: "Комерційний",
      prefix: "Тип доказу:",
    });
  });

  it("localizes the period's months and keeps machine-readable dates", () => {
    expect(projectPageProps(model(), "en", href, mediaHref).period).toEqual({
      label: "Period:",
      start: { text: "April 2025", dateTime: "2025-04" },
      end: { text: "November 2026", dateTime: "2026-11" },
      ongoing: "present",
    });
    expect(
      projectPageProps(model(), "uk", href, mediaHref).period,
    ).toMatchObject({
      start: { text: "квітень 2025", dateTime: "2025-04" },
      end: { text: "листопад 2026", dateTime: "2026-11" },
    });
  });

  it("marks an ongoing period, and omits a period never supplied", () => {
    const ongoing = model({ period: { start: { year: 2024, month: 1 } } });
    expect(projectPageProps(ongoing, "uk", href, mediaHref).period).toEqual({
      label: "Період:",
      start: { text: "січень 2024", dateTime: "2024-01" },
      end: undefined,
      ongoing: "дотепер",
    });
    expect(
      projectPageProps(model({ period: undefined }), "en", href, mediaHref)
        .period,
    ).toBeUndefined();
  });

  it("keeps the technologies in the Owner's order, or none", () => {
    expect(
      projectPageProps(model(), "en", href, mediaHref).technologies,
    ).toEqual(["TypeScript", "PostgreSQL", "React"]);
    expect(
      projectPageProps(model({ technologies: [] }), "en", href, mediaHref)
        .technologies,
    ).toEqual([]);
  });

  it("holds no NDA, governance or Owner-only key", () => {
    const props = JSON.stringify(
      projectPageProps(model(), "en", href, mediaHref),
    );
    expect(props).not.toMatch(/nda|governance|savedAt|sensitive/i);
  });
});

describe("a Profile English Fallback beside a Ukrainian Project (story 13.3)", () => {
  // One skill without Ukrainian text makes the whole Profile an English
  // Fallback (AD-6); the Project keeps its own Locale.
  const identity = {
    name: "Synthetic Owner",
    professionalTitle: "Synthetic Engineer",
    introduction: ["One."],
    experience: [],
    skills: [{ name: "Languages", skills: ["SQL"] }],
    education: [],
  };
  const profile: ProfileRenderModel = {
    kind: "profile",
    availableLocales: ["en"],
    contact: {},
    locales: {
      en: { lang: "en", fallback: false, ...identity },
      uk: { lang: "en", fallback: true, ...identity },
    },
  };
  const ukrainian = model({
    availableLocales: ["en", "uk"],
    locales: {
      en: model().locales.en,
      uk: {
        lang: "uk",
        fallback: false,
        route: { kind: "project", locale: "uk", slug: "portfolio-cms" },
        title: "Портфоліо CMS",
        summary: doc("Підсумок."),
        role: doc("Роль."),
        keyOutcomes: doc("Результати."),
        adrs: [],
      },
    },
  });

  it("keeps the Ukrainian Project content, with only the header name in English", () => {
    const page = projectPageProps(ukrainian, "uk", href, mediaHref);
    expect(page.lang).toBe("uk");
    expect(page.title).toBe("Портфоліо CMS");
    expect(page.languageNotice).toBeUndefined();
    const header = siteHeaderProps(
      profile,
      "uk",
      { kind: "project", locale: "en", slug: "portfolio-cms" },
      href,
    );
    expect(header.name).toBe("Synthetic Owner");
    expect(header.nameLang).toBe("en");
  });
});

// ------------------------------------------------------------ story 13.2

const path = (ref: RouteRef) => routePath(ref);
const NOW = { year: 2026, month: 12 };

function entry(
  roleTitle: string,
  start: [number, number],
  end?: [number, number],
  employer = `${roleTitle} employer`,
): ProfileExperience {
  return {
    roleTitle,
    employer,
    period: {
      start: { year: start[0], month: start[1] },
      ...(end === undefined ? {} : { end: { year: end[0], month: end[1] } }),
    },
    summary: doc(`${roleTitle} summary.`),
  };
}

const IDENTITY: Omit<ProfileRenderLocale, "lang" | "fallback"> = {
  name: "Synthetic Owner",
  professionalTitle: "Synthetic Engineer",
  introduction: ["One."],
  primaryExpertise: "Synthetic expertise",
  experience: [
    entry("Lead", [2024, 3]),
    entry("Engineer", [2019, 1], [2024, 2], "A neutral descriptor"),
  ],
  skills: [{ name: "Languages", skills: ["TypeScript", "SQL"] }],
  education: [
    {
      institution: "Synthetic University",
      qualification: "Synthetic Degree",
      period: {
        start: { year: 2010, month: 9 },
        end: { year: 2014, month: 6 },
      },
    },
  ],
};

function profileModel(
  identity: Partial<typeof IDENTITY> = {},
  ukFallback = false,
): ProfileRenderModel {
  const en = { lang: "en" as const, fallback: false, ...IDENTITY, ...identity };
  return {
    kind: "profile",
    availableLocales: ukFallback ? ["en"] : ["en", "uk"],
    contact: {
      email: { href: "mailto:owner@example.org", text: "owner@example.org" },
      github: {
        href: "https://github.com/synthetic",
        text: "github.com/synthetic",
      },
    },
    locales: {
      en,
      uk: ukFallback
        ? { ...en, fallback: true }
        : {
            ...en,
            lang: "uk",
            name: "Синтетичний Власник",
            professionalTitle: "Синтетичний інженер",
            primaryExpertise:
              identity.primaryExpertise ?? "Синтетична експертиза",
          },
    },
  };
}

describe("siteHeaderProps: the cells and the Contact disclosure (story 13.2)", () => {
  const header = (switchTo: RouteRef, profile = profileModel()) =>
    siteHeaderProps(profile, "en", switchTo, path);

  it("has Work, then Profile, at their public paths", () => {
    expect(header({ kind: "home", locale: "uk" }).cells).toEqual([
      {
        label: "Work",
        href: "/en/work/",
        current: undefined,
        newTab: undefined,
      },
      {
        label: "Profile",
        href: "/en/profile/",
        current: undefined,
        newTab: undefined,
      },
    ]);
    const uk = siteHeaderProps(
      profileModel(),
      "uk",
      { kind: "home", locale: "en" },
      path,
    );
    expect(uk.cells.map((cell) => [cell.label, cell.href])).toEqual([
      ["Роботи", "/uk/work/"],
      ["Профіль", "/uk/profile/"],
    ]);
  });

  it.each<[RouteRef, (string | undefined)[]]>([
    [{ kind: "home", locale: "uk" }, [undefined, undefined]],
    [{ kind: "work_index", locale: "uk" }, ["page", undefined]],
    [{ kind: "project", locale: "uk", slug: "a" }, ["true", undefined]],
    [{ kind: "profile", locale: "uk" }, [undefined, "page"]],
  ])("marks the current cell of %o", (switchTo, current) => {
    expect(header(switchTo).cells.map((cell) => cell.current)).toEqual(current);
  });

  it("opens a cell that leaves CMS Preview in a new tab, with the note", () => {
    const props = siteHeaderProps(
      profileModel(),
      "en",
      { kind: "project", locale: "uk", slug: "a" },
      path,
      (ref) => ref.kind !== "project",
    );
    expect(props.cells.map((cell) => cell.newTab)).toEqual([
      "(opens in a new tab)",
      "(opens in a new tab)",
    ]);
  });

  it("gives the Contact disclosure the name, title and supplied channels, falling back to #contact", () => {
    expect(header({ kind: "home", locale: "uk" }).contact).toEqual({
      label: "Contact",
      fallbackHref: "#contact",
      panelId: "contact-panel",
      name: "Synthetic Owner",
      professionalTitle: "Synthetic Engineer",
      lang: undefined,
      rows: [
        {
          key: "Email",
          href: "mailto:owner@example.org",
          text: "owner@example.org",
        },
        {
          key: "GitHub",
          href: "https://github.com/synthetic",
          text: "github.com/synthetic",
        },
      ],
      newTab: "(opens in a new tab)",
      closeLabel: "Close",
    });
  });

  it("has no Contact control without a channel, and an English panel on a fallback", () => {
    const none = { ...profileModel(), contact: {} };
    expect(
      header({ kind: "home", locale: "uk" }, none).contact,
    ).toBeUndefined();
    const uk = siteHeaderProps(
      profileModel({}, true),
      "uk",
      { kind: "home", locale: "en" },
      path,
    );
    expect(uk.contact).toMatchObject({
      label: "Контакти",
      closeLabel: "Закрити",
      name: "Synthetic Owner",
      lang: "en",
    });
  });
});

describe("projectPageProps: the Work level (story 13.2)", () => {
  it("puts Work between Home and the Project", () => {
    expect(
      projectPageProps(model(), "uk", path, mediaHref).levelNav.ancestors,
    ).toEqual([
      { ref: { kind: "home", locale: "uk" }, label: "Головна", level: 0 },
      { ref: { kind: "work_index", locale: "uk" }, label: "Роботи", level: 1 },
    ]);
  });
});

describe("workIndexProps", () => {
  const bilingual = model({
    slug: "bilingual",
    availableLocales: ["en", "uk"],
    period: undefined,
    evidenceLabel: "commercial",
    locales: {
      en: {
        ...model().locales.en,
        route: { kind: "project", locale: "en", slug: "bilingual" },
      },
      uk: {
        lang: "uk",
        fallback: false,
        route: { kind: "project", locale: "uk", slug: "bilingual" },
        title: "Двомовний",
        summary: doc("Підсумок."),
        role: doc("Роль."),
        keyOutcomes: doc("Результати."),
        adrs: [],
      },
    },
  });

  it("keeps the export's order and builds each row from its Locale", () => {
    const props = workIndexProps([model(), bilingual], "uk", path);
    expect(props.rows.map((row) => row.slug)).toEqual([
      "portfolio-cms",
      "bilingual",
    ]);
    expect(props.heading).toBe("Роботи");
    expect(props.rows[1]).toEqual({
      slug: "bilingual",
      href: "/uk/work/bilingual/",
      newTab: undefined,
      lang: "uk",
      title: "Двомовний",
      summary: doc("Підсумок."),
      evidenceLabel: {
        kind: "commercial",
        text: "Комерційний",
        prefix: "Тип доказу:",
      },
      period: undefined,
      linkTag: undefined,
      availability: undefined,
    });
    expect(props.levelNav.ancestors).toEqual([
      { ref: { kind: "home", locale: "uk" }, label: "Головна", level: 0 },
    ]);
  });

  it("marks a fallback row English with the link tag, in Ukrainian only", () => {
    const [uk] = workIndexProps([model()], "uk", path).rows;
    expect(uk).toMatchObject({
      lang: "en",
      title: "Portfolio CMS",
      linkTag: "англійською",
      period: { start: { text: "квітень 2025" } },
    });
    const [en] = workIndexProps([model()], "en", path).rows;
    expect(en?.linkTag).toBeUndefined();
    expect(en?.lang).toBe("en");
  });

  it("has the empty line and no row with no Project", () => {
    expect(workIndexProps([], "en", path)).toMatchObject({
      rows: [],
      empty: "No projects are published yet.",
    });
    expect(workIndexProps([], "uk", path).empty).toBe(
      "Ще немає опублікованих проєктів.",
    );
  });
});

describe("profilePageProps", () => {
  it("renders every section with entries, in the model's order", () => {
    const props = profilePageProps(profileModel(), "en", path, mediaHref);
    expect(props).toMatchObject({
      lang: "en",
      name: "Synthetic Owner",
      professionalTitle: {
        key: "Professional title",
        value: "Synthetic Engineer",
      },
      primaryExpertise: {
        key: "Primary expertise",
        value: "Synthetic expertise",
      },
      experience: {
        heading: "Experience",
        entries: [
          {
            role: "Lead",
            employer: "Lead employer",
            period: { start: { text: "March 2024" }, end: undefined },
          },
          {
            role: "Engineer",
            employer: "A neutral descriptor",
            period: { end: { text: "February 2024" } },
          },
        ],
      },
      skills: {
        heading: "Skills",
        groups: [{ name: "Languages", skills: ["TypeScript", "SQL"] }],
      },
      education: {
        heading: "Education",
        entries: [
          {
            institution: "Synthetic University",
            qualification: "Synthetic Degree",
            period: { start: { text: "September 2010" } },
          },
        ],
      },
      contact: { heading: "Contact" },
      languageNotice: undefined,
      levelNav: {
        current: "Profile",
        ancestors: [{ ref: { kind: "home", locale: "en" }, level: 0 }],
      },
    });
  });

  it("omits each empty section and primary expertise, with no heading", () => {
    const props = profilePageProps(
      profileModel({
        primaryExpertise: undefined,
        experience: [],
        skills: [],
        education: [],
      }),
      "en",
      path,
      mediaHref,
    );
    expect(props.primaryExpertise).toBeUndefined();
    expect(props.experience).toBeUndefined();
    expect(props.skills).toBeUndefined();
    expect(props.education).toBeUndefined();
    expect(props.professionalTitle.value).toBe("Synthetic Engineer");
  });

  it("shows the English Profile on a Ukrainian fallback, under the notice", () => {
    const props = profilePageProps(
      profileModel({}, true),
      "uk",
      path,
      mediaHref,
    );
    expect(props).toMatchObject({
      lang: "en",
      name: "Synthetic Owner",
      professionalTitle: { key: "Професійна роль" },
      experience: { heading: "Досвід" },
      languageNotice: { plate: "EN" },
      levelNav: { current: "Профіль" },
    });
  });

  it("holds no Owner-only key", () => {
    const props = JSON.stringify(
      profilePageProps(profileModel(), "en", path, mediaHref),
    );
    expect(props).not.toMatch(
      /employerName|employerDisclosure|employerDescriptor|ndaSensitive|"id"/,
    );
  });
});

describe("readoutProps (D3: no Role cell)", () => {
  it("has primary expertise and the experience entries as role, employer and years", () => {
    const props = readoutProps(profileModel(), "en", path, NOW);
    expect(props).toMatchObject({
      label: "Profile readout",
      lang: undefined,
      primaryExpertise: {
        key: "Primary expertise",
        value: "Synthetic expertise",
      },
      experience: {
        key: "Experience",
        entries: [
          { role: "Lead", employer: "Lead employer", years: "2024 – present" },
          {
            role: "Engineer",
            employer: "A neutral descriptor",
            years: "2019 – 2024",
          },
        ],
        scale: { start: "2019", end: "present" },
      },
      fullProfile: { href: "/en/profile/", label: "Full profile" },
    });
    expect(JSON.stringify(props)).not.toMatch(
      /Role"|"role":"Synthetic Engineer/,
    );
  });

  it("scales the bars from the earliest start to the end of this month", () => {
    const props = readoutProps(profileModel(), "en", path, NOW);
    // 2019-01 … 2026-12: 96 months; 2024-03 is month 62. Lead 2024-03 … now;
    // Engineer 2019-01 … 2024-02 (its end month included).
    expect(props?.experience?.entries.map((e) => e.bar)).toEqual([
      { from: 645.8, to: 1000, ongoing: true },
      { from: 0, to: 645.8, ongoing: false },
    ]);
  });

  it("lists the newest four entries only", () => {
    const experience = [2025, 2024, 2023, 2022, 2021].map((year) =>
      entry(`Role ${year}`, [year, 1], [year, 12]),
    );
    const props = readoutProps(profileModel({ experience }), "en", path, NOW);
    expect(props?.experience?.entries.map((e) => e.role)).toEqual([
      "Role 2025",
      "Role 2024",
      "Role 2023",
      "Role 2022",
    ]);
    expect(props?.experience?.entries[0]?.years).toBe("2025");
  });

  it("with one entry, a text list and no bar", () => {
    const props = readoutProps(
      profileModel({ experience: [entry("Only", [2020, 5])] }),
      "uk",
      path,
      NOW,
    );
    expect(props?.experience).toEqual({
      key: "Досвід",
      entries: [
        {
          role: "Only",
          employer: "Only employer",
          years: "2020 – дотепер",
          bar: undefined,
        },
      ],
      scale: undefined,
    });
  });

  it("omits a cell without data, and the bay with neither", () => {
    expect(
      readoutProps(profileModel({ experience: [] }), "en", path, NOW)
        ?.experience,
    ).toBeUndefined();
    expect(
      readoutProps(
        profileModel({ primaryExpertise: undefined }),
        "en",
        path,
        NOW,
      )?.primaryExpertise,
    ).toBeUndefined();
    const thin = profileModel({ primaryExpertise: undefined, experience: [] });
    expect(readoutProps(thin, "en", path, NOW)).toBeUndefined();
    expect(homePageProps(thin, [], "en", path, NOW).readout).toBeUndefined();
  });

  it("is English, with lang, on a Ukrainian fallback; Preview opens the Profile in a new tab", () => {
    const props = readoutProps(
      profileModel({}, true),
      "uk",
      path,
      NOW,
      () => true,
    );
    expect(props).toMatchObject({
      label: "Показники профілю",
      lang: "en",
      primaryExpertise: {
        key: "Основна експертиза",
        value: "Synthetic expertise",
      },
      fullProfile: {
        href: "/uk/profile/",
        label: "Повний профіль",
        newTab: "(відкривається в новій вкладці)",
      },
    });
  });
});

describe("the CV (story 20.3)", () => {
  const cv = { sha256: "c".repeat(64), bytes: 245_760 };
  const both = (profile: ProfileRenderModel, locale: Locale) => [
    homePageProps(profile, [], locale, path, NOW).cv,
    profilePageProps(profile, locale, path, mediaHref).cv,
  ];

  it("is the same control on the Homepage and the Profile page, or on neither", () => {
    const english = {
      href: "/cv.pdf",
      label: "Download CV",
      detail: "PDF, 240\u00a0KB",
      fileName: "Synthetic-Owner-CV.pdf",
      linkTag: undefined,
    };
    const with_ = { ...profileModel(), cv };
    expect(both(with_, "en")).toEqual([english, english]);
    expect(both(profileModel(), "en")).toEqual([undefined, undefined]);
  });

  it("says in Ukrainian that the file is in English, whatever the Profile's Locales", () => {
    const ukrainian = {
      href: "/cv.pdf",
      label: "Завантажити CV",
      detail: "PDF, 240\u00a0КБ",
      fileName: "Synthetic-Owner-CV.pdf",
      linkTag: "англійською",
    };
    for (const fallback of [false, true]) {
      expect(both({ ...profileModel({}, fallback), cv }, "uk")).toEqual([
        ukrainian,
        ukrainian,
      ]);
    }
  });

  it("asks the caller for the address, by the file's hash (Preview)", () => {
    const props = homePageProps(
      { ...profileModel(), cv },
      [],
      "en",
      path,
      NOW,
      undefined,
      (sha256) => `/owner/${sha256}`,
    );
    expect(props.cv?.href).toBe(`/owner/${cv.sha256}`);
  });

  it.each([
    [1, "PDF, 1\u00a0KB", "PDF, 1\u00a0КБ"],
    [1_023 * 1_024, "PDF, 1023\u00a0KB", "PDF, 1023\u00a0КБ"],
    [1_024 * 1_024 - 1, "PDF, 1.0\u00a0MB", "PDF, 1,0\u00a0МБ"],
    [1.25 * 1_024 * 1_024, "PDF, 1.3\u00a0MB", "PDF, 1,3\u00a0МБ"],
    [5 * 1_024 * 1_024, "PDF, 5.0\u00a0MB", "PDF, 5,0\u00a0МБ"],
  ])("shows %i bytes as %s", (bytes, en, uk) => {
    expect([pdfSize(bytes, "en"), pdfSize(bytes, "uk")]).toEqual([en, uk]);
  });
});

describe("homePageProps: View work (story 13.2, D1)", () => {
  it("links the single primary action to the Work index", () => {
    expect(homePageProps(profileModel(), [], "uk", path, NOW).viewWork).toEqual(
      {
        href: "/uk/work/",
        label: "Переглянути роботи",
        newTab: undefined,
      },
    );
  });
});

describe("homePageProps: featured Projects (story 14.3)", () => {
  it("are absent with none, and otherwise the models' own pages in the order given", () => {
    expect(
      homePageProps(profileModel(), [], "en", path, NOW).featured,
    ).toBeUndefined();
    const featured = homePageProps(
      profileModel(),
      [model(), model({ slug: "other", evidenceLabel: "commercial" })],
      "uk",
      path,
      NOW,
      (ref) => ref.kind === "project",
    ).featured;
    expect(featured?.heading).toBe("Обрані проєкти");
    expect(featured?.projects).toEqual([
      expect.objectContaining({
        slug: "portfolio-cms",
        lang: "en",
        title: "Portfolio CMS",
        linkTag: "англійською",
        adrs: [],
        // CMS Preview: the live page, in a new tab.
        action: {
          href: "/uk/work/portfolio-cms/",
          label: "Переглянути проєкт",
          newTab: "(відкривається в новій вкладці)",
        },
      }),
      expect.objectContaining({
        slug: "other",
        evidenceLabel: {
          kind: "commercial",
          text: "Комерційний",
          prefix: "Тип доказу:",
        },
      }),
    ]);
  });
});

describe("currentMonth", () => {
  it("is the UTC calendar month", () => {
    expect(currentMonth(new Date("2026-12-31T23:30:00Z"))).toEqual({
      year: 2026,
      month: 12,
    });
    expect(currentMonth(new Date("2027-01-01T00:00:00Z"))).toEqual({
      year: 2027,
      month: 1,
    });
  });
});

describe("case study and ADRs (story 14.2)", () => {
  type Page = ProjectRenderModel["locales"]["en"];
  const adr = (number: number, locale: "en" | "uk", lang: "en" | "uk") => ({
    number,
    lang,
    route: { kind: "adr" as const, locale, slug: "portfolio-cms", number },
    title: lang === "en" ? `Decision ${number}` : `Рішення ${number}`,
    date: "2026-12-01",
    context: doc("Context."),
    decision: doc("Decision."),
    alternatives: doc("Alternatives."),
    consequences: doc("Consequences."),
  });
  const detail = {
    lang: "en" as const,
    constraints: doc("Two weeks."),
    keyDecisions: [
      { title: "Static", rationale: "Simple.", adr: 1 },
      { title: "Explicit Save", rationale: "Predictable." },
    ],
    evidence: [
      {
        type: "repository" as const,
        label: "Source",
        url: "https://www.example.org:8443/repo?x=1",
      },
    ],
  };

  /** Ukrainian page with an English detail, ADRs 1 (en), 2 (uk) and 4 (en). */
  function caseStudy(
    overrides: Partial<ProjectRenderModel> = {},
    uk: Partial<Page> = {},
  ): ProjectRenderModel {
    const base = model();
    return model({
      availableLocales: ["en", "uk"],
      locales: {
        en: {
          ...base.locales.en,
          caseStudy: { problem: doc("Problem."), detail },
          adrs: [adr(1, "en", "en"), adr(2, "en", "en"), adr(4, "en", "en")],
        },
        uk: {
          ...base.locales.uk,
          lang: "uk",
          fallback: false,
          title: "Портфоліо CMS",
          caseStudy: { problem: doc("Проблема."), detail },
          adrs: [adr(1, "uk", "en"), adr(2, "uk", "uk"), adr(4, "uk", "en")],
          ...uk,
        },
      },
      ...overrides,
    });
  }

  it("adds nothing to a plain Project", () => {
    const props = projectPageProps(model(), "uk", path, mediaHref);
    expect(props.caseStudy).toBeUndefined();
    expect(props.records).toBeUndefined();
  });

  it("marks an English detail once, before it, and tags English ADRs", () => {
    const props = projectPageProps(caseStudy(), "uk", path, mediaHref);
    expect(props.languageNotice).toBeUndefined();
    expect(props.caseStudy?.detail).toMatchObject({
      lang: "en",
      boundary: { plate: "EN", text: "Далі текст англійською" },
      keyDecisions: [
        {
          title: "Static",
          adr: {
            id: "ADR-001",
            href: "/uk/work/portfolio-cms/adr/1/",
            title: "Decision 1",
            lang: "en",
            tag: "англійською",
          },
        },
        { title: "Explicit Save", adr: undefined },
      ],
      evidence: [
        {
          type: "Репозиторій",
          label: "Source",
          href: "https://www.example.org:8443/repo?x=1",
          destination: "www.example.org:8443",
        },
      ],
    });
    expect(
      props.records?.adrs.map(({ id, lang, tag }) => [id, lang, tag]),
    ).toEqual([
      ["ADR-001", "en", "англійською"],
      ["ADR-002", "uk", undefined],
      ["ADR-004", "en", "англійською"],
    ]);
  });

  it("tells evidence on the site itself from an external link", () => {
    const rows = [
      "https://site.example/en/accessibility/",
      "https://site.example.org/",
      "https://docs.site.example/",
    ].map((url) => ({ ...detail.evidence[0]!, url }));
    const evidence = (leavesPreview?: () => boolean, origin?: string) => {
      const project = caseStudy({}, {});
      project.locales.en.caseStudy!.detail = { ...detail, evidence: rows };
      return projectPageProps(
        project,
        "en",
        path,
        mediaHref,
        leavesPreview,
        origin,
      ).caseStudy?.detail?.evidence.map(({ ownPage }) => ownPage);
    };
    const own = "https://site.example";
    expect(evidence(undefined, own)).toEqual([
      { newTab: false },
      undefined,
      undefined,
    ]);
    // From CMS Preview the page is on the live site: a new tab.
    expect(evidence(() => true, own)?.[0]).toEqual({ newTab: true });
    expect(evidence()).toEqual([undefined, undefined, undefined]);
  });

  it("shows no boundary in English, nor for a Ukrainian detail", () => {
    const en = projectPageProps(caseStudy(), "en", path, mediaHref);
    expect(en.caseStudy?.detail?.boundary).toBeUndefined();
    expect(en.records?.adrs.every(({ tag }) => tag === undefined)).toBe(true);
    const uk = projectPageProps(
      caseStudy(
        {},
        {
          caseStudy: {
            problem: doc("Проблема."),
            detail: { ...detail, lang: "uk" },
          },
        },
      ),
      "uk",
      path,
      mediaHref,
    );
    expect(uk.caseStudy?.detail).toMatchObject({ lang: "uk" });
    expect(uk.caseStudy?.detail?.boundary).toBeUndefined();
  });

  it("adds no second notice under a whole-item English Fallback", () => {
    const base = caseStudy();
    const fallback = model({
      locales: {
        en: base.locales.en,
        uk: {
          ...base.locales.en,
          fallback: true,
          route: base.locales.uk.route,
          adrs: base.locales.uk.adrs,
        },
      },
    });
    const props = projectPageProps(fallback, "uk", path, mediaHref);
    expect(props.languageNotice?.text).toContain("сторінку показано");
    expect(props.caseStudy?.detail?.boundary).toBeUndefined();
  });

  it("states a Commercial case study: the customized text, else the default", () => {
    const statement = (
      overrides: Partial<ProjectRenderModel>,
      uk: Partial<Page> = {},
    ) =>
      projectPageProps(caseStudy(overrides, uk), "uk", path, mediaHref)
        .caseStudy?.statement;
    expect(statement({})).toBeUndefined();
    expect(statement({ evidenceLabel: "commercial" })).toEqual({
      text: "Цей кейс описує комерційну інженерну роботу в анонімізованому вигляді. Опубліковано лише інформацію, дозволену до публічного розкриття.",
    });
    expect(
      statement(
        { evidenceLabel: "commercial" },
        { caseStudy: { problem: doc("П."), statement: "Своє твердження." } },
      ),
    ).toEqual({ text: "Своє твердження.", lang: "uk" });
  });

  it("builds an ADR page: its Project above it, its neighbours by number", () => {
    const props = adrPageProps(caseStudy(), "uk", 2, path, mediaHref);
    expect(props).toMatchObject({
      id: "ADR-002",
      lang: "uk",
      title: "Рішення 2",
      date: { text: "1 грудня 2026", dateTime: "2026-12-01" },
      languageNotice: undefined,
      siblings: {
        position: "2 з 3",
        links: [
          { link: { href: "/uk/work/portfolio-cms/", title: "Портфоліо CMS" } },
          {
            link: {
              href: "/uk/work/portfolio-cms/adr/1/",
              title: "Decision 1",
            },
          },
          {
            link: {
              href: "/uk/work/portfolio-cms/adr/4/",
              title: "Decision 4",
            },
          },
        ],
      },
    });
    expect(
      props.levelNav.ancestors.map(({ label, level }) => [level, label]),
    ).toEqual([
      [0, "Головна"],
      [1, "Роботи"],
      [2, "Портфоліо CMS"],
    ]);
  });

  it("gives an English ADR the notice in Ukrainian only, and its place, not its number", () => {
    const uk = adrPageProps(caseStudy(), "uk", 4, path, mediaHref);
    expect(uk.languageNotice).toEqual({
      plate: "EN",
      text: "Далі текст англійською",
    });
    expect(uk.lang).toBe("en");
    const en = adrPageProps(caseStudy(), "en", 4, path, mediaHref);
    expect(en.languageNotice).toBeUndefined();
    expect(en.date.text).toBe("1 December 2026");
    expect(en.siblings.position).toBe("3 of 3");
    // The three slots are always there; a missing neighbour has no link.
    const slots = (project: ProjectRenderModel, number: number) =>
      adrPageProps(project, "en", number, path, mediaHref).siblings.links.map(
        ({ key, link }) => [key, link?.title],
      );
    const back = ["Back to project", "Portfolio CMS"];
    expect(slots(caseStudy(), 4)).toEqual([
      back,
      ["Previous record", "Decision 2"],
      ["Next record", undefined],
    ]);
    expect(slots(caseStudy(), 1)).toEqual([
      back,
      ["Previous record", undefined],
      ["Next record", "Decision 2"],
    ]);
    const base = model();
    const single = model({
      locales: {
        en: { ...base.locales.en, adrs: [adr(1, "en", "en")] },
        uk: { ...base.locales.uk, adrs: [adr(1, "uk", "en")] },
      },
    });
    expect(slots(single, 1)).toEqual([
      back,
      ["Previous record", undefined],
      ["Next record", undefined],
    ]);
  });

  it("tags the way back to a Project that is in English (story 18.2)", () => {
    const back = (project: ProjectRenderModel, locale: "en" | "uk") =>
      adrPageProps(project, locale, 1, path, mediaHref).siblings.links[0]!.link;
    // A Ukrainian record of a Project whose page is an English Fallback.
    const base = caseStudy();
    const fallback: ProjectRenderModel = {
      ...base,
      locales: {
        ...base.locales,
        uk: { ...base.locales.uk, fallback: true, lang: "en" },
      },
    };
    expect(back(fallback, "uk")).toMatchObject({
      lang: "en",
      tag: "англійською",
    });
    expect(back(base, "uk")!.tag).toBeUndefined();
    expect(back(fallback, "en")!.tag).toBeUndefined();
  });

  it("refuses an ADR number the Project does not have", () => {
    expect(() => adrPageProps(caseStudy(), "en", 3, path, mediaHref)).toThrow(
      "ADR-003",
    );
  });

  it("names the case study and the ADRs on a Work row", () => {
    const rows = (project: ProjectRenderModel, locale: "en" | "uk") =>
      workIndexProps([project], locale, path).rows[0]?.availability;
    expect(rows(caseStudy(), "en")).toBe("Case study · 3 ADRs");
    expect(rows(caseStudy(), "uk")).toBe("Кейс · 3 ADR");
    const base = model();
    const one = model({
      locales: {
        en: { ...base.locales.en, adrs: [adr(1, "en", "en")] },
        uk: { ...base.locales.uk, adrs: [adr(1, "uk", "en")] },
      },
    });
    expect(rows(one, "en")).toBe("1 ADR");
  });

  it("keeps the header's Work cell current on an ADR", () => {
    const cells = siteHeaderProps(
      profileModel(),
      "en",
      { kind: "adr", locale: "uk", slug: "portfolio-cms", number: 1 },
      path,
    ).cells;
    expect(cells.map(({ current }) => current)).toEqual(["true", undefined]);
  });

  describe("images (story 15.1)", () => {
    const ref: MediaRef = {
      assetId: "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00",
      sha256: "a".repeat(64),
      width: 700,
      height: 350,
      variantWidths: [320, 640, 700],
    };

    it("reach each page with its assets, the app's addressing and the Locale's label", () => {
      const project = caseStudy({ media: [ref] });
      for (const props of [
        projectPageProps(project, "uk", path, mediaHref),
        adrPageProps(project, "uk", 1, path, mediaHref),
        profilePageProps(
          { ...profileModel(), media: [ref] },
          "uk",
          path,
          mediaHref,
        ),
      ]) {
        expect(props.media).toEqual({
          refs: [ref],
          href: mediaHref,
          illustrative: { text: "Ілюстративний", prefix: "Тип доказу:" },
        });
      }
      expect(
        projectPageProps(model(), "en", path, mediaHref).media,
      ).toMatchObject({ refs: [], illustrative: { text: "Illustrative" } });
    });
  });
});

describe("the accessibility statement (FR-43, story 19.2)", () => {
  it("says the same things in both Locales, dated, each in its own words", () => {
    const [en, uk] = (["en", "uk"] as const).map((locale) =>
      accessibilityPageProps(profileModel(), locale, routePath),
    );
    const shape = ({ sections }: typeof en) =>
      sections.map(({ id, intro, entries }) => [
        id,
        intro !== undefined,
        entries.length,
      ]);
    expect(shape(uk!)).toEqual(shape(en!));
    expect(en!.updated).toMatch(/^Last updated: \d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(uk!.updated).toMatch(/^Останнє оновлення: \d{1,2} \p{Ll}+ \d{4}$/u);
  });

  it("is linked from the footer, in a new tab only where Preview leaves for the live site", () => {
    const link = (leaves?: () => boolean) =>
      siteFooterProps(profileModel(), "uk", undefined, routePath, leaves)
        .accessibility;
    expect(link()).toEqual({
      href: "/uk/accessibility/",
      label: "Доступність",
      newTab: undefined,
    });
    expect(link(() => true).newTab).toBe("(відкривається в новій вкладці)");
  });
});
