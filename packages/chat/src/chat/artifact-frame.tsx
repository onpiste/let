import { code } from "@streamdown/code";
import { Streamdown } from "streamdown";

import { artifactDocument, type Artifact } from "@cot/shared";

/**
 * An artifact's content, mirroring ArtifactFrame.swift. HTML and SVG run in
 * an iframe sandboxed without `allow-same-origin`: the page gets an opaque
 * origin, so its scripts can't read Cot's cookies, storage or DOM. Markdown
 * is rendered like a reply, never as HTML.
 */
export function ArtifactBody({
  artifact,
  className
}: {
  artifact: Artifact;
  className: string;
}) {
  if (artifact.kind === "markdown") {
    return (
      <div className={`${className} artifact-doc`}>
        <Streamdown className="prose-cot" plugins={{ code }}>
          {artifact.content}
        </Streamdown>
      </div>
    );
  }
  return (
    <iframe
      className={className}
      title={artifact.title}
      srcDoc={artifactDocument(artifact)}
      sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
    />
  );
}
