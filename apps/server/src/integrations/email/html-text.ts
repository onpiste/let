import {
  convert,
  type FormatCallback,
  type SelectorDefinition
} from "html-to-text";

/** Preview text and phone/desktop variants that senders hide with CSS. */
const HIDDEN = [
  "[hidden]",
  '[style*="display:none"]',
  '[style*="display: none"]'
];

/** Invisible characters that pad the preview line in mail clients. */
const PADDING = /\u00ad|\u034f|\u200b|\u200c|\u2060|\ufeff/g;

/**
 * Marks a link `text [1]` and collects its address in `links`, to be listed
 * after the body: marketing links run to hundreds of characters and would
 * bury the text inline.
 */
function numberedLink(links: string[]): FormatCallback {
  return (elem, walk, builder) => {
    walk(elem.children, builder);
    const attribs = elem.attribs as Record<string, string> | undefined;
    const href = attribs?.href?.trim() ?? "";
    if (!/^(https?|mailto):/i.test(href)) return;
    if (!links.includes(href)) links.push(href);
    builder.addInline(` [${links.indexOf(href) + 1}]`);
  };
}

/** Keeps neighbouring table cells apart: `Total $12`, not `Total$12`. */
const cell: FormatCallback = (elem, walk, builder) => {
  walk(elem.children, builder);
  builder.addInline(" ");
};

const SELECTORS: SelectorDefinition[] = [
  { selector: "a", format: "numberedLink" },
  { selector: "td", format: "cell" },
  { selector: "th", format: "cell" },
  { selector: "img", format: "skip" },
  ...["h1", "h2", "h3", "h4", "h5", "h6"].map((selector) => ({
    selector,
    options: { uppercase: false }
  })),
  ...HIDDEN.map((selector) => ({ selector, format: "skip" }))
];

/** The readable text of an HTML email, and the addresses it links to. */
export function htmlToText(html: string) {
  const links: string[] = [];
  const text = convert(html, {
    wordwrap: false,
    formatters: { numberedLink: numberedLink(links), cell },
    selectors: SELECTORS
  })
    .replace(PADDING, "")
    .replace(/[^\S\n]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, links };
}
