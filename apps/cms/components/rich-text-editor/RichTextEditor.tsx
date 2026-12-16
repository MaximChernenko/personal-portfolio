"use client";

// The CMS rich-text editor (story 8.3 D17, D19; EXPERIENCE.md Field,
// rich-text rules): Tiptap on the AD-18 schema (lib/rich-text-extensions),
// with a labelled toolbar of named buttons (`aria-pressed` on toggles,
// roving focus, so Tab moves toolbar → text → out of the field) and an
// editable area that carries the field's label, description, `lang` and
// invalid state like a plain input. The doc it reports is the stored form:
// no conversion, no HTML. CSP: Tiptap's injected stylesheet is off
// (`injectCSS: false`); every style is in the CSS module.
import { isAllowedLinkHref, type RichText } from "@portfolio/contracts";
import {
  Popover,
  PopoverDisclosure,
  Toolbar,
  ToolbarItem,
  ToolbarSeparator,
  Tooltip,
  TooltipAnchor,
  TooltipProvider,
  usePopoverStore,
} from "@ariakit/react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import { clsx } from "clsx";
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  BoldIcon,
  BulletListIcon,
  ClearFormatIcon,
  CodeBlockIcon,
  IndentIcon,
  InlineCodeIcon,
  ItalicIcon,
  LinkIcon,
  OrderedListIcon,
  OutdentIcon,
  RedoIcon,
  UndoIcon,
} from "@/components/icons/Icons";
import { LINK_MESSAGE, contentEqual } from "@/lib/project-form";
import { richTextExtensions } from "@/lib/rich-text-extensions";
import styles from "./RichTextEditor.module.scss";

/** Draft copy: the toolbar's names and the link popover. */
export const RICH_TEXT_COPY = {
  heading2: "H2 heading",
  heading3: "H3 heading",
  bold: "Bold",
  italic: "Italic",
  code: "Inline code",
  bulletList: "Bulleted list",
  orderedList: "Numbered list",
  indent: "Indent list item",
  outdent: "Outdent list item",
  link: "Link",
  codeBlock: "Code block",
  clear: "Clear formatting",
  undo: "Undo",
  redo: "Redo",
  linkAddress: "Link address",
  linkHint: "https://… or mailto:…",
  applyLink: "Apply link",
  removeLink: "Remove link",
  clearHint:
    "Removes bold, italic, code and links, and turns headings, lists and code blocks back into paragraphs.",
  indentHint: "Lists nest at most two levels.",
  codeBlockHint: "Keeps line breaks and spacing.",
  unloadable:
    "This text cannot be shown in the editor. It is kept unchanged and is saved as stored.",
} as const;

const MAC =
  typeof navigator !== "undefined" &&
  /Mac|iP(hone|ad|od)/.test(navigator.platform);
const MOD = MAC ? "⌘" : "Ctrl+";
const ALT = MAC ? "⌥" : "Alt+";
const SHIFT = MAC ? "⇧" : "Shift+";

export interface RichTextEditorProps {
  /** The editable area's DOM id (the field id, for focus and links). */
  readonly id: string;
  /** Ids naming the field ("Summary" + the locale token). */
  readonly labelledBy: string;
  readonly describedBy?: string;
  readonly lang?: "uk";
  readonly invalid?: boolean;
  /** Publish requires the field (`aria-required`). */
  readonly required?: boolean;
  /** The toolbar's accessible name, e.g. "Summary EN formatting". */
  readonly toolbarLabel: string;
  readonly value: RichText;
  onChange(value: RichText): void;
}

interface ToolState {
  readonly heading2: boolean;
  readonly heading3: boolean;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly code: boolean;
  readonly bulletList: boolean;
  readonly orderedList: boolean;
  readonly link: boolean;
  readonly codeBlock: boolean;
  readonly can: {
    readonly heading2: boolean;
    readonly heading3: boolean;
    readonly bold: boolean;
    readonly italic: boolean;
    readonly code: boolean;
    readonly bulletList: boolean;
    readonly orderedList: boolean;
    readonly indent: boolean;
    readonly outdent: boolean;
    readonly link: boolean;
    readonly codeBlock: boolean;
    readonly undo: boolean;
    readonly redo: boolean;
  };
}

/** How many lists enclose the selection. */
function listLevel(editor: Editor): number {
  const { $from } = editor.state.selection;
  let level = 0;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (name === "bulletList" || name === "orderedList") level += 1;
  }
  return level;
}

