import { categoryLabel, receivedText, senderText } from "@cot/chat/lib/inbox";
import type { EmailDetail } from "@cot/shared";

import { EmailFrame } from "./email-frame";

/**
 * One email: the assistant's summary, what to do with it, and the email
 * itself, as the sender laid it out or else as plain text. Mirrors `EmailView.swift`.
 */
export function EmailView({
  email,
  busy,
  onAsk,
  onArchive,
  onShowImages
}: {
  email: EmailDetail;
  busy: boolean;
  /** Starts a chat in which the assistant reads it. */
  onAsk: () => void;
  onArchive: () => void;
  /** Loads the images the email links to on the web. */
  onShowImages: () => void;
}) {
  const label = categoryLabel(email.category);
  return (
    <article className="card email-view">
      <h2>{email.subject || "(no subject)"}</h2>
      <p className="muted">
        {senderText(email)} · {receivedText(email.receivedAt)}
      </p>
      {!email.trusted && (
        <p className="callout warn">
          Not from you or a trusted sender. Be careful with links and requests
          in it.
        </p>
      )}
      {email.summary && (
        <p className="email-summary-box">
          {label && (
            <span className={`pill ${email.category ?? ""}`}>{label}</span>
          )}{" "}
          {email.summary}
        </p>
      )}
      <div className="actions email-actions">
        <button
          type="button"
          className="link-btn"
          disabled={busy}
          onClick={onArchive}
        >
          {email.archived ? "Move to inbox" : "Archive"}
        </button>
        <button
          type="button"
          className="primary-btn"
          disabled={busy}
          onClick={onAsk}
        >
          Ask Cot
        </button>
      </div>
      {email.attachments.length > 0 && (
        <p className="muted small">
          Attachments (not kept): {email.attachments.join(", ")}
        </p>
      )}
      {email.page?.imagesBlocked && (
        <p className="email-images muted small">
          Images are hidden so the sender can’t tell you opened this.
          <button type="button" className="link-btn" onClick={onShowImages}>
            Show images
          </button>
        </p>
      )}
      {email.page ? (
        <EmailFrame
          // New content loads a fresh frame, measured from scratch.
          key={email.page.html}
          html={email.page.html}
          title={email.subject}
          trusted={email.trusted}
        />
      ) : email.body ? (
        <div className="email-body">{email.body}</div>
      ) : (
        <p className="muted">This email has no text.</p>
      )}
    </article>
  );
}
