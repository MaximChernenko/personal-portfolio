// Story 6.4 matrix row "Missing contact value": a channel the Owner leaves out
// is rendered nowhere, and the header's Contact link goes when nothing is left.
// Story 6.6: the same in both Locales, with each Locale's labels.
import { describe, expect, it } from "vitest";
import { dictionary } from "./dictionaries";
import { contactContent, homePageProps, identity } from "./identity";

const { email, github, linkedin } = identity.contact;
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
  it("builds each Locale's Homepage from its dictionary", () => {
    expect(homePageProps("uk")).toMatchObject({
      name: "Максим Черненко",
      professionalTitle: "Senior Frontend Engineer",
      introduction: uk.introduction,
      contact: { heading: "Контакти" },
    });
    expect(homePageProps("en")).toMatchObject({
      name: "Maksym Chernenko",
      introduction: en.introduction,
      contact: { heading: "Contact" },
    });
  });
});
