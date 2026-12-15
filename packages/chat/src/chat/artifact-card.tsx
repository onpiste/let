import { useState } from "react";

import {
  artifactFileName,
  type Artifact,
  type ArtifactKind
} from "@cot/shared";

import { Download, Expand } from "../components/icons";
import { downloadText } from "../lib/download";
import { ArtifactBody } from "./artifact-frame";
import { ArtifactViewer } from "./artifact-viewer";

const KIND_LABELS: Record<ArtifactKind, string> = {
  html: "Page",
  svg: "Image",
  markdown: "Document"
};

const MIME_TYPES: Record<ArtifactKind, string> = {
  html: "text/html;charset=utf-8",
  svg: "image/svg+xml;charset=utf-8",
  markdown: "text/markdown;charset=utf-8"
};

/**
 * A `createArtifact` call in the chat: a live preview under its title, with
 * full screen and download. Mirrors ArtifactCardView.swift.
 */
export function ArtifactCard({ artifact }: { artifact: Artifact }) {
  const [open, setOpen] = useState(false);
  const download = () =>
    downloadText(
      artifact.content,
      artifactFileName(artifact),
      MIME_TYPES[artifact.kind]
    );
  return (
    <div className="artifact-card">
      <div className="artifact-head">
        <span className="artifact-kind">{KIND_LABELS[artifact.kind]}</span>
        <span className="artifact-title">{artifact.title}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Open full screen"
          onClick={() => setOpen(true)}
        >
          <Expand />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Download"
          onClick={download}
        >
          <Download />
        </button>
      </div>
      <ArtifactBody artifact={artifact} className="artifact-preview" />
      {open && (
        <ArtifactViewer
          artifact={artifact}
          onDownload={download}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
