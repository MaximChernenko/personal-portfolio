// An upload's progress, step by step (story 20.3). A held request reports none,
// and a real one is too fast to look at, so the test reports it itself on the
// request the page sent, as the browser does.
import type { Page } from "@playwright/test";

type Holder = { __upload?: XMLHttpRequestUpload };

/** Before the page loads: remembers the last upload the page sends. */
export const holdUploads = (page: Page) =>
  page.addInitScript(() => {
    const { send } = XMLHttpRequest.prototype;
    XMLHttpRequest.prototype.send = function (body) {
      (window as unknown as Holder).__upload = this.upload;
      return send.call(this, body);
    };
  });

/** Reports this share of the file, 0 to 1, as sent. */
export const sendProgress = (page: Page, share: number) =>
  page.evaluate((sent) => {
    (window as unknown as Holder).__upload!.dispatchEvent(
      new ProgressEvent("progress", {
        lengthComputable: true,
        loaded: sent * 1000,
        total: 1000,
      }),
    );
  }, share);
