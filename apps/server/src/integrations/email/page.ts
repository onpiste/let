import sanitizeHtml, { type Attributes } from "sanitize-html";

import type { EmailPage } from "@cot/shared";

const TAGS = [
  ...sanitizeHtml.defaults.allowedTags,
  "img",
  "style",
  "center",
  "font",
  "strike",
  "del",
  "ins"
];

const STYLING =
  "style class id dir lang title role align valign width height bgcolor color face size border cellpadding cellspacing colspan rowspan".split(
    " "
  );

/** A CSS `url()` that would be fetched from the network. */
const REMOTE_CSS = /url\(\s*["']?\s*(https?:)?\/\//i;

/** 0 or 1 pixel images only report that the email was opened. */
function isTrackingPixel({ width, height }: Attributes) {
  return [width, height].some((side) => /^[01](px)?$/.test(side?.trim() ?? ""));
}

/** Comes last, so it wins over the email's own rules of the same weight. */
const FRAME_STYLE = `<style>
html, body { height: auto !important; min-height: 0 !important; margin: 0 !important; }
html { overflow-x: auto; overflow-y: hidden; background: #fff; color-scheme: light; }
body { display: flow-root !important; font-family: system-ui, sans-serif; overflow-wrap: break-word; }
img { max-width: 100%; }
</style>`;

/**
 * An email's HTML as a page a client can show in a frame. The sender is not
 * trusted, so there are three layers: an allow-list of tags, attributes and
 * URL schemes; a content policy that blocks scripts, forms and frames, and
 * remote images until the owner asks for them, since loading one tells the
 * sender the email was opened; and the client's frame, which runs no
 * scripts (email-frame.tsx, EmailWebView.swift).
 */
export function emailPage(source: string, remoteImages: boolean): EmailPage {
  let remote = false;
  const clean = sanitizeHtml(source, {
    allowedTags: TAGS,
    // Styles can't reach out of the frame, and the policy limits what they
    // load; without them most emails lose their layout.
    allowVulnerableTags: true,
    parseStyleAttributes: false,
    nonTextTags: ["script", "textarea", "option", "noscript", "title"],
    allowedAttributes: {
      "*": STYLING,
      a: ["href", "target", "rel"],
      img: ["src", "alt"]
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["https", "data"] },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer" }
      }),
      // The page is served over https, where plain http images don't load.
      img: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          src: (attribs.src ?? "").trim().replace(/^(http:)?\/\//i, "https://")
        }
      })
    },
    exclusiveFilter: ({ tag, attribs }) => {
      if (tag !== "img") return false;
      if (isTrackingPixel(attribs)) return true;
      if (attribs.src?.startsWith("https:")) remote = true;
      return false;
    }
  });
  const policy = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `img-src data:${remoteImages ? " https:" : ""}`,
    "form-action 'none'",
    "base-uri 'none'"
  ].join("; ");
  return {
    html: `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>${clean}${FRAME_STYLE}</body></html>`,
    imagesBlocked: !remoteImages && (remote || REMOTE_CSS.test(clean))
  };
}