/**
 * Sinking keeps lists within two levels: not from the second level, and not
 * a first-level item that already holds a nested list.
 */
function canIndent(editor: Editor): boolean {
  const level = listLevel(editor);
  if (level >= 2) return false;
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === "listItem") {
      let nested = false;
      node.forEach((child) => {
        if (
          child.type.name === "bulletList" ||
          child.type.name === "orderedList"
        ) {
          nested = true;
        }
      });
      return !nested;
    }
  }
  return true;
}

function toolState(editor: Editor): ToolState {
  const can = editor.can();
  const inCode = editor.isActive("codeBlock") || editor.isActive("code");
  return {
    heading2: editor.isActive("heading", { level: 2 }),
    heading3: editor.isActive("heading", { level: 3 }),
    bold: editor.isActive("bold"),
    italic: editor.isActive("italic"),
    code: editor.isActive("code"),
    bulletList: editor.isActive("bulletList"),
    orderedList: editor.isActive("orderedList"),
    link: editor.isActive("link"),
    codeBlock: editor.isActive("codeBlock"),
    can: {
      heading2: can.toggleHeading({ level: 2 }),
      heading3: can.toggleHeading({ level: 3 }),
      bold: can.toggleBold(),
      italic: can.toggleItalic(),
      code: can.toggleCode(),
      bulletList: can.toggleBulletList(),
      orderedList: can.toggleOrderedList(),
      indent: canIndent(editor) && can.sinkListItem("listItem"),
      outdent: can.liftListItem("listItem"),
      link: !inCode,
      codeBlock: can.toggleCodeBlock(),
      undo: can.undo(),
      redo: can.redo(),
    },
  };
}

/**
 * The toolbar before the Owner first focuses this editor (maintenance
 * 2026-12-16): ProseMirror starts with the selection at the document's
 * start, so a doc opening with a subheading or bold text would show those
 * tools pressed on a field nobody touched. Nothing is pressed until then;
 * which tools are available stays as computed.
 */
function neutral(state: ToolState): ToolState {
  return {
    ...state,
    heading2: false,
    heading3: false,
    bold: false,
    italic: false,
    code: false,
    bulletList: false,
    orderedList: false,
    link: false,
    codeBlock: false,
  };
}

/**
 * Re-renders only when its own props change: `onChange` is read through a
 * ref, so a new callback identity (an inline arrow in the parent) does not
 * re-render every editor on each keystroke elsewhere.
 */
export const RichTextEditor = memo(RichTextEditorImpl, (before, after) =>
  (Object.keys(after) as (keyof RichTextEditorProps)[]).every(
    (key) => key === "onChange" || before[key] === after[key],
  ),
);

