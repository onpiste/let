/**
 * Artifacts: a page, picture or document the assistant makes for the user
 * to look at, rather than read as chat text. One lives in the arguments of
 * a `createArtifact` tool call, so it is saved with the chat and needs no
 * storage of its own; clients find it on the tool part and show it in a
 * sandboxed frame (artifact-card.tsx ↔ ArtifactCardView.swift).
 */

/** The tool whose call carries an artifact. */
export const ARTIFACT_TOOL = "createArtifact";

/** What an artifact's content is written in. */
export const ARTIFACT_KINDS = ["html", "svg", "markdown"] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export type Artifact = {
  title: string;
  kind: ArtifactKind;
  /** A whole HTML document, one SVG image, or Markdown. */
  content: string;
};

/** Longest title and content an artifact may have. */
export const ARTIFACT_LIMITS = { title: 100, content: 200_000 } as const;

function isKind(value: unknown): value is ArtifactKind {
  return ARTIFACT_KINDS.some((kind) => kind === value);
}

/**
 * Validates an artifact that came from a model's tool call: a one-line
 * title and non-empty content within the limits, of a known kind.
 */
export function normalizeArtifact(input: unknown): Artifact {
  if (typeof input !== "object" || input === null) {
    throw new Error("Expected an artifact.");
  }
  const { title, kind, content } = input as Record<string, unknown>;
  const name =
    typeof title === "string" ? title.replace(/\s+/g, " ").trim() : "";
  if (!name) throw new Error("The artifact needs a title.");
  if (name.length > ARTIFACT_LIMITS.title) {
    throw new Error("The title is too long.");
  }
  if (!isKind(kind)) {
    throw new Error(`kind must be one of ${ARTIFACT_KINDS.join(", ")}.`);
  }
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("The artifact needs content.");
  }
  if (content.length > ARTIFACT_LIMITS.content) {
    throw new Error("The content is too long.");
  }
  return { title: name, kind, content };
}

/**
 * The artifact in a tool call's input, or null while it is still streaming
 * in or if it is malformed. For clients, which show what the server took.
 */
export function artifactOf(input: unknown): Artifact | null {
  try {
    return normalizeArtifact(input);
  } catch {
    return null;
  }
}

/**
 * The document a frame shows for an HTML or SVG artifact. An SVG is centred
 * on a blank page; HTML is shown as written. Mirrored in ArtifactFrame.swift.
 */
export function artifactDocument(artifact: Artifact) {
  if (artifact.kind !== "svg") return artifact.content;
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#fff}svg{max-width:100%;max-height:100%;height:auto}</style></head><body>${artifact.content}</body></html>`;
}

const EXTENSIONS: Record<ArtifactKind, string> = {
  html: "html",
  svg: "svg",
  markdown: "md"
};

/** A file name for downloading the artifact, from its title. */
export function artifactFileName(artifact: Artifact) {
  const base =
    artifact.title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "artifact";
  return `${base}.${EXTENSIONS[artifact.kind]}`;
}
