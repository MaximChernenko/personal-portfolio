# Portfolio CMS: Product Concept

**A personal developer portfolio, run by its own custom CMS, that shows the engineer through evidence rather than a list of skills.**

## What it is and why it exists

A public portfolio site plus a single-user content management system that only the owner uses. It serves two goals of equal weight:

- **Product goal:** a strong career asset aimed at full-time roles and long-term contracts.
- **Learning goal:** hands-on full-stack growth covering backend work (API, database, auth, validation, publishing), the BMAD method, and AI-assisted development with Claude Code.

Markdown and Git could cover most content needs, so the custom CMS is partly a deliberate learning choice. It is also justified as a product: commercial work is under NDA, which makes this project the only place where full public evidence (code, decisions, tests, CI, performance) can be shown.

## Who it's for

- **Primary: recruiters, hiring managers and engineering leaders.** Recruiters need to grasp level, expertise and role fit within seconds, often on a phone. Engineering leaders need evidence of judgement: real decisions, trade-offs and problem-solving, not tech badges.
- **Secondary: potential clients.** They need commercial experience, maintainable delivery and concrete outcomes over technology lists.
- Ukrainian-speaking visitors get the core site in their own language.

## Identity and positioning

> "An experienced, product-minded software engineer who builds reliable, maintainable systems, understands the bigger picture, and makes thoughtful technical decisions."

Honest positioning: the owner's strongest expertise is frontend, and they are actively expanding into full-stack. The site never presents them as an established backend expert.

## Guiding principles

1. **AI-assisted implementation, human-owned engineering.** AI writes code, but the owner owns priorities, architecture approval and quality, and must be able to explain every critical part. A short "can explain it" note is part of the definition of done for significant or unfamiliar work.
2. **Ambitious visual experience with disciplined engineering.** A bold, cyberpunk-inspired design system that never trades away accessibility or performance.
3. **Authentic professional positioning supported by credible evidence.** Nothing is claimed that cannot be shown. Case studies stay NDA-safe and describe only verified results.

## What launches

**Technical MVP / early deployment (first milestone).** A smaller working version in a real production environment, used to validate architecture, CI/CD, hosting and publishing.

**Professional launch (all MUST items):**
- Polished homepage, experience, skills and a few honest NDA-safe projects, with contact, GitHub and LinkedIn links
- English plus complete Ukrainian core content (navigation, home, experience, project summaries). Deep technical documents may stay in English only.
- Light and dark themes, equally polished, presented as two lighting conditions of one design world
- WCAG 2.2 AA accessibility, strong performance and SEO, localized link previews for sharing
- CMS core flow: **Edit, Preview, Publish**, with draft previews rendered by the real public site components
- One deep, evidence-backed case study about this project (architecture, 2–3 decision records, tests, accessibility and performance checks, CI/CD, an honest account of the AI contribution)
- Reliable deployment with basic automated quality checks, and no placeholders or broken links

## Deliberately out of scope

Contact form at launch; services, pricing or freelance pages; LinkedIn sync, ATS integrations, multi-version resumes; per-employer tailored versions; multi-user editing, approval workflows, inline editing, complex version history. PDF CV, more case studies and advanced CMS features may come after launch.

## Key risks and open questions

- **Ambitious solo scope.** The owner accepted this deliberately. A realistic effort range still has to be estimated in planning.
- **Real-component preview with a mostly static public site** is likely the hardest technical item. Its feasibility needs architecture review.
- **Frontend work may crowd out backend learning.** Most launch additions are design and frontend work. One suggestion is to weight the Technical MVP toward a full backend Edit, Preview, Publish slice.
- **Still undecided:** rendering and publishing strategy, admin placement (a protected admin area in the same frontend is the current preference), auth, media, hosting, and whether to use Next.js (a preliminary assumption). Visual concepts for both themes and the performance targets also remain open.
