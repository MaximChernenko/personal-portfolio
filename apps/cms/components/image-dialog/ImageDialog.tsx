"use client";

// The image dialog of a rich-text field (story 15.1; EXPERIENCE.md Media
// field and Dialogs; Owner decision D4: no Media page). Two views in one
// native modal dialog: pick a file (upload one, or choose an uploaded image),
// then this placement's own settings: meaningful with alt text or decorative,
// the Illustrative label, its width (the way to resize without dragging) and
// its side. The asset is shared; the settings never are.
//
// The dialog changes nothing by itself: [Add image] and [Save image] hand the
// settings to the editor, and closing it any other way keeps the text as it
// was. An upload that ends after that has still added the file to the
// uploaded images. Its start and end are announced in the dialog's own status
// region (the page's is inert behind a modal); a failure takes focus.
import {
  IMAGE_WIDTH,
  type Locale,
  type MediaAsset,
  RICH_TEXT_LIMITS,
} from "@portfolio/contracts";
import { clsx } from "clsx";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Checkbox } from "@/components/checkbox/Checkbox";
import { IMAGE_ALIGNS } from "@/components/icons/Icons";
import { focusFor } from "@/lib/focus";
import { Held } from "@/components/held/Held";
import { useModalDialog } from "@/lib/modal-dialog";
import {
  addMedia,
  loadMedia,
  mediaSize,
  mediaUrl,
  uploadMedia,
  useMediaLibrary,
  type Upload,
} from "@/lib/media";
import { GENERIC_FIELD_MESSAGE, messageFromText } from "@/lib/project-form";
import {
  checkImageAttrs,
  type ImageAlign,
  type ImageAttrs,
} from "@/lib/rich-text-extensions";
import styles from "./ImageDialog.module.scss";

const LOCALE_NAMES: Readonly<Record<Locale, string>> = { en: "EN", uk: "УКР" };

/** Draft copy; the upload's progress and failure are EXPERIENCE.md's. */
export const IMAGE_COPY = {
  addTitle: "Add an image",
  editTitle: "Edit image",
  cancel: "Cancel",
  upload: "Upload a file",
  choose: "Choose a file",
  uploadHint: "JPEG, PNG or WebP, up to 10 MB and 40 megapixels.",
  privacy:
    "Location and camera metadata are removed. The image becomes publicly accessible when you publish content that displays it. Removing published content does not guarantee immediate removal of publicly distributed copies.",
  uploading: (name: string, percent: number) =>
    `Uploading ${name} – ${percent}%`,
  processing: (name: string) => `Processing ${name}…`,
  started: (name: string) => `Uploading ${name}.`,
  uploaded: (name: string) => `${name} is uploaded.`,
  cancelUpload: "Cancel upload",
  cancelled: "Upload cancelled.",
  failed: (reason: string) =>
    `Upload failed: ${reason}. The file was not added.`,
  tryAgain: "Try again",
  chooseFile: "Choose another file",
  library: "Choose an uploaded image",
  libraryLoading: "Loading uploaded images…",
  libraryEmpty: "No uploaded images yet.",
  libraryFailed: "Could not load the uploaded images.",
  another: "Choose another image",
  missing: "This image is no longer available. Choose another.",
  purpose: "What is this image for?",
  meaningful: "Meaningful: it shows something the text does not say",
  decorative: "Decorative: screen readers skip it",
  alt: "Alt text",
  altHint:
    "Say what the image shows, for people who cannot see it. You can save without it, but not publish.",
  illustrative: "Illustrative",
  illustrativeHint:
    "Shows the label “Illustrative” under the image: a diagram or an example, not a record of real work.",
  decorativeNote:
    "A decorative image has no alt text and no Illustrative label, because it carries no information.",
  width: "Width",
  widthHint:
    "Its share of the text column. An image is never drawn larger than its own size.",
  align: "Alignment",
  aligns: { left: "Left", center: "Center", right: "Right" },
  add: "Add image",
  save: "Save image",
  remove: "Remove image",
} as const;

