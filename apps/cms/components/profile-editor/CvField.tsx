"use client";

// The Profile's CV (story 20.3; EXPERIENCE.md "CV field"): one PDF for both
// languages. An upload stores the file and puts its hash in the form, as an
// unsaved change like any other: Save, Discard, a conflict and the leave
// protection treat it as a field. It is public only after a Publish. An
// upload that ends after the editor was left has stored a file nothing names,
// which the API deletes later (application/cv-references.ts).
//
// The CMS does not check what the PDF says, so the field says what to check,
// always.
//
// One card, as large as an A4 page, holds the document in every state (Owner's
// reviews): the area that asks for a file, or the file's first page
// (./CvPage.tsx) with its actions over the top right corner and its name and
// size below. A replacement's progress or failure stands over the page's foot;
// the file it would replace stays until the new one is stored and drawn.
//
// Nothing blinks between two files (Owner, 2026-12-30): what was there, the
// area included, stays until the new page is drawn, and a small file's upload
// shows no progress unless it turns out to be slow.
import { ownerCvPath, type CvDocument } from "@portfolio/contracts";
import { pdfSize } from "@portfolio/public-ui/site";
import { useEffect, useRef, useState, type RefObject } from "react";
import { IconAction } from "@/components/icon-action/IconAction";
import { DownloadIcon, ReplaceIcon, TrashIcon } from "@/components/icons/Icons";
import { EditorField, inputId } from "@/components/project-editor/EditorField";
import editor from "@/components/project-editor/ProjectEditor.module.scss";
import {
  UploadArea,
  UploadFailure,
  UploadProgress,
} from "@/components/upload/Upload";
import { CV_COPY, uploadCv, useCv } from "@/lib/cv";
import { focusFor } from "@/lib/focus";
import { CV, textOf, type ProfileForm } from "@/lib/profile-form";
import { reportSessionExpired } from "@/lib/session-expired";
import type { Upload } from "@/lib/upload";
import { CvPage, useHasPdfViewer } from "./CvPage";
import styles from "./CvField.module.scss";

const ID_PREFIX = "profile";

/** From this size on an upload shows its progress at once. */
const SHOWS_PROGRESS_BYTES = 1024 * 1024;
/** A smaller file's, only when it takes this long. */
const SLOW_MS = 2_000;

type UploadState =
  | { readonly kind: "idle" }
  | {
      readonly kind: "sending";
      readonly file: File;
      readonly percent: number;
      readonly visible: boolean;
      /** Stored by the API and in the form; its page is not drawn yet. */
      readonly stored: boolean;
    }
  | { readonly kind: "failed"; readonly file: File; readonly reason: string };

export interface CvFieldProps {
  readonly form: ProfileForm;
  readonly error: string | undefined;
  /** The new file's hash, or `""` for none. */
  onChange(hash: string): void;
}

