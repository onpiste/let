import { createContext, useContext } from "react";

import type { ArtifactHistory } from "@runlet/shared";

/** What an artifact card needs from the chat around it. */
type ArtifactSurroundings = {
  /** Every artifact's versions in the open chat, by tool call id. */
  history: Record<string, ArtifactHistory>;
  /** See `ChatHost.artifactFrame`. */
  frameUrl?: string;
};

export const ArtifactContext = createContext<ArtifactSurroundings>({
  history: {}
});

export const useArtifacts = () => useContext(ArtifactContext);
