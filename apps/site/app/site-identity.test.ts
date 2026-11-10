// Story 6.4 matrix row "Missing contact value": a channel the Owner leaves out
// is rendered nowhere, and the header's Contact link goes when nothing is left.
import { describe, expect, it } from "vitest";
import { contactContent, identity } from "./site-identity";

const { email, github, linkedin } = identity.contact;

describe("contactContent", () => {
  it("renders every supplied channel in display order", () => {
    const content = contactContent({ email, github, linkedin });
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

  it("drops an omitted channel from the Contact plate and the footer", () => {
    const content = contactContent({ email, linkedin });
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
    const content = contactContent({});
    expect(content.contactRows).toEqual([]);
    expect(content.footerContact.links).toEqual([]);
    expect(content.navItems).toEqual([]);
  });
});
