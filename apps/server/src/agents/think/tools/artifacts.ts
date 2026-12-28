import { tool } from "ai";
import { z } from "zod";

import {
  type Artifact,
  ARTIFACT_KINDS,
  ARTIFACT_LIMITS,
  ARTIFACT_TOOL,
  normalizeArtifact
} from "@runlet/shared";

/** Hands an artifact to a channel that can't render it (Telegram). */
export type ArtifactSender = (artifact: Artifact) => Promise<void>;

/**
 * Shows the user a page, picture or document. The artifact is the call's
 * input, saved with the chat; clients render it from there in a sandboxed
 * frame (see packages/shared/src/artifacts.ts), so in the app this only
 * validates. On Telegram, `send` delivers it as a file too.
 */
export function artifactTools(send?: ArtifactSender) {
  return {
    [ARTIFACT_TOOL]: tool({
      description:
        "Show the user something to look at or use rather than read as chat text: an interactive page, small app or game, a chart or diagram, a designed document or report. It appears as a card in the chat that they can open full screen and download. kind 'html' is one complete, self-contained HTML document (inline CSS and JS; scripts from public CDNs work, but it cannot reach the user's data, cookies or this app); 'svg' is one <svg> image; 'markdown' is a document. To change an artifact, call this again with the whole new content and the same title. Keep code and explanations out of your reply text: say in a sentence what you made.",
      inputSchema: z.object({
        title: z
          .string()
          .max(ARTIFACT_LIMITS.title)
          .describe("A short name for it, e.g. 'Mortgage calculator'"),
        kind: z.enum(ARTIFACT_KINDS),
        content: z.string().max(ARTIFACT_LIMITS.content)
      }),
      execute: async (input) => {
        const artifact = normalizeArtifact(input);
        if (send) {
          await send(artifact);
          return `Sent to the user on Telegram as a file, "${artifact.title}" (${artifact.kind}); it is also in the chat in the app.`;
        }
        return `Shown to the user as "${artifact.title}" (${artifact.kind}).`;
      }
    })
  };
}
