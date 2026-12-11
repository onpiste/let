import { useState } from "react";

import { FileIcon, X } from "../components/icons";
import { fileKind, openFile, type FilePreview } from "../lib/file-preview";
import { ImageViewer } from "./image-viewer";

/**
 * One attached file: a thumbnail for an image, else a card with the file's
 * name and kind. Shown in the composer before sending (with a remove
 * button) and in the sent message (AttachmentTileView.swift). Clicking an
 * image opens it full size; clicking a file opens it in a new tab, where the
 * browser shows PDFs and text (Quick Look on iOS).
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
  const [viewing, setViewing] = useState(false);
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
        <button
          type="button"
          className="tile-open"
          aria-label={`View ${file.name}`}
          onClick={() => setViewing(true)}
        >
          <img src={file.image} alt={file.name} title={file.name} />
        </button>
        {remove}
        {viewing && (
          <ImageViewer
            src={file.image}
            name={file.name}
            onClose={() => setViewing(false)}
          />
        )}
      </div>
    );
  }
  const kind = fileKind(file.name);
  const card = (
    <>
      <span className="tile-icon">
        <FileIcon size={18} />
      </span>
      <span className="tile-text">
        <span className="tile-name">{file.name}</span>
        <span className="tile-kind">
          {detail ? `${kind} · ${detail}` : kind}
        </span>
      </span>
    </>
  );
  const { url } = file;
  return (
    <div className="tile tile-file" title={file.name}>
      {url ? (
        <button
          type="button"
          className="tile-card"
          aria-label={`Open ${file.name}`}
          onClick={() => openFile(url)}
        >
          {card}
        </button>
      ) : (
        <span className="tile-card">{card}</span>
      )}
      {remove}
    </div>
  );
}
