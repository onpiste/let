import type { LinkState, Policy } from "@cot/desktop-link";

export type { Policy };

/** Everything the settings window shows. Secrets never appear in it. */
export type DesktopState = LinkState;

/** What the window may ask the app to do (exposed by the preload script). */
export type DesktopApi = {
  getState: () => Promise<DesktopState>;
  onState: (listener: (state: DesktopState) => void) => () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  rotateSecret: () => Promise<void>;
  setPolicy: (patch: Partial<Policy>) => Promise<void>;
  setOrigin: (origin: string) => Promise<void>;
  setTunnel: (host: string, token: string) => Promise<void>;
  pickFolder: () => Promise<string | null>;
  copyMcpUrl: () => Promise<boolean>;
};