function RichTextEditorImpl({
  id,
  labelledBy,
  describedBy,
  lang,
  invalid = false,
  required = false,
  toolbarLabel,
  value,
  onChange,
}: RichTextEditorProps) {
  // The doc this editor last reported: an equal `value` coming back is not
  // pushed into the editor again.
  const emitted = useRef<RichText>(value);
  const onChangeRef = useRef(onChange);
  const openLinkRef = useRef<() => void>(() => {});
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const attributes = useMemo(
    () =>
      Object.fromEntries(
        Object.entries({
          id,
          role: "textbox",
          "aria-multiline": "true",
          "aria-labelledby": labelledBy,
          "aria-describedby": describedBy,
          "aria-invalid": invalid ? "true" : undefined,
          "aria-required": required ? "true" : undefined,
          lang,
          class: styles.content,
          spellcheck: "true",
        }).filter(([, attribute]) => attribute !== undefined),
      ) as Record<string, string>,
    [id, labelledBy, describedBy, invalid, required, lang],
  );

  const editorProps = useCallback(
    (attrs: Record<string, string>) => ({
      attributes: attrs,
      handleKeyDown: (_view: unknown, event: KeyboardEvent) => {
        if (
          (event.metaKey || event.ctrlKey) &&
          !event.altKey &&
          !event.shiftKey &&
          event.key.toLowerCase() === "k"
        ) {
          event.preventDefault();
          openLinkRef.current();
          return true;
        }
        return false;
      },
    }),
    [],
  );

  // One extension set per editor, never rebuilt on a re-render.
  const [extensions] = useState(richTextExtensions);
  // A stored doc the editor cannot hold is never shown empty and saved
  // over (D13): the field turns read-only and says so; Save sends it as
  // stored, because nothing in it changed.
  const [unloadable, setUnloadable] = useState(false);
  const editor = useEditor({
    extensions,
    content: value,
    injectCSS: false,
    enableContentCheck: true,
    onContentError: ({ editor: current }) => {
      current.setEditable(false, false);
      setUnloadable(true);
    },
    // Created in the first render, so the toolbar and the text paint with
    // the rest of the form instead of a frame later (no layout shift on
    // load). Safe: this editor never renders on the server; the static
    // export holds no editor, which appears only after the client-side
    // session check.
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    enableInputRules: true,
    enablePasteRules: true,
    editorProps: editorProps(attributes),
    onUpdate: ({ editor: current }) => {
      const doc = current.getJSON() as RichText;
      emitted.current = doc;
      onChangeRef.current(doc);
    },
  });

  // The label, description and state follow the field without a new editor.
  useEffect(() => {
    if (editor === null || editor.isDestroyed) return;
    editor.setOptions({ editorProps: editorProps(attributes) });
  }, [editor, attributes, editorProps]);

  // A value set from outside (a confirmed Save showing the stored doc).
  useEffect(() => {
    if (editor === null || editor.isDestroyed) return;
    if (value === emitted.current || contentEqual(value, emitted.current)) {
      return;
    }
    emitted.current = value;
    editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, value]);

  const selected = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current === null ? null : toolState(current),
  });
  // Before the editor's first transaction the hook has no snapshot yet: the
  // toolbar shows from the moment the editor exists.
  const current = selected ?? (editor === null ? null : toolState(editor));
  // Engaged from the first focus on, for good: a toolbar command focuses
  // the editor first, and a blur (to the toolbar, to another field) keeps
  // the states, which follow the selection from then on.
  const [engaged, setEngaged] = useState(false);
  useEffect(() => {
    if (editor === null || engaged) return;
    const engage = () => setEngaged(true);
    editor.on("focus", engage);
    return () => {
      editor.off("focus", engage);
    };
  }, [editor, engaged]);
  const state = current === null || engaged ? current : neutral(current);

  return (
    <div className={clsx(styles.editor, invalid && styles.invalid)}>
      {unloadable && (
        <p role="alert" className={styles.unloadable}>
          {RICH_TEXT_COPY.unloadable}
        </p>
      )}
      {editor !== null && state !== null && !unloadable && (
        <EditorToolbar
          editor={editor}
          state={state}
          label={toolbarLabel}
          controls={id}
          openLinkRef={openLinkRef}
        />
      )}
      <EditorContent editor={editor} className={styles.surface} />
    </div>
  );
}

/**
 * A toolbar button's tooltip, shown on hover and on keyboard focus and
 * closed with Escape (Ariakit): the action's name, what it does where the
 * name is not enough, and its shortcut. Rendered in place (no portal), like
 * every CMS popover. Assistive tech gets the same words without the
 * tooltip: the button is named by its `aria-label` and described by a
 * hidden copy of the explanation and shortcut (`describedBy` hands the id
 * to the anchor), whether or not the tooltip is showing.
 */
function ToolTip({
  label,
  hint,
  shortcut,
  anchor,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly shortcut?: string;
  anchor(describedBy: string | undefined): ReactNode;
}) {
  const descriptionId = useId();
  const description = [hint, shortcut].filter(Boolean).join(" ");
  return (
    <TooltipProvider placement="top" timeout={300}>
      {anchor(description === "" ? undefined : descriptionId)}
      {description !== "" && (
        <span id={descriptionId} hidden>
          {description}
        </span>
      )}
      <Tooltip
        portal={false}
        unmountOnHide
        gutter={6}
        className={styles.tooltip}
      >
        <span aria-hidden="true" className={styles.tooltipName}>
          {label}
        </span>
        {hint !== undefined && (
          <span className={styles.tooltipHint}>{hint}</span>
        )}
        {shortcut !== undefined && (
          <kbd className={styles.tooltipKey}>{shortcut}</kbd>
        )}
      </Tooltip>
    </TooltipProvider>
  );
}

interface ToolProps {
  readonly label: string;
  readonly hint?: string;
  readonly shortcut?: string;
  readonly pressed?: boolean;
  readonly enabled?: boolean;
  readonly icon: ReactNode;
  run(): void;
}

