import { useEffect, useRef } from "react";

import type { Artifact } from "@runlet/shared";

import { Download, X } from "../components/icons";
import { ArtifactBody } from "./artifact-frame";

/**
 * An artifact over the whole page (ArtifactViewer.swift). A native modal
 * dialog, so Escape closes it; unlike the image viewer a click inside does
 * not, since the page may be an app to use.
 */
export function ArtifactViewer({
  artifact,
  onDownload,
  onClose
}: {
  artifact: Artifact;
  onDownload: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="artifact-viewer"
      aria-label={artifact.title}
      onClose={onClose}
    >
      <div className="artifact-head">
        <span className="artifact-title">{artifact.title}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Download"
          onClick={onDownload}
        >
          <Download />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close"
          onClick={() => ref.current?.close()}
        >
          <X />
        </button>
      </div>
      <ArtifactBody artifact={artifact} className="artifact-full" />
    </dialog>
  );
}
