import { code } from "@streamdown/code";
import { useRef } from "react";
import { Streamdown } from "streamdown";

import { artifactDocument, type Artifact } from "@runlet/shared";

import { useArtifacts } from "./artifact-context";
import { MarkdownImage } from "./markdown-image";

const markdownComponents = { img: MarkdownImage };

/** What the frame may do: no `allow-same-origin`, so its origin is opaque. */
const SANDBOX =
  "allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox";

/**
 * An artifact's content, mirroring ArtifactFrame.swift. HTML and SVG run in
 * an iframe sandboxed without `allow-same-origin`: the page gets an opaque
 * origin, so its scripts can't read Runlet's cookies, storage or DOM. Markdown
 * is rendered like a reply, never as HTML.
 */
export function ArtifactBody({
  artifact,
  className
}: {
  artifact: Artifact;
  className: string;
}) {
  const { frameUrl } = useArtifacts();
  if (artifact.kind === "markdown") {
    return (
      <div className={`${className} artifact-doc`}>
        <Streamdown
          className="prose-runlet"
          plugins={{ code }}
          components={markdownComponents}
        >
          {artifact.content}
        </Streamdown>
      </div>
    );
  }
  if (frameUrl) {
    return (
      <PostedFrame
        // A new version loads a fresh page rather than writing over one.
        key={artifact.content}
        artifact={artifact}
        frameUrl={frameUrl}
        className={className}
      />
    );
  }
  return (
    <iframe
      className={className}
      title={artifact.title}
      srcDoc={artifactDocument(artifact)}
      sandbox={SANDBOX}
      referrerPolicy="no-referrer"
    />
  );
}

/**
 * The host's frame page, sent the document once it loads. Its origin is
 * opaque too, so the message can only be addressed to "*"; it holds nothing
 * but the artifact itself.
 */
function PostedFrame({
  artifact,
  frameUrl,
  className
}: {
  artifact: Artifact;
  frameUrl: string;
  className: string;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  return (
    <iframe
      ref={ref}
      className={className}
      title={artifact.title}
      src={frameUrl}
      sandbox={SANDBOX}
      referrerPolicy="no-referrer"
      onLoad={() =>
        ref.current?.contentWindow?.postMessage(
          { runletArtifact: artifactDocument(artifact) },
          "*"
        )
      }
    />
  );
}
