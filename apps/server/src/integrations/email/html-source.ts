import type { Attachment } from "postal-mime";

/**
 * Most HTML kept per email, in bytes: a SQLite value in a Durable Object
 * may hold 2 MB. Mail over it is shown as text.
 */
const MAX_BYTES = 1_500_000;

const INLINE_TYPES = /^image\/(png|jpe?g|gif|webp)$/i;

function bytesOf(content: Attachment["content"]) {
  return typeof content === "string"
    ? new TextEncoder().encode(content)
    : new Uint8Array(content);
}

/**
 * The email's own HTML as it is stored, unsanitized (page.ts cleans it on
 * every read). Pictures sent inside the email (`cid:`) are written into it,
 * since attachments aren't kept; ones that don't fit are left out.
 */
export function htmlSource(
  html: string | undefined,
  attachments: Attachment[]
): string | null {
  if (!html?.trim()) return null;
  let source = html;
  let size = new TextEncoder().encode(html).length;
  if (size > MAX_BYTES) return null;
  for (const { content, contentId, mimeType } of attachments) {
    if (!contentId || !INLINE_TYPES.test(mimeType)) continue;
    const parts = source.split(`cid:${contentId.replace(/^<|>$/g, "")}`);
    if (parts.length < 2) continue;
    const data = Buffer.from(bytesOf(content)).toString("base64");
    const uri = `data:${mimeType.toLowerCase()};base64,${data}`;
    const added = uri.length * (parts.length - 1);
    if (size + added > MAX_BYTES) continue;
    source = parts.join(uri);
    size += added;
  }
  return source;
}
