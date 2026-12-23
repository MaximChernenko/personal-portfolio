"use client";

// An image inside the editor (story 15.1): the private variant, drawn as the
// page draws it, with the placement's own width and side (public-ui's
// `_image-placement.scss`) and its Illustrative label. Nothing about the
// asset is shown here; the image dialog has it. Only what blocks Publish is
// said: missing alt text.
//
// The wrapper takes the whole column, as a block of text does; the frame
// inside it takes the image's own box, and the selection outline and the
// resize handles belong to the frame. A press on the image opens the dialog
// (RichTextEditor), a press beside it does not. Not editable text, and
// the Tab key of the text does not stop in it.
//
// Resizing: a handle on each side the image can grow to, one for left and
// right, both for a centred image. While it is dragged only this view
// changes; the end of the drag is one change of the text, so one undo step.
// The dialog's Width does the same without dragging, so the handles are
// hidden from assistive technology.
//
// Aligning: three buttons in the image's top right corner, shown with the
// handles where the image has room for them. One press, one change of the
// text. By keyboard, Tab goes from the selected image to them
// (RichTextEditor), the arrow keys move between them, Escape goes back to the
// text and another Tab leaves the field.
//
// By touch the image is only an image: no frame, handles or buttons
// (`data-input` in lib/focus.ts, in the styles), and a tap opens the dialog,
// which has every setting (RichTextEditor).
import { EvidenceLabel } from "@portfolio/public-ui";
import { dictionary } from "@portfolio/public-ui/site";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { clsx } from "clsx";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { IMAGE_ALIGNS } from "@/components/icons/Icons";
import { ensureMedia, mediaUrl, useMediaLibrary } from "@/lib/media";
import {
  type ImageAttrs,
  imageAttrs,
  type ImageOptions,
  setImage,
  widthFromPixels,
} from "@/lib/rich-text-extensions";
import styles from "./RichTextEditor.module.scss";

/** Draft copy: the image's name for a screen reader, and its problems. */
export const IMAGE_VIEW_COPY = {
  decorative: "Decorative image",
  noAlt: "Alt text missing",
  alt: (alt: string) => `Image: ${alt}`,
  align: "Image alignment",
  aligns: { left: "Align left", center: "Center", right: "Align right" },
  unavailable: "This image is not available.",
  failed: "The image could not be loaded. It is kept in the text.",
} as const;

/** The alignment buttons of an image, a toolbar of its own. */
export const IMAGE_TOOLBAR_SELECTOR = '[role="toolbar"]';

/** Marks what a press opens the dialog from. */
export const IMAGE_EDIT_SELECTOR = "[data-image-edit]";

/**
 * The narrowest image with room for its alignment buttons, in pixels; the
 * same limit for the column's share is in the styles.
 */
const ALIGN_MIN_WIDTH = 176;

type Side = "left" | "right";

const HANDLES: Readonly<
  Record<NonNullable<ImageAttrs["align"]> | "left", readonly Side[]>
> = { left: ["right"], center: ["left", "right"], right: ["left"] };

interface Drag {
  readonly side: Side;
  readonly startX: number;
  /** The image's width when the drag began, in pixels. */
  readonly startWidth: number;
  readonly column: number;
  /** The width it would be stored with now. */
  readonly width: number | undefined;
}

