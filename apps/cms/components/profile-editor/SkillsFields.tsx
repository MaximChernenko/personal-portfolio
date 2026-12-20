"use client";

// The Profile's Skills (story 13.3; FR-6, Owner decision 2026-12-19):
// ordered, Owner-defined groups, each with a localized name and an ordered
// list of localized skills. No nested categories, ratings or taxonomy. A
// skill is one row: its English and Ukrainian names side by side, then its
// reorder menu and [Remove]. Everything keeps the Owner's order.
import { clsx } from "clsx";
import { inputId } from "@/components/project-editor/EditorField";
import { LocalizedField } from "@/components/project-editor/LocalizedField";
import editor from "@/components/project-editor/ProjectEditor.module.scss";
import {
  addEntry,
  addSkill,
  entryKey,
  idsOf,
  localId,
  moveEntry,
  profileEntryName,
  removeEntry,
  removeSkill,
  SECTION_LIMITS,
  skillKey,
  skillOrderKey,
  textOf,
} from "@/lib/profile-form";
import { EntryActions, type SectionProps } from "./EntryActions";
import styles from "./ProfileSections.module.scss";

/** Draft copy. */
export const SKILLS_COPY = {
  heading: "Skills",
  hint: "Groups of skills, in the order you choose, such as Languages or Practices.",
  empty: "No Skills groups yet.",
  add: "Add Skills group",
  full: `The profile holds at most ${SECTION_LIMITS.skills} Skills groups.`,
  groupName: "Group name",
  skills: "Skills",
  noSkills: "No skills in this group yet.",
  addSkill: "Add skill",
  fullSkills: `A group holds at most ${SECTION_LIMITS.skillsPerGroup} skills.`,
  skill: (position: number) => `Skill ${position}`,
  english: "English",
  ukrainian: "Ukrainian",
  ukrainianMissing: "Ukrainian missing",
} as const;

const TIER1 = "Translate (Tier-1)";
const ID_PREFIX = "profile";

