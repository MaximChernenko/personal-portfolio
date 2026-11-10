// Every built public page with its document language. The site specs
// (pages, header, motion) run over this list: add each new page here.
export const PAGES = [{ path: "/", lang: "en" }] as const;

// The Owner's public identity as shipped (story 6.4, Owner Decision 4); the
// specs assert this real content, not scaffold text.
export const OWNER = {
  name: "Maksym Chernenko",
  professionalTitle: "Senior Frontend Engineer",
  email: "mailto:chernenko.maxim.14@gmail.com",
  github: "https://github.com/MaximChernenko",
  linkedin: "https://www.linkedin.com/in/maksym-chernenko/",
} as const;