export interface ImageDialogProps {
  readonly open: boolean;
  /** The placement being edited, or `null` for a new one. */
  readonly attrs: ImageAttrs | null;
  /** The language of the field, and so of its alt text. */
  readonly locale: Locale;
  onApply(attrs: ImageAttrs): void;
  onRemove(): void;
  onCancel(): void;
  /** A 401: the dialog closes, and the page shows its session banner. */
  onExpired(): void;
}

/**
 * The dialog exists always; its content only while it is open, and as it was
 * for as long as the dialog may take to fade away.
 */
export function ImageDialog(props: ImageDialogProps) {
  const { open, onCancel } = props;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  // Content first (EXPERIENCE.md Dialogs): the title, not the sheet's Cancel
  // above it, which the browser would choose.
  const ref = useModalDialog(open, titleRef);

  // Each opening has a form of its own, also one right after a closing.
  const [opening, setOpening] = useState({ open, count: 0 });
  if (opening.open !== open) {
    setOpening({ open, count: opening.count + (open ? 1 : 0) });
  }
  const [gone, setGone] = useState(true);
  if (open && gone) setGone(false);
  useEffect(() => {
    if (open) return undefined;
    const timer = setTimeout(() => setGone(true), LEAVING_MS);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => {
        // The file picker's own cancel bubbles here too.
        if (event.target !== ref.current) return;
        // Escape, or a press outside. The dialog closes through `open`.
        event.preventDefault();
        onCancel();
      }}
    >
      <Held held={!open && !gone}>
        {open && (
          <ImageForm
            key={opening.count}
            {...props}
            titleId={titleId}
            titleRef={titleRef}
          />
        )}
      </Held>
    </dialog>
  );
}

/** A little more than a dialog takes to fade away (motion.scss `$away`). */
const LEAVING_MS = 200;

type UploadState =
  | { readonly kind: "idle" }
  | { readonly kind: "sending"; readonly file: File; readonly percent: number }
  | { readonly kind: "failed"; readonly file: File; readonly reason: string };