export function SkillsFields(props: SectionProps) {
  const {
    form,
    errors,
    locales,
    onLocale,
    onValue,
    onRichText,
    onEdit,
    onReveal,
  } = props;
  const groups = idsOf(form, "skills");
  const full = groups.length >= SECTION_LIMITS.skills;
  const addId = inputId("skills", ID_PREFIX);
  const titleId = (id: string) =>
    inputId(entryKey("skills", id, "title"), ID_PREFIX);
  const menuId = (id: string) =>
    inputId(entryKey("skills", id, "reorder"), ID_PREFIX);

  return (
    <section
      aria-labelledby="profile-skills-heading"
      className={styles.section}
    >
      <h2 id="profile-skills-heading" className={styles.sectionHeading}>
        {SKILLS_COPY.heading}
      </h2>
      <p className={editor.hint}>{SKILLS_COPY.hint}</p>
      {groups.length === 0 ? (
        <p className={styles.empty}>{SKILLS_COPY.empty}</p>
      ) : (
        <ol className={styles.entries}>
          {groups.map((group, index) => {
            const name = profileEntryName(form, "skills", group);
            const nameField = entryKey("skills", group, "name");
            const skills = idsOf(form, skillOrderKey(group));
            const skillsFull = skills.length >= SECTION_LIMITS.skillsPerGroup;
            const addSkillId = inputId(skillOrderKey(group), ID_PREFIX);
            const skillsLabelId = `${addSkillId}-label`;
            const skillsError = errors.get(skillOrderKey(group));
            const skillMenuId = (skill: string) =>
              inputId(`skills.${group}.skill.${skill}.reorder`, ID_PREFIX);
            return (
              <li key={group} className={styles.entry}>
                <div className={styles.entryHead}>
                  <h3
                    id={titleId(group)}
                    tabIndex={-1}
                    className={styles.entryTitle}
                  >
                    {name}
                  </h3>
                  <EntryActions
                    id={menuId(group)}
                    name={name}
                    index={index}
                    count={groups.length}
                    onMove={(to) =>
                      onEdit(
                        (current) => moveEntry(current, "skills", index, to),
                        menuId(group),
                      )
                    }
                    onRemove={() => {
                      const next = groups[index + 1] ?? groups[index - 1];
                      onEdit(
                        (current) => removeEntry(current, "skills", group),
                        next === undefined ? addId : titleId(next),
                      );
                    }}
                  />
                </div>
                <LocalizedField
                  field={nameField}
                  idPrefix={ID_PREFIX}
                  name={SKILLS_COPY.groupName}
                  required
                  tier={TIER1}
                  locale={locales[nameField] ?? "en"}
                  onLocale={(locale) => onLocale(nameField, locale)}
                  form={form}
                  errors={errors}
                  onText={onValue}
                  onRichText={onRichText}
                  onReveal={onReveal}
                />
                <div
                  role="group"
                  aria-labelledby={skillsLabelId}
                  className={editor.localized}
                >
                  <span id={skillsLabelId} className={editor.pairLegend}>
                    {SKILLS_COPY.skills}
                  </span>
                  <p className={editor.meta}>
                    <span>Required</span>
                    <span className={editor.tier}>{TIER1}</span>
                  </p>
                  {skills.length === 0 ? (
                    <p className={styles.empty}>{SKILLS_COPY.noSkills}</p>
                  ) : (
                    <ol className={styles.skills}>
                      {skills.map((skill, at) => {
                        const label = SKILLS_COPY.skill(at + 1);
                        // As LocalizedField: any empty Tier-1 Ukrainian value.
                        const missing =
                          textOf(form, skillKey(group, skill, "uk")).trim() ===
                          "";
                        return (
                          <li key={skill} className={styles.skill}>
                            {(["en", "uk"] as const).map((locale) => {
                              const key = skillKey(group, skill, locale);
                              const id = inputId(key, ID_PREFIX);
                              const error = errors.get(key);
                              const missingId = `${id}-missing`;
                              return (
                                <div key={locale} className={editor.field}>
                                  <label htmlFor={id} className={editor.label}>
                                    {label},{" "}
                                    {locale === "en"
                                      ? SKILLS_COPY.english
                                      : SKILLS_COPY.ukrainian}
                                  </label>
                                  <div
                                    className={clsx(
                                      editor.control,
                                      error !== undefined && editor.invalid,
                                    )}
                                  >
                                    <input
                                      id={id}
                                      type="text"
                                      autoComplete="off"
                                      lang={locale === "uk" ? "uk" : undefined}
                                      aria-describedby={
                                        [
                                          locale === "uk" &&
                                            missing &&
                                            missingId,
                                          error !== undefined && `${id}-error`,
                                        ]
                                          .filter(Boolean)
                                          .join(" ") || undefined
                                      }
                                      aria-invalid={
                                        error !== undefined ? true : undefined
                                      }
                                      aria-required={
                                        locale === "en" ? true : undefined
                                      }
                                      value={textOf(form, key)}
                                      className={editor.input}
                                      onChange={(event) =>
                                        onValue(key, event.target.value)
                                      }
                                    />
                                  </div>
                                  {locale === "uk" && missing && (
                                    <p
                                      id={missingId}
                                      className={editor.missing}
                                    >
                                      {SKILLS_COPY.ukrainianMissing}
                                    </p>
                                  )}
                                  {error !== undefined && (
                                    <p
                                      id={`${id}-error`}
                                      className={editor.fieldError}
                                    >
                                      {error}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                            <div className={styles.skillActions}>
                              <EntryActions
                                id={skillMenuId(skill)}
                                name={`${name}: ${label}`}
                                index={at}
                                count={skills.length}
                                onMove={(to) =>
                                  onEdit(
                                    (current) =>
                                      moveEntry(
                                        current,
                                        skillOrderKey(group),
                                        at,
                                        to,
                                      ),
                                    skillMenuId(skill),
                                  )
                                }
                                onRemove={() => {
                                  const next = skills[at + 1] ?? skills[at - 1];
                                  onEdit(
                                    (current) =>
                                      removeSkill(current, group, skill),
                                    next === undefined
                                      ? addSkillId
                                      : inputId(
                                          skillKey(group, next, "en"),
                                          ID_PREFIX,
                                        ),
                                  );
                                }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  <button
                    id={addSkillId}
                    type="button"
                    aria-disabled={skillsFull ? true : undefined}
                    aria-describedby={
                      [
                        skillsFull && `${addSkillId}-limit`,
                        skillsError !== undefined && `${addSkillId}-error`,
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                    className={styles.add}
                    onClick={() => {
                      if (skillsFull) return;
                      const skill = localId();
                      onEdit(
                        (current) => addSkill(current, group, skill),
                        inputId(skillKey(group, skill, "en"), ID_PREFIX),
                      );
                    }}
                  >
                    {SKILLS_COPY.addSkill}
                  </button>
                  {skillsFull && (
                    <p id={`${addSkillId}-limit`} className={styles.limit}>
                      {SKILLS_COPY.fullSkills}
                    </p>
                  )}
                  {skillsError !== undefined && (
                    <p id={`${addSkillId}-error`} className={editor.fieldError}>
                      {skillsError}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <button
        id={addId}
        type="button"
        aria-disabled={full ? true : undefined}
        aria-describedby={full ? `${addId}-limit` : undefined}
        className={styles.add}
        onClick={() => {
          if (full) return;
          const id = localId();
          onEdit(
            (current) => addEntry(current, "skills", id),
            inputId(entryKey("skills", id, "name-en"), ID_PREFIX),
          );
        }}
      >
        {SKILLS_COPY.add}
      </button>
      {full && (
        <p id={`${addId}-limit`} className={styles.limit}>
          {SKILLS_COPY.full}
        </p>
      )}
      {errors.get("skills") !== undefined && (
        <p className={editor.fieldError}>{errors.get("skills")}</p>
      )}
    </section>
  );
}