export function ImageView({
  node,
  selected,
  editor,
  getPos,
  extension,
}: NodeViewProps) {
  const attrs = imageAttrs(node);
  const { assetId, alt, decorative, illustrative, align } = attrs;
  const { status, items } = useMediaLibrary();
  useEffect(ensureMedia, []);
  const asset = items.find((item) => item.assetId === assetId);
  const missingAlt = !decorative && alt === "";
  const columnRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const start = (side: Side) => (event: PointerEvent<HTMLElement>) => {
    const [column, frame] = [columnRef.current, frameRef.current];
    if (event.button !== 0 || column === null || frame === null) return;
    // A finger scrolls, or taps the image; the dialog has the width.
    if (event.pointerType === "touch") return;
    // Neither a selection drag nor a press on the image follows.
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      side,
      startX: event.clientX,
      startWidth: frame.getBoundingClientRect().width,
      column: column.getBoundingClientRect().width,
      width: attrs.width,
    });
  };
  /** The width for a pointer at `clientX`; back at the start, the old one. */
  const widthAt = (from: Drag, clientX: number): number | undefined => {
    const outward = (clientX - from.startX) * (from.side === "left" ? -1 : 1);
    if (outward === 0 || asset === undefined) return attrs.width;
    // A centred image grows on both sides, so the handle stays under the
    // pointer when its width changes by twice the distance.
    const pixels = from.startWidth + outward * (align === "center" ? 2 : 1);
    return widthFromPixels(pixels, from.column, asset.width);
  };
  /** One change of the text: this image with other settings, selected. */
  const change = (
    next: Partial<ImageAttrs>,
    event: PointerEvent | MouseEvent,
  ) => {
    const pos = getPos();
    if (pos === undefined) return;
    editor.view.dispatch(
      setImage(editor.state, pos, imageAttrs({ attrs: { ...attrs, ...next } })),
    );
    // A button pressed by key (no click count) keeps the focus, for the next
    // press.
    if (event.type !== "click" || event.detail !== 0) editor.view.focus();
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    if (drag === null) return;
    setDrag({ ...drag, width: widthAt(drag, event.clientX) });
  };
  const end = (event: PointerEvent<HTMLElement>) => {
    if (drag === null) return;
    setDrag(null);
    // From the release itself: the last move may not have been drawn yet.
    const width = widthAt(drag, event.clientX);
    if (width !== attrs.width) change({ width }, event);
  };

  const toolbarKeys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      editor.view.focus();
      return;
    }
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const at = buttons.findIndex((button) => button === event.target);
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  };

  const evidence = dictionary(
    (extension.options as ImageOptions).locale,
  ).evidenceLabel;
  return (
    <NodeViewWrapper
      as="figure"
      contentEditable={false}
      aria-label={
        decorative
          ? IMAGE_VIEW_COPY.decorative
          : missingAlt
            ? IMAGE_VIEW_COPY.noAlt
            : IMAGE_VIEW_COPY.alt(alt)
      }
      className={styles.image}
      data-align={align}
    >
      <div ref={columnRef}>
        {asset !== undefined ? (
          <div
            className={styles.placement}
            data-width={drag === null ? attrs.width : drag.width}
            data-align={align}
          >
            <div
              ref={frameRef}
              className={clsx(
                styles.frame,
                selected && styles.selected,
                drag !== null && styles.resizing,
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a private, already sized variant */}
              <img
                src={mediaUrl(asset, 1280)}
                width={asset.width}
                height={asset.height}
                // The figure is named.
                alt=""
                draggable={false}
                data-image-edit=""
              />
              {editor.isEditable && asset.width >= ALIGN_MIN_WIDTH && (
                <div
                  role="toolbar"
                  aria-label={IMAGE_VIEW_COPY.align}
                  className={styles.aligns}
                  onKeyDown={toolbarKeys}
                >
                  {IMAGE_ALIGNS.map(([side, AlignIcon]) => (
                    <button
                      key={side}
                      type="button"
                      // Reached from the selected image only, so Tab in the
                      // text still leaves the field.
                      tabIndex={-1}
                      aria-label={IMAGE_VIEW_COPY.aligns[side]}
                      title={IMAGE_VIEW_COPY.aligns[side]}
                      aria-pressed={side === (align ?? "left")}
                      className={styles.align}
                      // The focus stays in the text.
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={(event) => {
                        if (side === (align ?? "left")) return;
                        change(
                          { align: side === "left" ? undefined : side },
                          event,
                        );
                      }}
                    >
                      <AlignIcon />
                    </button>
                  ))}
                </div>
              )}
              {editor.isEditable &&
                HANDLES[align ?? "left"].map((side) => (
                  <span
                    key={side}
                    className={styles.handle}
                    data-side={side}
                    aria-hidden="true"
                    onPointerDown={start(side)}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={() => setDrag(null)}
                  />
                ))}
            </div>
          </div>
        ) : (
          (status === "ready" || status === "failed") && (
            <p
              className={clsx(styles.imageProblem, selected && styles.selected)}
              data-image-edit=""
            >
              {status === "ready"
                ? IMAGE_VIEW_COPY.unavailable
                : IMAGE_VIEW_COPY.failed}
            </p>
          )
        )}
      </div>
      {(illustrative || missingAlt) && (
        <figcaption>
          {illustrative && (
            <EvidenceLabel
              kind="illustrative"
              text={evidence.illustrative}
              prefix={evidence.prefix}
            />
          )}
          {missingAlt && (
            <span className={styles.imageWarning} data-image-edit="">
              {IMAGE_VIEW_COPY.noAlt}
            </span>
          )}
        </figcaption>
      )}
    </NodeViewWrapper>
  );
}
