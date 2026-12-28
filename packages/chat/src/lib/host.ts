import type { UIMessage } from "ai";
import type { ReactNode } from "react";

/** A user message as it goes to the server. */
export type OutgoingMessage = {
  parts: UIMessage["parts"];
  /** Merged into the message's metadata (e.g. pageAsk from @runlet/shared). */
  metadata?: Record<string, unknown>;
  /** Sent in a new chat, which opens (the extension's auto-summary). */
  newChat?: boolean;
};

/** A `/name` shortcut typed in the composer (the slash menu). */
export type SlashCommand = {
  /** Typed after the slash: lowercase, no spaces. */
  name: string;
  description: string;
  /** Picking it leaves `/name ` in the box for the text it runs with. */
  takesInput?: boolean;
  /** `input` is what followed `/name`, trimmed (may be empty). */
  run: (input: string) => void;
};

/**
 * What a host page adds to the chat. The web app adds nothing; the
 * extension's side panel adds its page bar (Ask mode, summary, snippets)
 * and the page text that goes with a message.
 */
export type ChatHost = {
  /** The slash menu's shortcuts; none on the web app yet. */
  commands?: SlashCommand[];
  /** Shown above the composer. */
  accessory?: ReactNode;
  /** The message box's hint, e.g. while the extension's Ask mode is on. */
  placeholder?: string;
  /** Rewrites a message the user typed before it is sent. */
  prepareSend?: (message: OutgoingMessage) => Promise<OutgoingMessage>;
  /** Sent as soon as it's set (it leaves the draft alone). */
  outgoing?: OutgoingMessage | null;
  /** The host clears `outgoing` here; `chatId` is the chat it went to. */
  onOutgoingSent?: (chatId: string) => void;
  /**
   * A chat to show. Each new object is one request, so asking again for
   * the same chat after the user left it opens it again.
   */
  openChat?: { id: string } | null;
  /**
   * A page that shows an artifact posted to it, for hosts whose content
   * security policy stops a `srcdoc` frame's scripts (the extension's
   * sandboxed `artifact.html`). Without it, artifacts use `srcdoc`.
   */
  artifactFrame?: string;
};
