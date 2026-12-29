import { Retry, X } from "../components/icons";

/**
 * A reply that failed, in the conversation where the reply would have been:
 * what went wrong, Retry (ask again) and dismiss. Mirrors `ReplyErrorView`
 * in `ChatViewParts.swift`.
 */
export function ReplyError({
  text,
  onRetry,
  onDismiss
}: {
  text: string;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="reply-error" role="alert">
      <span className="grow">
        <strong>The reply failed.</strong> {text}
      </span>
      <button
        type="button"
        className="secondary-btn small-btn"
        onClick={onRetry}
      >
        <Retry size={16} /> Retry
      </button>
      <button
        type="button"
        className="msg-action"
        aria-label="Dismiss"
        title="Dismiss"
        onClick={onDismiss}
      >
        <X size={16} />
      </button>
    </div>
  );
}