function Tool({
  label,
  hint,
  shortcut,
  pressed,
  enabled = true,
  icon,
  run,
}: ToolProps) {
  return (
    <ToolTip
      label={label}
      hint={hint}
      shortcut={shortcut}
      anchor={(describedBy) => (
        <TooltipAnchor
          render={
            <ToolbarItem
              className={styles.tool}
              aria-label={label}
              aria-describedby={describedBy}
              aria-pressed={pressed}
              disabled={!enabled}
              accessibleWhenDisabled
              // Keep the text selection where it is while it is pressed.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (enabled) run();
              }}
            />
          }
        >
          {icon}
        </TooltipAnchor>
      )}
    />
  );
}

function EditorToolbar({
  editor,
  state,
  label,
  controls,
  openLinkRef,
}: {
  readonly editor: Editor;
  readonly state: ToolState;
  readonly label: string;
  readonly controls: string;
  readonly openLinkRef: { current: () => void };
}) {
  const chain = () => editor.chain().focus();
  const { can } = state;
  return (
    <Toolbar
      aria-label={label}
      aria-controls={controls}
      className={styles.toolbar}
      focusLoop
    >
      <div className={styles.group}>
        <Tool
          label={RICH_TEXT_COPY.heading2}
          shortcut={`${MOD}${ALT}2`}
          pressed={state.heading2}
          enabled={can.heading2}
          icon={<span className={styles.glyph}>H2</span>}
          run={() => chain().toggleHeading({ level: 2 }).run()}
        />
        <Tool
          label={RICH_TEXT_COPY.heading3}
          shortcut={`${MOD}${ALT}3`}
          pressed={state.heading3}
          enabled={can.heading3}
          icon={<span className={styles.glyph}>H3</span>}
          run={() => chain().toggleHeading({ level: 3 }).run()}
        />
      </div>
      <ToolbarSeparator className={styles.separator} />
      <div className={styles.group}>
        <Tool
          label={RICH_TEXT_COPY.bold}
          shortcut={`${MOD}B`}
          pressed={state.bold}
          enabled={can.bold}
          icon={<BoldIcon />}
          run={() => chain().toggleBold().run()}
        />
        <Tool
          label={RICH_TEXT_COPY.italic}
          shortcut={`${MOD}I`}
          pressed={state.italic}
          enabled={can.italic}
          icon={<ItalicIcon />}
          run={() => chain().toggleItalic().run()}
        />
        <Tool
          label={RICH_TEXT_COPY.code}
          shortcut={`${MOD}E`}
          pressed={state.code}
          enabled={can.code}
          icon={<InlineCodeIcon />}
          run={() => chain().toggleCode().run()}
        />
        <LinkTool
          editor={editor}
          active={state.link}
          enabled={can.link}
          openLinkRef={openLinkRef}
        />
      </div>
      <ToolbarSeparator className={styles.separator} />
      <div className={styles.group}>
        <Tool
          label={RICH_TEXT_COPY.bulletList}
          shortcut={`${MOD}${SHIFT}8`}
          pressed={state.bulletList}
          enabled={can.bulletList}
          icon={<BulletListIcon />}
          run={() => chain().toggleBulletList().run()}
        />
        <Tool
          label={RICH_TEXT_COPY.orderedList}
          shortcut={`${MOD}${SHIFT}7`}
          pressed={state.orderedList}
          enabled={can.orderedList}
          icon={<OrderedListIcon />}
          run={() => chain().toggleOrderedList().run()}
        />
        <Tool
          label={RICH_TEXT_COPY.indent}
          hint={RICH_TEXT_COPY.indentHint}
          shortcut={`${MOD}]`}
          enabled={can.indent}
          icon={<IndentIcon />}
          run={() => chain().sinkListItem("listItem").run()}
        />
        <Tool
          label={RICH_TEXT_COPY.outdent}
          shortcut={`${MOD}[`}
          enabled={can.outdent}
          icon={<OutdentIcon />}
          run={() => chain().liftListItem("listItem").run()}
        />
        <Tool
          label={RICH_TEXT_COPY.codeBlock}
          hint={RICH_TEXT_COPY.codeBlockHint}
          shortcut={`${MOD}${ALT}C`}
          pressed={state.codeBlock}
          enabled={can.codeBlock}
          icon={<CodeBlockIcon />}
          run={() => chain().toggleCodeBlock().run()}
        />
      </div>
      <ToolbarSeparator className={styles.separator} />
      <div className={styles.group}>
        <Tool
          label={RICH_TEXT_COPY.clear}
          hint={RICH_TEXT_COPY.clearHint}
          icon={<ClearFormatIcon />}
          run={() => chain().unsetAllMarks().clearNodes().run()}
        />
        <Tool
          label={RICH_TEXT_COPY.undo}
          shortcut={`${MOD}Z`}
          enabled={can.undo}
          icon={<UndoIcon />}
          run={() => chain().undo().run()}
        />
        <Tool
          label={RICH_TEXT_COPY.redo}
          shortcut={MAC ? `${MOD}${SHIFT}Z` : `${MOD}Y`}
          enabled={can.redo}
          icon={<RedoIcon />}
          run={() => chain().redo().run()}
        />
      </div>
    </Toolbar>
  );
}

