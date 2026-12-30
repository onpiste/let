import PostalMime from "postal-mime";

import { htmlSource } from "./html-source";
import { htmlToText } from "./html-text";

export type ParsedEmail = {
  /** The From header, as `Name <address>`. */
  from: string;
  fromAddress: string | null;
  subject: string;
  date: string | null;
  messageId: string | null;
  body: string;
  /** The sender's HTML, unsanitized; null for plain mail. */
  html: string | null;
  attachments: string[];
};

/** A plain part this many times shorter than the HTML's text is a stub. */
const STUB_RATIO = 4;

/**
 * The sender's own plain text, unless it is missing or only a stub such as
 * "View this email in your browser"; then the text of the HTML.
 */
function bodyText(plain: string, html: string) {
  if (!html) return plain;
  const { text, links } = htmlToText(html);
  if (plain && plain.length * STUB_RATIO >= text.length) return plain;
  if (!text || links.length === 0) return text || plain;
  const list = links.map((url, i) => `[${i + 1}] ${url}`).join("\n");
  return `${text}\n\nLinks:\n${list}`;
}

export async function parseEmail(raw: Uint8Array): Promise<ParsedEmail> {
  const email = await PostalMime.parse(raw);
  const from = email.from;
  const fromAddress = from?.address ?? null;
  const body = bodyText(email.text?.trim() ?? "", email.html ?? "");
  return {
    from: from
      ? from.name
        ? `${from.name} <${fromAddress ?? ""}>`
        : (fromAddress ?? from.name)
      : "(unknown sender)",
    fromAddress,
    subject: email.subject?.trim() || "(no subject)",
    date: email.date ?? null,
    messageId: email.messageId ?? null,
    body,
    html: htmlSource(email.html, email.attachments),
    attachments: email.attachments.map(
      (a) => a.filename ?? `(unnamed ${a.mimeType})`
    )
  };
}
