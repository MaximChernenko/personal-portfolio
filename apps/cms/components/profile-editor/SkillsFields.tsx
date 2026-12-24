"use client";

// The Profile's Skills (story 13.3; FR-6, Owner decision 2026-12-19):
// ordered, Owner-defined groups, each with a localized name and an ordered
// list of localized skills. No nested categories, ratings or taxonomy. A
// skill is one row: its English and Ukrainian names side by side, then its
// reorder menu and [Remove]. Everything keeps the Owner's order. Each group
// is a collapsible card; groups and, within its group, each skill also
// reorder by dragging their handle (refinement 2026-12-20).
import { clsx } from "clsx";
import { EntityCard } from "@/components/entity-card/EntityCard";
import { inputId } from "@/components/project-editor/EditorField";
import { LocalizedField } from "@/components/project-editor/LocalizedField";
import editor from "@/components/project-editor/ProjectEditor.module.scss";
import {
  DragHandle,
  DropIndicator,
  ReorderList,
  useReorderItem,
} from "@/components/reorder-list/ReorderList";
import { EditorSection } from "@/components/section-nav/EditorSection";
import { errorsWithin } from "@/lib/live-errors";
import {
  addEntry,
  addSkill,
  entryKey,
  idsOf,
  localId,
  moveEntry,
  profileEntryName,
  profileEntrySummary,
  profileEntryTitle,
  removeEntry,
  removeSkill,
  SECTION_LIMITS,
  skillKey,
  skillOrderKey,
  textOf,
  type ProfileForm,
  type ProfileFormValue,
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
    missing,
    locales,
    onLocale,
    onValue,
    onRichText,
    onEdit,
    onReveal,
    expanded,
    onToggle,
    onExpand,
  } = props;
  const groups = idsOf(form, "skills");
  const full = groups.length >= SECTION_LIMITS.skills;
  const addId = inputId("skills", ID_PREFIX);
  const titleId = (id: string) =>
    inputId(entryKey("skills", id, "title"), ID_PREFIX);
  const menuId = (id: string) =>
    inputId(entryKey("skills", id, "reorder"), ID_PREFIX);

  return (
    <EditorSection
      id="section-skills"
      name={SKILLS_COPY.heading}
      headingId="profile-skills-heading"
      className={styles.section}
    >
      <h2 id="profile-skills-heading" className={styles.sectionHeading}>
        {SKILLS_COPY.heading}
      </h2>
      <p className={editor.hint}>{SKILLS_COPY.hint}</p>
      {groups.length === 0 ? (
        <p className={styles.empty}>{SKILLS_COPY.empty}</p>
      ) : (
        <ReorderList
          ids={groups}
          nameOf={(group) => profileEntryTitle(form, "skills", group)}
          onMove={(from, to) =>
            onEdit((current) => moveEntry(current, "skills", from, to), null)
          }
        >
          <ol className={styles.entries}>
            {groups.map((group, index) => {
              const name = profileEntryName(form, "skills", group);
              const nameField = entryKey("skills", group, "name");
              const skills = idsOf(form, skillOrderKey(group));
              const skillsFull = skills.length >= SECTION_LIMITS.skillsPerGroup;
              const addSkillId = inputId(skillOrderKey(group), ID_PREFIX);
              const skillsLabelId = `${addSkillId}-label`;
              const skillsError = errors.get(skillOrderKey(group));
              return (
                <EntityCard
                  key={group}
                  id={titleId(group)}
                  entryId={group}
                  title={profileEntryTitle(form, "skills", group)}
                  summary={profileEntrySummary(form, "skills", group)}
                  expanded={expanded.skills === group}
                  onToggle={() => onToggle("skills", group)}
                  errorCount={errorsWithin(errors, `skills.${group}.`)}
                  reorderable={groups.length > 1}
                  actions={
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
                  }
                >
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
                    missing={missing}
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
                      <ReorderList
                        ids={skills}
                        nameOf={(skill) => skillName(form, group, skill)}
                        onMove={(from, to) =>
                          onEdit(
                            (current) =>
                              moveEntry(
                                current,
                                skillOrderKey(group),
                                from,
                                to,
                              ),
                            null,
                          )
                        }
                      >
                        <ol className={styles.skills}>
                          {skills.map((skill, at) => (
                            <SkillRow
                              key={skill}
                              group={group}
                              skill={skill}
                              index={at}
                              count={skills.length}
                              groupName={name}
                              form={form}
                              errors={errors}
                              missing={missing.has(
                                skillKey(group, skill, "uk"),
                              )}
                              onValue={onValue}
                              onMove={(to) =>
                                onEdit(
                                  (current) =>
                                    moveEntry(
                                      current,
                                      skillOrderKey(group),
                                      at,
                                      to,
                                    ),
                                  skillMenuId(group, skill),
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
                          ))}
                        </ol>
                      </ReorderList>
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
                      className={styles.addInCard}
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
                      <p
                        id={`${addSkillId}-error`}
                        className={editor.fieldError}
                      >
                        {skillsError}
                      </p>
                    )}
                  </div>
                </EntityCard>
              );
            })}
          </ol>
        </ReorderList>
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
          onExpand("skills", id);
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
    </EditorSection>
  );
}

const skillMenuId = (group: string, skill: string) =>
  inputId(`skills.${group}.skill.${skill}.reorder`, ID_PREFIX);

/** Draft copy: a skill's name while dragging (English, else Ukrainian). */
function skillName(form: ProfileForm, group: string, skill: string): string {
  const position = idsOf(form, skillOrderKey(group)).indexOf(skill) + 1;
  const text =
    textOf(form, skillKey(group, skill, "en")).trim() ||
    textOf(form, skillKey(group, skill, "uk")).trim();
  return text === ""
    ? SKILLS_COPY.skill(position)
    : `${SKILLS_COPY.skill(position)} (${text})`;
}

interface SkillRowProps {
  readonly group: string;
  readonly skill: string;
  readonly index: number;
  readonly count: number;
  /** The group's name, for the reorder menu ("Skills group 1 (…): Skill 2"). */
  readonly groupName: string;
  readonly form: ProfileForm;
  readonly errors: ReadonlyMap<string, string>;
  /** Its Ukrainian name is missing (story 18.2, the shared rule). */
  readonly missing: boolean;
  onValue(key: string, value: ProfileFormValue): void;
  onMove(to: number): void;
  onRemove(): void;
}

/**
 * One skill: its handle, its English and Ukrainian names, then its reorder
 * menu and [Remove]. Side by side (a 560px list), the row is a grid of three
 * rows, label, input and feedback, that both names share (subgrid): the
 * labels line up, the inputs line up with each other and with the handle
 * and actions, and "Ukrainian missing" or an error goes in the row below,
 * which takes no space while it is empty. Narrower, everything stacks.
 */
function SkillRow({
  group,
  skill,
  index,
  count,
  groupName,
  form,
  errors,
  missing,
  onValue,
  onMove,
  onRemove,
}: SkillRowProps) {
  const { setNode, dragging, edge } = useReorderItem(skill);
  const label = SKILLS_COPY.skill(index + 1);
  return (
    <li
      ref={setNode}
      className={clsx(styles.skill, dragging && styles.skillDragging)}
    >
      <DropIndicator edge={edge} />
      <DragHandle
        id={skill}
        disabled={count < 2}
        className={styles.skillHandle}
      />
      {(["en", "uk"] as const).map((locale) => {
        const key = skillKey(group, skill, locale);
        const id = inputId(key, ID_PREFIX);
        const error = errors.get(key);
        const missingId = `${id}-missing`;
        const showsMissing = locale === "uk" && missing;
        return (
          <div
            key={locale}
            className={clsx(
              styles.skillField,
              locale === "en" ? styles.skillEn : styles.skillUk,
            )}
          >
            <label htmlFor={id} className={editor.label}>
              {label},{" "}
              {locale === "en" ? SKILLS_COPY.english : SKILLS_COPY.ukrainian}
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
                    showsMissing && missingId,
                    error !== undefined && `${id}-error`,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                aria-invalid={error !== undefined ? true : undefined}
                aria-required={locale === "en" ? true : undefined}
                value={textOf(form, key)}
                className={editor.input}
                onChange={(event) => onValue(key, event.target.value)}
              />
            </div>
            {(showsMissing || error !== undefined) && (
              <div className={styles.skillFeedback}>
                {showsMissing && (
                  <p id={missingId} className={editor.missing}>
                    {SKILLS_COPY.ukrainianMissing}
                  </p>
                )}
                {error !== undefined && (
                  <p id={`${id}-error`} className={editor.fieldError}>
                    {error}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
      <div className={styles.skillActions}>
        <EntryActions
          id={skillMenuId(group, skill)}
          name={`${groupName}: ${label}`}
          index={index}
          count={count}
          onMove={onMove}
          onRemove={onRemove}
        />
      </div>
    </li>
  );
}
