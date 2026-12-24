import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JsonLd, personJsonLd, serializeJsonLd } from "./json-ld";
import { readSiteExport } from "./site-export";

const settings = { origin: "https://site.example.test", indexable: false };
const data = readSiteExport(
  path.join(__dirname, "../fixtures/site-export.json"),
);

describe("serializeJsonLd", () => {
  it("escapes everything that could end the script, and stays the same JSON", () => {
    const hostile = {
      name: "</script><script>alert(1)</script><!-- & \u2028\u2029 \"'\\ \u0007",
    };
    const text = serializeJsonLd(hostile);
    expect(text).not.toMatch(/[<>&\u2028\u2029\u0007]/);
    expect(JSON.parse(text)).toEqual(hostile);
    expect(renderToStaticMarkup(<JsonLd value={hostile} />)).toBe(
      `<script type="application/ld+json">${text}</script>`,
    );
  });
});

describe("personJsonLd (D7)", () => {
  it("is the Owner in the Homepage's language", () => {
    expect(personJsonLd("uk", data, settings)).toEqual({
      "@context": "https://schema.org",
      "@type": "Person",
      name: "Максим Черненко",
      jobTitle: "Senior Frontend Engineer",
      description: expect.stringMatching(/^Спеціалізуюся/),
      url: "https://site.example.test/uk/",
      sameAs: [
        "https://github.com/MaximChernenko",
        "https://www.linkedin.com/in/maksym-chernenko/",
      ],
    });
  });

  it("names no employer, e-mail, Experience or Education", () => {
    const text = serializeJsonLd(personJsonLd("en", data, settings));
    const { experience, education } = data.profile.locales.en;
    for (const private_ of [
      data.profile.contact.email!.text,
      ...experience.flatMap((entry) => [entry.employer, entry.roleTitle]),
      ...education.map((entry) => entry.institution),
    ]) {
      expect(text).not.toContain(private_);
    }
  });

  it("leaves out the links the Owner did not give", () => {
    const { email } = data.profile.contact;
    const copy = { ...data, profile: { ...data.profile, contact: { email } } };
    expect(personJsonLd("en", copy, settings)).not.toHaveProperty("sameAs");
  });
});
