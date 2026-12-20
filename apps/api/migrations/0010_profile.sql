-- The Profile Singleton (story 13.1; AD-3, AD-4, AD-5, AD-8, AD-9, AD-10;
-- Owner D1, D2, 2026-12-19). Runs as portfolio_migrator in one transaction.
-- Expand-only: Project Save, Discard, Publish, Read, List, the export and the
-- dispatch keep working unchanged, and no column, constraint or row is
-- removed (the type CHECK is replaced by a wider one).
--
-- content_item.type gains 'profile'. The Profile is a content_item without a
-- subtype table (AD-4), unique per type: the partial unique index
-- content_item_profile_singleton allows at most one row of type 'profile'
-- for every role (AD-5's Singleton backstop). slug_registry keeps its
-- 'project'-only CHECK: a Profile revision snapshots the fixed slug
-- 'profile' (AD-8 `/<locale>/profile/`), which never enters the registry, so
-- it cannot collide with a Project slug or a `/work/<slug>/` route.
--
-- The seed (Owner D2): the Singleton, already Published, with exactly the
-- public identity the site hardcoded until this story (packages/public-ui
-- dictionaries and identity): name, professional title and introduction in
-- English and Ukrainian, and the e-mail, GitHub and LinkedIn contacts. No
-- other facts. It runs only when no Profile exists, so an existing Profile
-- (edited, saved or published since) is never overwritten, and it writes one
-- consistent first revision through every constraint and trigger, in the
-- order a Publish does:
--
-- 1. the item, with the body as its Working Copy (LC-1), governance `{}`;
-- 2. revision 1, copied in SQL from that Working Copy: schema version 1,
--    available Locales {en,uk}, NDA snapshot false, slug 'profile';
-- 3. site_state.content_version raised by exactly 1 (0006's monotonic
--    trigger), the value the revision is live at;
-- 4. the item: live pointer, live_content_version (step 3's value),
--    first_published_at from the database clock (0006 write-once), the
--    Working Copy cleared and edit_version + 1 (0003's step trigger).
--
-- No dispatch attempt covers the seed's content_version, so the CMS reports
-- the Profile "Not yet deployed" (or "Status unavailable") until the served
-- version.json reaches it, then Live (AD-11, deriveVisibility unchanged).
--
-- Re-running this file changes nothing: the CHECK is replaced by the same
-- one, the index exists, and the seed finds the Profile. The integration
-- tests run it twice.
--
-- Grants: none. portfolio_api already has what Profile Save, Discard and
-- Publish write (0003, 0005, 0006); it has no create path for a Profile, and
-- the index refuses a second one.
--
-- Locks: the first statement takes ACCESS EXCLUSIVE on the three tables it
-- changes, content_item first, the order every existing statement uses, so
-- no lock is upgraded later: a Save, Discard or Publish already holding its
-- row lock finishes first, and one that arrives later waits for the
-- migration, bounded by its lock_timeout (503). Replacing the CHECK scans
-- content_item; building the index scans it once.

LOCK TABLE content_item, published_revision, site_state IN ACCESS EXCLUSIVE MODE;

ALTER TABLE content_item
  DROP CONSTRAINT IF EXISTS content_item_type_check,
  ADD CONSTRAINT content_item_type_check CHECK (type IN ('project', 'profile'));

CREATE UNIQUE INDEX IF NOT EXISTS content_item_profile_singleton
  ON content_item (type) WHERE type = 'profile';

DO $seed$
DECLARE
  profile_id bigint;
  revision_id bigint;
  version bigint;
BEGIN
  IF EXISTS (SELECT FROM content_item WHERE type = 'profile') THEN
    RETURN;
  END IF;

  INSERT INTO content_item
    (type, working_body, working_governance, working_schema_version, working_saved_at)
  VALUES ('profile', $body${
  "name": {
    "en": "Maksym Chernenko",
    "uk": "Максим Черненко"
  },
  "professionalTitle": {
    "en": "Senior Frontend Engineer",
    "uk": "Senior Frontend Engineer"
  },
  "introduction": {
    "en": [
      "I specialize in building accessible, high-performance web applications with React and TypeScript, with a strong focus on frontend architecture, complex user interfaces, and long-term maintainability.",
      "My approach combines engineering discipline, thoughtful user experience, and measurable improvements in performance and code quality. I take an end-to-end approach to software development, connecting frontend architecture, backend systems, and AI-driven engineering practices."
    ],
    "uk": [
      "Спеціалізуюся на розробці доступних і високопродуктивних вебзастосунків із використанням React та TypeScript, приділяючи особливу увагу frontend-архітектурі, складним користувацьким інтерфейсам і довгостроковій підтримуваності коду.",
      "Мій підхід поєднує інженерну дисципліну, продуманий користувацький досвід і вимірювані покращення продуктивності та якості коду. Застосовую комплексний підхід до розробки програмного забезпечення, поєднуючи frontend-архітектуру, backend-системи та AI-driven інженерні практики."
    ]
  },
  "email": "chernenko.maxim.14@gmail.com",
  "githubUrl": "https://github.com/MaximChernenko",
  "linkedinUrl": "https://www.linkedin.com/in/maksym-chernenko/"
}$body$::jsonb, '{}'::jsonb, 1, statement_timestamp())
  RETURNING id INTO profile_id;

  INSERT INTO published_revision
    (item_id, revision_no, schema_version, body, governance,
     available_locales, nda_effective_sensitive, slug)
  SELECT id, 1, working_schema_version, working_body, working_governance,
         '{en,uk}'::text[], false, 'profile'
    FROM content_item WHERE id = profile_id
  RETURNING id INTO revision_id;

  UPDATE site_state SET content_version = content_version + 1
  RETURNING content_version INTO version;

  UPDATE content_item SET
    live_revision_id = revision_id,
    live_content_version = version,
    first_published_at = statement_timestamp(),
    working_body = NULL,
    working_governance = NULL,
    working_schema_version = NULL,
    working_saved_at = NULL,
    edit_version = edit_version + 1
  WHERE id = profile_id;
END $seed$;
