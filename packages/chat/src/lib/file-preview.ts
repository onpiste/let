import type { FileUIPart, TextUIPart } from "ai";

/** What an attachment tile shows: a thumbnail for images, else a file card. */
export type FilePreview = {
  name: string;
  /** A data URL to draw as a thumbnail; only set for images. */
  image?: string;
  /** The whole file as a data URL, to open in the browser's own viewer. */
  url?: string;
};

/** The text inside `<file name="…">\n…\n</file>`, how text files travel. */
export function inlineBody(inline: string) {
  const start = inline.indexOf(">\n") + 2;
  const end = inline.lastIndexOf("\n</file>");
  return start > 1 && end >= start ? inline.slice(start, end) : "";
}

/** A text file as a data URL, so it opens like any other file. */
function textUrl(body: string) {
  return `data:text/plain;charset=utf-8,${encodeURIComponent(body)}`;
}

/** The preview of one attachment part, in the composer or a sent message. */
export function partPreview(
  part: TextUIPart | FileUIPart,
  name: string
): FilePreview {
  if (part.type === "text")
    return { name, url: textUrl(inlineBody(part.text)) };
  if (part.mediaType.startsWith("image/")) {
    return { name, image: part.url, url: part.url };
  }
  return { name, url: part.url };
}

/** A text file read back from a sent message's inline `<file>` block. */
export function inlinePreview(inline: string, name: string): FilePreview {
  return { name, url: textUrl(inlineBody(inline)) };
}

function toBlob(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  const header = dataUrl.slice(5, comma);
  const payload = dataUrl.slice(comma + 1);
  const type = header.replace(/;base64$/, "");
  if (!header.endsWith(";base64")) {
    return new Blob([decodeURIComponent(payload)], { type });
  }
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

/**
 * Opens a file in a new tab, where the browser shows PDFs and text itself.
 * Browsers refuse to open data URLs as pages, so it goes as a blob URL.
 * Synchronous, so popup blockers see the click that asked for it.
 */
export function openFile(url: string) {
  const href = URL.createObjectURL(toBlob(url));
  window.open(href, "_blank", "noopener");
  // The new tab has loaded it by then; free the memory.
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

/** "PDF", "CSV"…, the short kind a file card shows under its name. */
export function fileKind(name: string) {
  const ext = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1];
  return ext ? ext.toUpperCase() : "FILE";
}

export function formatSize(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
