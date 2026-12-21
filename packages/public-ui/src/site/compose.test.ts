// The Project page's public metadata (story 8.8): Evidence Label, period and
// technologies, localized from the dictionaries; nothing else of the model.
// Story 13.2: the header's cells, `aria-current` and Contact disclosure, the
// Work level, the Work index, the Profile page and the readout bay, with
// their English Fallback and empty states.
import {
  routePath,
  type ProfileExperience,
  type ProfileRenderLocale,
  type ProfileRenderModel,
  type ProjectRenderModel,
  type RouteRef,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  currentMonth,
  homePageProps,
  profilePageProps,
  projectPageProps,
  readoutProps,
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

describe("projectPageProps: public metadata", () => {
  it("labels the Evidence Label in each Locale, with its hidden prefix", () => {
    expect(projectPageProps(model(), "en", href).evidenceLabel).toEqual({
      kind: "personal",
      text: "Personal",
      prefix: "Evidence label:",
    });
    expect(
      projectPageProps(model({ evidenceLabel: "commercial" }), "uk", href)
        .evidenceLabel,
    ).toEqual({
      kind: "commercial",
      text: "Комерційний",
      prefix: "Тип доказу:",
    });
  });

  it("localizes the period's months and keeps machine-readable dates", () => {
    expect(projectPageProps(model(), "en", href).period).toEqual({
      label: "Period:",
      start: { text: "April 2025", dateTime: "2025-04" },
      end: { text: "November 2026", dateTime: "2026-11" },
      ongoing: "present",
    });
    expect(projectPageProps(model(), "uk", href).period).toMatchObject({
      start: { text: "квітень 2025", dateTime: "2025-04" },
      end: { text: "листопад 2026", dateTime: "2026-11" },
    });
  });

  it("marks an ongoing period, and omits a period never supplied", () => {
    const ongoing = model({ period: { start: { year: 2024, month: 1 } } });
    expect(projectPageProps(ongoing, "uk", href).period).toEqual({
      label: "Період:",
      start: { text: "січень 2024", dateTime: "2024-01" },
      end: undefined,
      ongoing: "дотепер",
    });
    expect(
      projectPageProps(model({ period: undefined }), "en", href).period,
    ).toBeUndefined();
  });

  it("keeps the technologies in the Owner's order, or none", () => {
    expect(projectPageProps(model(), "en", href).technologies).toEqual([
      "TypeScript",
      "PostgreSQL",
      "React",
    ]);
    expect(
      projectPageProps(model({ technologies: [] }), "en", href).technologies,
    ).toEqual([]);
  });

  it("holds no NDA, governance or Owner-only key", () => {
    const props = JSON.stringify(projectPageProps(model(), "en", href));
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
      },
    },
  });

  it("keeps the Ukrainian Project content, with only the header name in English", () => {
    const page = projectPageProps(ukrainian, "uk", href);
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
    expect(projectPageProps(model(), "uk", path).levelNav.ancestors).toEqual([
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
    const props = profilePageProps(profileModel(), "en", path);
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
    );
    expect(props.primaryExpertise).toBeUndefined();
    expect(props.experience).toBeUndefined();
    expect(props.skills).toBeUndefined();
    expect(props.education).toBeUndefined();
    expect(props.professionalTitle.value).toBe("Synthetic Engineer");
  });

  it("shows the English Profile on a Ukrainian fallback, under the notice", () => {
    const props = profilePageProps(profileModel({}, true), "uk", path);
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
    const props = JSON.stringify(profilePageProps(profileModel(), "en", path));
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
    expect(homePageProps(thin, "en", path, NOW).readout).toBeUndefined();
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

describe("homePageProps: View work (story 13.2, D1)", () => {
  it("links the single primary action to the Work index", () => {
    expect(homePageProps(profileModel(), "uk", path, NOW).viewWork).toEqual({
      href: "/uk/work/",
      label: "Переглянути роботи",
      newTab: undefined,
    });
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