function ImageForm({
  attrs,
  locale,
  titleId,
  titleRef,
  onApply,
  onRemove,
  onCancel,
  onExpired,
}: ImageDialogProps & {
  readonly titleId: string;
  readonly titleRef: RefObject<HTMLHeadingElement | null>;
}) {
  const id = useId();
  const library = useMediaLibrary();
  const [assetId, setAssetId] = useState(attrs?.assetId ?? null);
  const [picking, setPicking] = useState(attrs === null);
  const [decorative, setDecorative] = useState(attrs?.decorative ?? false);
  const [alt, setAlt] = useState(attrs?.alt ?? "");
  const [illustrative, setIllustrative] = useState(
    attrs?.illustrative ?? false,
  );
  const [width, setWidth] = useState<number>(attrs?.width ?? IMAGE_WIDTH.max);
  const [align, setAlign] = useState<ImageAlign>(attrs?.align ?? "left");
  // A failed [Add image] or [Save image]: from then on the settings are
  // checked on every change (EXPERIENCE.md "Validation").
  const [attempted, setAttempted] = useState(false);
  const [upload, setUpload] = useState<UploadState>({ kind: "idle" });
  const [status, setStatus] = useState("");

  const chosenRef = useRef<HTMLParagraphElement>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const altRef = useRef<HTMLTextAreaElement>(null);
  const cancelUploadRef = useRef<HTMLButtonElement>(null);
  const running = useRef<Upload | null>(null);

  const asset = library.items.find((item) => item.assetId === assetId);

  const expiredRef = useRef(onExpired);
  useEffect(() => {
    expiredRef.current = onExpired;
  }, [onExpired]);
  const load = useCallback(async () => {
    if ((await loadMedia()) === "expired") expiredRef.current();
  }, []);
  // Read on every opening: another tab may have added an image.
  useEffect(() => {
    void load();
  }, [load]);

  // Closing the dialog, whatever closed it, stops an upload under way.
  useEffect(() => () => running.current?.cancel(), []);

  // Where focus goes once that element is drawn, which may take more than the
  // next render: the library's own update can come first.
  const nextFocus = useRef<RefObject<HTMLElement | null> | null>(null);
  useEffect(() => {
    const target = nextFocus.current?.current;
    if (target == null) return;
    nextFocus.current = null;
    focusFor(target);
  });

  const choose = (chosen: MediaAsset) => {
    setAssetId(chosen.assetId);
    setPicking(false);
    nextFocus.current = chosenRef;
  };

  const send = async (file: File) => {
    setUpload({ kind: "sending", file, percent: 0 });
    setStatus(IMAGE_COPY.started(file.name));
    // The button that started it is gone.
    nextFocus.current = cancelUploadRef;
    const current = uploadMedia(file, (percent) =>
      setUpload({ kind: "sending", file, percent }),
    );
    running.current = current;
    const result = await current.done;
    // Closed, or another upload started, meanwhile.
    if (running.current !== current) return;
    running.current = null;
    switch (result.kind) {
      case "uploaded":
        addMedia(result.asset);
        setUpload({ kind: "idle" });
        setStatus(IMAGE_COPY.uploaded(file.name));
        choose(result.asset);
        return;
      case "expired":
        expiredRef.current();
        return;
      case "cancelled":
        setUpload({ kind: "idle" });
        setStatus(IMAGE_COPY.cancelled);
        nextFocus.current = titleRef;
        return;
      case "failed":
        setUpload({ kind: "failed", file, reason: result.reason });
        setStatus("");
        nextFocus.current = failureRef;
    }
  };

  const settings: ImageAttrs | null =
    assetId === null
      ? null
      : {
          assetId,
          alt: decorative ? "" : alt.replace(/\s*\n\s*/gu, " ").trim(),
          decorative,
          illustrative: !decorative && illustrative,
          // The defaults are not stored.
          ...(width < IMAGE_WIDTH.max && { width }),
          ...(align !== "left" && { align }),
        };
  const problem = settings === null ? null : checkImageAttrs(settings);
  const error =
    attempted && problem !== null
      ? (messageFromText(problem) ?? GENERIC_FIELD_MESSAGE)
      : null;

  const apply = () => {
    if (settings === null) return;
    if (problem !== null) {
      setAttempted(true);
      focusFor(altRef.current);
      return;
    }
    onApply(settings);
  };

  const cancel = (top: boolean) => (
    <button
      type="button"
      className={clsx(styles.secondary, top && styles.sheetCancel)}
      onClick={onCancel}
    >
      {IMAGE_COPY.cancel}
    </button>
  );

  return (
    <>
      {cancel(true)}
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className={styles.title}>
        {attrs === null ? IMAGE_COPY.addTitle : IMAGE_COPY.editTitle}
      </h2>
      <p role="status" className={styles.visuallyHidden}>
        {status}
      </p>

      {picking ? (
        <>
          <section className={styles.part} aria-labelledby={`${id}-upload`}>
            <h3 id={`${id}-upload`} className={styles.heading}>
              {IMAGE_COPY.upload}
            </h3>
            <p id={`${id}-limits`} className={styles.hint}>
              {IMAGE_COPY.uploadHint} {IMAGE_COPY.privacy}
            </p>
            {upload.kind === "idle" && (
              <div className={styles.actions}>
                <button
                  type="button"
                  aria-describedby={`${id}-limits`}
                  className={styles.secondary}
                  onClick={() => fileRef.current?.click()}
                >
                  {IMAGE_COPY.choose}
                </button>
              </div>
            )}
            {/* Opened by the buttons, which name and describe it. */}
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                // The same file can be chosen again.
                event.target.value = "";
                if (file !== undefined) void send(file);
              }}
            />
            {upload.kind === "sending" && (
              <div className={styles.progress}>
                <label htmlFor={`${id}-progress`} className={styles.fileName}>
                  {upload.percent < 100
                    ? IMAGE_COPY.uploading(upload.file.name, upload.percent)
                    : IMAGE_COPY.processing(upload.file.name)}
                </label>
                <progress
                  id={`${id}-progress`}
                  className={styles.bar}
                  max={100}
                  // Without a value it reads as working, not as done.
                  value={upload.percent < 100 ? upload.percent : undefined}
                />
                <button
                  ref={cancelUploadRef}
                  type="button"
                  className={styles.secondary}
                  onClick={() => running.current?.cancel()}
                >
                  {IMAGE_COPY.cancelUpload}
                </button>
              </div>
            )}
            {upload.kind === "failed" && (
              <>
                <p ref={failureRef} tabIndex={-1} className={styles.failure}>
                  {IMAGE_COPY.failed(upload.reason)}
                </p>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => void send(upload.file)}
                  >
                    {IMAGE_COPY.tryAgain}
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => fileRef.current?.click()}
                  >
                    {IMAGE_COPY.chooseFile}
                  </button>
                </div>
              </>
            )}
          </section>
          <Library
            headingId={`${id}-library`}
            unavailable={upload.kind === "sending"}
            onChoose={choose}
            onRetry={() => void load()}
          />
          <div className={styles.actions}>{cancel(false)}</div>
        </>
      ) : (
        <>
          <div className={styles.chosen}>
            {asset !== undefined && (
              // eslint-disable-next-line @next/next/no-img-element -- a private, already sized variant
              <img
                className={styles.preview}
                src={mediaUrl(asset, 640)}
                width={asset.width}
                height={asset.height}
                alt=""
              />
            )}
            <p ref={chosenRef} tabIndex={-1} className={styles.fileName}>
              {asset !== undefined
                ? `${asset.fileName}, ${mediaSize(asset)}`
                : library.status === "ready"
                  ? IMAGE_COPY.missing
                  : library.status === "failed"
                    ? IMAGE_COPY.libraryFailed
                    : IMAGE_COPY.libraryLoading}
            </p>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => {
                setPicking(true);
                nextFocus.current = titleRef;
              }}
            >
              {IMAGE_COPY.another}
            </button>
          </div>
          <fieldset className={styles.choices}>
            <legend className={styles.label}>{IMAGE_COPY.purpose}</legend>
            {([false, true] as const).map((value) => (
              <label key={String(value)} className={styles.radioRow}>
                <input
                  type="radio"
                  className={styles.radioInput}
                  name={`${id}-purpose`}
                  checked={decorative === value}
                  onChange={() => setDecorative(value)}
                />
                <span className={styles.radioBox} aria-hidden="true" />
                <span className={styles.radioLabel}>
                  {value ? IMAGE_COPY.decorative : IMAGE_COPY.meaningful}
                </span>
              </label>
            ))}
          </fieldset>
          {decorative ? (
            <p className={styles.hint}>{IMAGE_COPY.decorativeNote}</p>
          ) : (
            <>
              <div className={styles.field}>
                <label htmlFor={`${id}-alt`} className={styles.label}>
                  {IMAGE_COPY.alt}{" "}
                  <span lang={locale === "uk" ? "uk" : undefined}>
                    {LOCALE_NAMES[locale]}
                  </span>
                </label>
                <p id={`${id}-alt-hint`} className={styles.hint}>
                  {IMAGE_COPY.altHint}
                </p>
                <div
                  className={clsx(
                    styles.control,
                    error !== null && styles.invalid,
                  )}
                >
                  <textarea
                    ref={altRef}
                    id={`${id}-alt`}
                    rows={3}
                    lang={locale === "uk" ? "uk" : undefined}
                    maxLength={RICH_TEXT_LIMITS.maxAltLength}
                    value={alt}
                    aria-invalid={error === null ? undefined : true}
                    aria-describedby={clsx(
                      `${id}-alt-hint`,
                      error !== null && `${id}-alt-error`,
                    )}
                    className={styles.input}
                    onChange={(event) => setAlt(event.target.value)}
                  />
                </div>
                {error !== null && (
                  <p id={`${id}-alt-error`} className={styles.error}>
                    {error}
                  </p>
                )}
              </div>
              <div className={styles.field}>
                <Checkbox
                  id={`${id}-illustrative`}
                  checked={illustrative}
                  describedBy={`${id}-illustrative-hint`}
                  onChange={setIllustrative}
                >
                  {IMAGE_COPY.illustrative}
                </Checkbox>
                <p id={`${id}-illustrative-hint`} className={styles.hint}>
                  {IMAGE_COPY.illustrativeHint}
                </p>
              </div>
            </>
          )}
          <div className={styles.field}>
            <div className={styles.valued}>
              <label htmlFor={`${id}-width`} className={styles.label}>
                {IMAGE_COPY.width}
              </label>
              {/* The slider says it itself. */}
              <span aria-hidden="true">{width}%</span>
            </div>
            <input
              type="range"
              id={`${id}-width`}
              className={styles.range}
              min={IMAGE_WIDTH.min}
              max={IMAGE_WIDTH.max}
              step={IMAGE_WIDTH.step}
              value={width}
              aria-valuetext={`${width}%`}
              aria-describedby={`${id}-width-hint`}
              onChange={(event) => setWidth(Number(event.target.value))}
            />
            <p id={`${id}-width-hint`} className={styles.hint}>
              {IMAGE_COPY.widthHint}
            </p>
          </div>
          <div
            role="group"
            aria-labelledby={`${id}-align`}
            className={styles.field}
          >
            <span id={`${id}-align`} className={styles.label}>
              {IMAGE_COPY.align}
            </span>
            <div className={styles.aligns}>
              {IMAGE_ALIGNS.map(([value, AlignIcon]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={align === value}
                  className={styles.align}
                  onClick={() => setAlign(value)}
                >
                  <AlignIcon />
                  {IMAGE_COPY.aligns[value]}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.actions}>
            {cancel(false)}
            <button type="button" className={styles.primary} onClick={apply}>
              {attrs === null ? IMAGE_COPY.add : IMAGE_COPY.save}
            </button>
            {attrs !== null && (
              <button
                type="button"
                className={clsx(styles.secondary, styles.remove)}
                onClick={onRemove}
              >
                {IMAGE_COPY.remove}
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}

/** The uploaded images, newest first: one press chooses one. */
function Library({
  headingId,
  unavailable,
  onChoose,
  onRetry,
}: {
  readonly headingId: string;
  /** An upload is running. */
  readonly unavailable: boolean;
  onChoose(asset: MediaAsset): void;
  onRetry(): void;
}) {
  const { status, items } = useMediaLibrary();
  return (
    <section className={styles.part} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.heading}>
        {IMAGE_COPY.library}
      </h3>
      {status === "failed" && (
        <div role="alert" className={styles.actions}>
          <p className={styles.error}>{IMAGE_COPY.libraryFailed}</p>
          <button type="button" className={styles.secondary} onClick={onRetry}>
            {IMAGE_COPY.tryAgain}
          </button>
        </div>
      )}
      {items.length > 0 ? (
        <ul className={styles.grid}>
          {items.map((asset) => (
            <li key={asset.assetId}>
              <button
                type="button"
                className={styles.tile}
                disabled={unavailable}
                onClick={() => onChoose(asset)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a private, already sized variant */}
                <img
                  className={styles.thumbnail}
                  src={mediaUrl(asset, 320)}
                  width={asset.width}
                  height={asset.height}
                  loading="lazy"
                  alt=""
                />
                <span className={styles.fileName}>{asset.fileName}</span>
                <span className={styles.hint}>{mediaSize(asset)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        status !== "failed" && (
          <p className={styles.hint}>
            {status === "ready"
              ? IMAGE_COPY.libraryEmpty
              : IMAGE_COPY.libraryLoading}
          </p>
        )
      )}
    </section>
  );
}
