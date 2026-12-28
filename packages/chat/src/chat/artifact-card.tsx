import { useState } from "react";

import {
  ARTIFACT_MIME_TYPES,
  artifactFileName,
  type Artifact,
  type ArtifactKind
} from "@runlet/shared";

import { Download, Expand } from "../components/icons";
import { downloadText } from "../lib/download";
import { useArtifacts } from "./artifact-context";
import { ArtifactBody } from "./artifact-frame";
import { ArtifactViewer } from "./artifact-viewer";
import { VersionNav } from "./version-nav";

const KIND_LABELS: Record<ArtifactKind, string> = {
  html: "Page",
  svg: "Image",
  markdown: "Document"
};

/**
 * A `createArtifact` call in the chat: a live preview under its title, with
 * full screen and download, and "‹ 2/3 ›" when the chat holds other
 * versions of it. Mirrors ArtifactCardView.swift.
 */
export function ArtifactCard({
  id,
  artifact
}: {
  /** The tool call id. */
  id: string;
  artifact: Artifact;
}) {
  const history = useArtifacts().history[id];
  const [open, setOpen] = useState(false);
  // Which version this card shows; its own until the user steps.
  const [picked, setPicked] = useState<number | null>(null);
  const count = history?.versions.length ?? 1;
  const index = Math.min(picked ?? history?.index ?? 0, count - 1);
  const shown = history?.versions[index] ?? artifact;
  const download = () =>
    downloadText(
      shown.content,
      artifactFileName(shown),
      ARTIFACT_MIME_TYPES[shown.kind]
    );
  return (
    <div className="artifact-card">
      <div className="artifact-head">
        <span className="artifact-kind">{KIND_LABELS[shown.kind]}</span>
        <span className="artifact-title">{shown.title}</span>
        {count > 1 && (
          <VersionNav
            version={{ index, count }}
            onStep={(delta) => setPicked(index + delta)}
          />
        )}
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
      <ArtifactBody artifact={shown} className="artifact-preview" />
      {open && (
        <ArtifactViewer
          artifact={shown}
          onDownload={download}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
