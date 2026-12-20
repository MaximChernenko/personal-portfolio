// Story 6.4 matrix row "Missing contact value": a channel the Owner leaves out
// is rendered nowhere, and the header's Contact link goes when nothing is left.
// Story 6.6: the same in both Locales, with each Locale's labels. Story 13.1:
// the identity and contacts come from the Profile's render model; an English
// Fallback shows the English identity with its language and the notice.
import type { ProfileRenderModel } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { dictionary } from "./dictionaries";
import { contactContent, homePageProps } from "./identity";

const PROFILE: ProfileRenderModel = {
  kind: "profile",
  availableLocales: ["en", "uk"],
  contact: {
    email: { href: "mailto:owner@example.org", text: "owner@example.org" },
    github: {
      href: "https://github.com/synthetic",
      text: "github.com/synthetic",
    },
    linkedin: {
      href: "https://www.linkedin.com/in/synthetic/",
      text: "linkedin.com/in/synthetic",
    },
  },
  locales: {
    en: {
      lang: "en",
      fallback: false,
      name: "Synthetic Owner",
      professionalTitle: "Synthetic Engineer",
      introduction: ["One.", "Two."],
      experience: [],
      skills: [],
      education: [],
    },
    uk: {
      lang: "uk",
      fallback: false,
      name: "Синтетичний Власник",
      professionalTitle: "Синтетичний інженер",
      introduction: ["Один."],
      experience: [],
      skills: [],
      education: [],
    },
  },
};
const { email, github, linkedin } = PROFILE.contact;
const en = dictionary("en");
const uk = dictionary("uk");

describe("contactContent", () => {
  it("renders every supplied channel in display order", () => {
    const content = contactContent({ email, github, linkedin }, en);
    expect(content.contactRows.map((row) => row.key)).toEqual([
      "Email",
      "GitHub",
      "LinkedIn",
    ]);
    expect(content.footerContact.links.map((link) => link.label)).toEqual([
      "Email",
      "GitHub",
      "LinkedIn",
    ]);
    expect(content.navItems).toEqual([
      { kind: "action", label: "Contact", href: "#contact" },
    ]);
  });

  it("labels the channels in Ukrainian and keeps the destinations", () => {
    const content = contactContent({ email, github, linkedin }, uk);
    expect(content.contactRows).toEqual([
      { key: "Електронна пошта", href: email!.href, text: email!.text },
      { key: "GitHub", href: github!.href, text: github!.text },
      { key: "LinkedIn", href: linkedin!.href, text: linkedin!.text },
    ]);
    expect(content.footerContact.label).toBe("Контакти");
    expect(content.navItems).toEqual([
      { kind: "action", label: "Контакти", href: "#contact" },
    ]);
  });

  it("drops an omitted channel from the Contact plate and the footer", () => {
    const content = contactContent({ email, linkedin }, en);
    const hrefs = [
      ...content.contactRows.map((row) => row.href),
      ...content.footerContact.links.map((link) => link.href),
    ];
    expect(hrefs).not.toContain(github!.href);
    expect(content.contactRows.map((row) => row.key)).toEqual([
      "Email",
      "LinkedIn",
    ]);
    expect(content.footerContact.links.map((link) => link.label)).toEqual([
      "Email",
      "LinkedIn",
    ]);
  });

  it("removes the header Contact link when no channel is supplied", () => {
    const content = contactContent({}, en);
    expect(content.contactRows).toEqual([]);
    expect(content.footerContact.links).toEqual([]);
    expect(content.navItems).toEqual([]);
  });
});

describe("homePageProps", () => {
  it("builds each Locale's Homepage from the Profile's page, with no lang or notice", () => {
    const ukProps = homePageProps(PROFILE, "uk");
    expect(ukProps).toMatchObject({
      name: "Синтетичний Власник",
      professionalTitle: "Синтетичний інженер",
      introduction: ["Один."],
      contact: { heading: "Контакти" },
    });
    expect(ukProps.lang).toBeUndefined();
    expect(ukProps.languageNotice).toBeUndefined();
    expect(homePageProps(PROFILE, "en")).toMatchObject({
      name: "Synthetic Owner",
      introduction: ["One.", "Two."],
      contact: { heading: "Contact" },
    });
  });

  it("shows the English identity on a Ukrainian English Fallback, in English, under the notice", () => {
    const fallback: ProfileRenderModel = {
      ...PROFILE,
      availableLocales: ["en"],
      locales: {
        en: PROFILE.locales.en,
        uk: { ...PROFILE.locales.en, fallback: true },
      },
    };
    expect(homePageProps(fallback, "uk")).toMatchObject({
      name: "Synthetic Owner",
      lang: "en",
      languageNotice: { plate: "EN", text: uk.englishFallbackNotice },
      contact: { heading: "Контакти" },
    });
  });
});
