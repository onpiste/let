import { FileIcon, X } from "../components/icons";
import { fileKind, type FilePreview } from "../lib/file-preview";

/**
 * One attached file: a thumbnail for an image, else a card with the file's
 * name and kind. Shown in the composer before sending (with a remove
 * button) and in the sent message (AttachmentTileView.swift).
 */
export function AttachmentTile({
  file,
  detail,
  large = false,
  onRemove
}: {
  file: FilePreview;
  /** Extra text after the kind, e.g. the size. */
  detail?: string;
  /** Sent images show bigger than the composer's thumbnails. */
  large?: boolean;
  onRemove?: () => void;
}) {
  const remove = onRemove && (
    <button
      type="button"
      className="tile-remove"
      aria-label={`Remove ${file.name}`}
      onClick={onRemove}
    >
      <X size={12} />
    </button>
  );
  if (file.image) {
    return (
      <div className={large ? "tile tile-image tile-large" : "tile tile-image"}>
        <img src={file.image} alt={file.name} title={file.name} />
        {remove}
      </div>
    );
  }
  const kind = fileKind(file.name);
  return (
    <div className="tile tile-file" title={file.name}>
      <span className="tile-icon">
        <FileIcon size={18} />
      </span>
      <span className="tile-text">
        <span className="tile-name">{file.name}</span>
        <span className="tile-kind">
          {detail ? `${kind} · ${detail}` : kind}
        </span>
      </span>
      {remove}
    </div>
  );
}