/** The Link button and its popover: address, Apply, Remove. Mod+K opens it. */
function LinkTool({
  editor,
  active,
  enabled,
  openLinkRef,
}: {
  readonly editor: Editor;
  readonly active: boolean;
  readonly enabled: boolean;
  readonly openLinkRef: { current: () => void };
}) {
  const popover = usePopoverStore({ placement: "bottom-start" });
  const inputId = useId();
  const errorId = useId();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);

  const open = useCallback(() => {
    if (!enabled) return;
    const href = editor.getAttributes("link").href as unknown;
    setDraft(typeof href === "string" ? href : "");
    setLinked(editor.isActive("link"));
    setError(null);
    popover.show();
  }, [editor, enabled, popover]);

  useEffect(() => {
    openLinkRef.current = open;
  }, [open, openLinkRef]);

  const close = () => {
    popover.hide();
    editor.commands.focus();
  };

  const apply = () => {
    const href = draft.trim();
    if (!isAllowedLinkHref(href)) {
      setError(LINK_MESSAGE);
      return;
    }
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !editor.isActive("link")) {
      chain
        .insertContent({
          type: "text",
          text: href,
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    } else {
      chain.extendMarkRange("link").setLink({ href }).run();
    }
    close();
  };

  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    close();
  };

  return (
    <>
      <ToolTip
        label={RICH_TEXT_COPY.link}
        shortcut={`${MOD}K`}
        anchor={(describedBy) => (
          <TooltipAnchor
            render={
              <PopoverDisclosure
                store={popover}
                render={
                  <ToolbarItem
                    className={styles.tool}
                    aria-label={RICH_TEXT_COPY.link}
                    aria-describedby={describedBy}
                    aria-pressed={active}
                    disabled={!enabled}
                    accessibleWhenDisabled
                    onMouseDown={(event) => event.preventDefault()}
                  />
                }
                onClick={(event) => {
                  event.preventDefault();
                  open();
                }}
              />
            }
          >
            <LinkIcon />
          </TooltipAnchor>
        )}
      />
      <Popover
        store={popover}
        gutter={6}
        portal={false}
        unmountOnHide
        className={styles.linkPopover}
        aria-label={RICH_TEXT_COPY.link}
        // Keep the editor's selection: focus goes to the address field.
        autoFocusOnShow
      >
        <label htmlFor={inputId} className={styles.linkLabel}>
          {RICH_TEXT_COPY.linkAddress}
        </label>
        <div className={clsx(styles.linkControl, error && styles.invalid)}>
          <input
            id={inputId}
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder={RICH_TEXT_COPY.linkHint}
            value={draft}
            aria-invalid={error === null ? undefined : true}
            aria-describedby={error === null ? undefined : errorId}
            className={styles.linkInput}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              // Never submits the Project form.
              if (event.key === "Enter") {
                event.preventDefault();
                apply();
              }
            }}
          />
        </div>
        {error !== null && (
          <p id={errorId} className={styles.linkError}>
            {error}
          </p>
        )}
        <div className={styles.linkActions}>
          <button type="button" className={styles.secondary} onClick={apply}>
            {RICH_TEXT_COPY.applyLink}
          </button>
          {linked && (
            <button type="button" className={styles.secondary} onClick={remove}>
              {RICH_TEXT_COPY.removeLink}
            </button>
          )}
        </div>
      </Popover>
    </>
  );
}
