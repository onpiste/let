import type { FileUIPart, TextUIPart } from "ai";

/** What an attachment tile shows: a thumbnail for images, else a file card. */
export type FilePreview = {
  name: string;
  /** A data URL to draw as a thumbnail; only set for images. */
  image?: string;
};

/** The preview of one message part, read back from a sent message. */
export function partPreview(
  part: TextUIPart | FileUIPart,
  name: string
): FilePreview {
  if (part.type === "file" && part.mediaType.startsWith("image/")) {
    return { name, image: part.url };
  }
  return { name };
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
