// SP-F4a disposable page: a Tiptap editor with only Document, Paragraph and
// Text, pinned exactly. Exposes window.spike for the Playwright spec and shows
// live JSON for the targeted manual paste check.
import { Editor } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { candidateDoc } from "./candidate";

const extensions = [Document, Paragraph, Text];
declare global {
  interface Window {
    __spikeXss: number;
    spike: typeof spike;
  }
}
window.__spikeXss = 0;

const jsonOut = document.querySelector<HTMLPreElement>("#json")!;
const validityOut = document.querySelector<HTMLElement>("#validity")!;

function show(editor: Editor) {
  const json = editor.getJSON();
  jsonOut.textContent = JSON.stringify(json, null, 2);
  const r = candidateDoc.safeParse(json);
  validityOut.textContent = r.success
    ? "valid"
    : `INVALID: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`;
}

// The persistent editor used for pastes and the manual check.
const main = new Editor({
  element: document.querySelector<HTMLElement>("#editor")!,
  extensions,
  enableContentCheck: true,
  onUpdate: ({ editor }) => show(editor),
  onCreate: ({ editor }) => show(editor),
});

function errorText(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const cause = e.cause instanceof Error ? ` (cause: ${e.cause.message})` : "";
  return `${e.message}${cause}`;
}

// Loads stored JSON into a fresh editor exactly as an editor screen would
// (constructor `content`, enableContentCheck on) and reads it back.
function load(json: unknown) {
  const host = document.querySelector<HTMLElement>("#rt")!;
  const el = host.appendChild(document.createElement("div"));
  let contentError: string | null = null;
  let thrown: string | null = null;
  let output: unknown = null;
  let domParagraphs: string[] = [];
  const t0 = performance.now();
  let ms = 0;
  try {
    const editor = new Editor({
      element: el,
      extensions,
      enableContentCheck: true,
      content: json as object,
      onContentError: ({ error }) => {
        contentError = errorText(error);
      },
    });
    output = editor.getJSON();
    ms = performance.now() - t0;
    domParagraphs = Array.from(editor.view.dom.children).map(
      (c) => `${c.nodeName}:${c.textContent ?? ""}`,
    );
    editor.destroy();
  } catch (e) {
    thrown = errorText(e);
    ms = performance.now() - t0;
  }
  el.remove();
  return { output, contentError, thrown, ms, domParagraphs };
}

function resetMain() {
  main.commands.setContent({ type: "doc", content: [{ type: "paragraph" }] });
  main.commands.focus("start");
  window.__spikeXss = 0;
}

async function settle() {
  // Give any (unexpected) image error or script a chance to run.
  await new Promise((r) => setTimeout(r, 150));
}

function afterPaste(handled: boolean) {
  const dom = main.view.dom;
  return {
    handled,
    output: main.getJSON(),
    xss: window.__spikeXss,
    domElements: Array.from(dom.querySelectorAll("*")).map((n) => n.nodeName.toLowerCase()),
    domAttributes: Array.from(dom.querySelectorAll("*")).flatMap((n) =>
      Array.from(n.attributes).map((a) => `${n.nodeName.toLowerCase()}[${a.name}]`),
    ),
  };
}

const spike = {
  versions: () => ({ userAgent: navigator.userAgent }),
  load,
  // Edit-path probe: load a body into the main editor and put the cursor at
  // the end of the first paragraph or of the doc; the spec then types with the
  // real keyboard and reads mainJSON.
  async setMain(json: unknown, at: "first" | "end") {
    main.commands.setContent(json as object);
    main.commands.focus(at === "end" ? "end" : main.state.doc.firstChild!.nodeSize - 1);
    // Tiptap focuses in a requestAnimationFrame; wait so no keystroke is lost.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { doc: main.getJSON(), focused: main.view.hasFocus(), cursor: main.state.selection.from };
  },
  mainJSON: () => main.getJSON(),
  async pasteHTML(html: string) {
    resetMain();
    const handled = main.view.pasteHTML(html);
    await settle();
    return afterPaste(handled);
  },
  async pasteText(text: string) {
    resetMain();
    const handled = main.view.pasteText(text);
    await settle();
    return afterPaste(handled);
  },
  // One synthetic ClipboardEvent through the view's real paste handler.
  async pasteEvent(html: string, text: string) {
    resetMain();
    const data = new DataTransfer();
    data.setData("text/html", html);
    data.setData("text/plain", text);
    const event = new ClipboardEvent("paste", {
      clipboardData: data,
      bubbles: true,
      cancelable: true,
    });
    main.view.dom.dispatchEvent(event);
    await settle();
    return { ...afterPaste(event.defaultPrevented), defaultPrevented: event.defaultPrevented };
  },
};
window.spike = spike;