export function CvField({ form, error, onChange }: CvFieldProps) {
  const hash = textOf(form, CV);
  const load = useCv(hash === "" ? null : hash);
  const [upload, setUpload] = useState<UploadState>({ kind: "idle" });

  // The file on show follows the form's once its page is drawn, or at once
  // when there is no page to wait for.
  const hasViewer = useHasPdfViewer();
  const [shown, setShown] = useState(hash);
  const [drawn, setDrawn] = useState<string | null>(null);
  const toDraw =
    hash !== "" &&
    hasViewer &&
    (load?.kind === "ready" || load?.kind === "loading");
  if (shown !== hash && (!toDraw || drawn === hash)) setShown(hash);
  if (upload.kind === "sending" && upload.stored && shown === hash) {
    setUpload({ kind: "idle" });
  }
  const view = useCv(shown === "" ? null : shown);
  const sending = upload.kind === "sending" && upload.visible;
  const overlaid = sending || upload.kind === "failed";
  // The area stays over a first file until that is drawn.
  const asks = shown === "" && !overlaid;
  const [status, setStatus] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);
  const running = useRef<Upload<CvDocument> | null>(null);
  const changeRef = useRef(onChange);
  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);

  // Leaving the editor stops an upload under way.
  const slowTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(slowTimer.current);
      running.current?.cancel();
    },
    [],
  );

  // The button that was pressed may be gone: focus goes to what replaced it,
  // once that is drawn.
  const nextFocus = useRef<RefObject<HTMLElement | null> | null>(null);
  useEffect(() => {
    const target = nextFocus.current?.current;
    if (target == null) return;
    nextFocus.current = null;
    focusFor(target);
  });

  // A new file has arrived: the focus goes to [Replace], unless the Owner has
  // gone on to another field meanwhile.
  const arrived = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const focusIsHere = () => {
    const active = document.activeElement;
    return (
      active === null ||
      active === document.body ||
      cardRef.current?.contains(active) === true
    );
  };
  useEffect(() => {
    if (!arrived.current || upload.kind !== "idle") return;
    arrived.current = false;
    if (focusIsHere()) focusFor(chooseRef.current);
  });

  /** Ends the upload under way, if any: its answer is not waited for. */
  const stop = () => {
    clearTimeout(slowTimer.current);
    const current = running.current;
    running.current = null;
    current?.cancel();
  };

  const send = async (file: File) => {
    stop();
    const update = (change: { percent?: number; visible?: boolean }) =>
      setUpload((now) =>
        now.kind === "sending" ? { ...now, ...change } : now,
      );
    const visible = file.size >= SHOWS_PROGRESS_BYTES;
    setUpload({ kind: "sending", file, percent: 0, visible, stored: false });
    setStatus(CV_COPY.started(file.name));
    if (visible) nextFocus.current = cancelRef;
    else {
      slowTimer.current = setTimeout(() => {
        if (focusIsHere()) nextFocus.current = cancelRef;
        update({ visible: true });
      }, SLOW_MS);
    }
    const current = uploadCv(file, (percent) => update({ percent }));
    running.current = current;
    const result = await current.done;
    if (running.current !== current) return;
    running.current = null;
    clearTimeout(slowTimer.current);
    switch (result.kind) {
      case "failed":
        setUpload({ kind: "failed", file, reason: result.reason });
        setStatus("");
        nextFocus.current = failureRef;
        return;
      case "expired":
        setUpload({ kind: "idle" });
        setStatus("");
        reportSessionExpired();
        return;
      case "cancelled":
        cancelled();
        return;
      case "uploaded":
        arrived.current = true;
        setUpload((now) =>
          now.kind === "sending" ? { ...now, percent: 100, stored: true } : now,
        );
        setStatus(CV_COPY.uploaded(file.name));
        changeRef.current(result.asset.sha256);
    }
  };

  const cancelled = () => {
    setUpload({ kind: "idle" });
    setStatus(CV_COPY.cancelled);
    nextFocus.current = chooseRef;
  };
  const cancel = () => {
    if (running.current !== null) {
      running.current.cancel();
      return;
    }
    // Stored a moment ago and not on show yet: the form goes back too.
    arrived.current = false;
    cancelled();
    onChange(shown);
  };

  const nameOf = (action: string) => `${action} ${CV_COPY.of}`;
  return (
    <EditorField
      field={CV}
      idPrefix={ID_PREFIX}
      label={CV_COPY.label}
      meta={{ requirement: "Optional", tier: "Not translated" }}
      hint={CV_COPY.hint}
      error={error}
    >
      {(wiring) => {
        const notes = `${inputId(CV, ID_PREFIX)}-notes`;
        const describedBy = [wiring.describedBy, notes]
          .filter(Boolean)
          .join(" ");
        const pick = () => fileRef.current?.click();
        return (
          <>
            <div id={notes} className={styles.notes}>
              <p>{CV_COPY.check}</p>
              <p>{CV_COPY.caches}</p>
            </div>
            <p role="status" className={editor.visuallyHidden}>
              {status}
            </p>
            {/* Opened by the buttons, which name and describe it. */}
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                // The same file can be chosen again.
                event.target.value = "";
                if (file !== undefined) void send(file);
              }}
            />
            <div ref={cardRef} className={styles.document}>
              <div className={styles.frame}>
                {(!asks || hash !== "") && (
                  <div className={styles.card} inert={asks}>
                    <div className={styles.stage}>
                      <CvPage
                        // Its page needs no name, so it is not waited for.
                        shown={
                          view?.kind === "ready" || view?.kind === "loading"
                            ? shown
                            : null
                        }
                        next={toDraw && hash !== shown ? hash : null}
                        drawn={drawn}
                        onDrawn={setDrawn}
                      />
                      {!sending && shown !== "" && (
                        <div className={styles.corner}>
                          {/* The hash alone is the address, so also without
                              the name. */}
                          {(view?.kind === "ready" ||
                            view?.kind === "failed") && (
                            <IconAction
                              tip={CV_COPY.download}
                              icon={<DownloadIcon />}
                              render={
                                <a
                                  href={ownerCvPath(shown)}
                                  aria-label={nameOf(CV_COPY.download)}
                                  // Empty: the response names the file.
                                  download={
                                    view.kind === "ready"
                                      ? view.document.fileName
                                      : ""
                                  }
                                />
                              }
                            />
                          )}
                          {upload.kind !== "failed" && (
                            <IconAction
                              tip={CV_COPY.replace}
                              icon={<ReplaceIcon />}
                              render={
                                <button
                                  ref={chooseRef}
                                  type="button"
                                  id={wiring.id}
                                  aria-label={nameOf(CV_COPY.replace)}
                                  aria-describedby={describedBy}
                                  onClick={pick}
                                />
                              }
                            />
                          )}
                          <IconAction
                            tip={CV_COPY.remove}
                            icon={<TrashIcon />}
                            destructive
                            render={
                              <button
                                type="button"
                                aria-label={nameOf(CV_COPY.remove)}
                                onClick={() => {
                                  stop();
                                  setUpload({ kind: "idle" });
                                  setStatus(CV_COPY.removed);
                                  nextFocus.current = chooseRef;
                                  onChange("");
                                }}
                              />
                            }
                          />
                        </div>
                      )}
                      {sending && (
                        <div className={styles.work}>
                          <UploadProgress
                            name={upload.file.name}
                            percent={upload.percent}
                          />
                          <div className={styles.actions}>
                            <button
                              ref={cancelRef}
                              type="button"
                              className={editor.secondary}
                              onClick={cancel}
                            >
                              {CV_COPY.cancelUpload}
                            </button>
                          </div>
                        </div>
                      )}
                      {upload.kind === "failed" && (
                        <div className={styles.work}>
                          <UploadFailure failureRef={failureRef}>
                            {CV_COPY.uploadFailed(upload.reason)}
                          </UploadFailure>
                          <div className={styles.actions}>
                            <button
                              type="button"
                              className={editor.secondary}
                              onClick={() => void send(upload.file)}
                            >
                              {CV_COPY.tryAgain}
                            </button>
                            <button
                              ref={chooseRef}
                              type="button"
                              id={wiring.id}
                              aria-describedby={describedBy}
                              className={editor.secondary}
                              onClick={pick}
                            >
                              {CV_COPY.chooseFile}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    {/* What is chosen stays in view whatever an upload does. */}
                    <div className={styles.meta}>
                      <p className={styles.name}>
                        {view === null
                          ? CV_COPY.none
                          : view.kind === "ready"
                            ? view.document.fileName
                            : CV_COPY[view.kind]}
                      </p>
                      {view?.kind === "ready" && (
                        <p className={styles.size}>
                          {pdfSize(view.document.bytes, "en")}
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {asks && (
                  <div className={styles.area}>
                    <UploadArea
                      id={wiring.id}
                      label={CV_COPY.choose}
                      detail={CV_COPY.none}
                      describedBy={describedBy}
                      buttonRef={chooseRef}
                      onPress={pick}
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        );
      }}
    </EditorField>
  );
}
