/** The parts of `ChunkContext["chunk"]` that this reads. */
type Chunk = { type: string; text?: string };

/**
 * How many replies in a row may be withdrawn. A withdrawn turn has already
 * cost its input tokens and the one that replaces it isn't counted against
 * the message limit, so this can't go on for ever.
 */
export const MAX_WITHDRAWN_IN_A_ROW = 5;

/**
 * Whether the reply in progress can still be taken back, so that messages
 * sent in quick succession get one answer (`ChatRpc.withdrawReply`). It can
 * until it says something or uses a tool: reasoning is thrown away, but
 * text the user has read and tools that may have acted are not. Only the
 * server can judge that, as a client sees a tool run after the fact.
 */
export class ReplyWithdrawal {
  /** The turn that may be withdrawn, until it starts to answer. */
  private open: string | null = null;
  private withdrawn: string | null = null;
  /** The latest turn that the message limit let through. */
  private admitted: string | null = null;
  private inARow = 0;
  private prepaid = false;
  /** The connection whose messages wait for a reply that has to stay. */
  private waiting: string | null = null;

  /**
   * A turn starts; `withdrawable` when a client's message began it. Returns
   * whether it replaces a withdrawn turn that was already counted.
   */
  begin(requestId: string | undefined, withdrawable: boolean): boolean {
    // Whoever waited for the last turn sends its messages as this one.
    this.waiting = null;
    this.open = withdrawable ? (requestId ?? null) : null;
    const prepaid = withdrawable && this.prepaid;
    if (withdrawable) this.prepaid = false;
    return prepaid;
  }

  /** The turn passed the message limit, or replaces one that did. */
  admit(requestId: string | undefined) {
    this.admitted = requestId ?? null;
  }

  onChunk(chunk: Chunk) {
    const answers =
      chunk.type === "text-delta"
        ? Boolean(chunk.text?.trim())
        : chunk.type.startsWith("tool-");
    if (answers) this.answered();
  }

  /** The reply said or did something, so it stays. */
  answered() {
    // Chunks still in flight after a withdrawal belong to the old turn.
    if (this.open === null) return;
    this.open = null;
    this.inARow = 0;
  }

  /** The turn is over (stopped, failed or done), whatever it said. */
  ended(requestId: string | undefined) {
    if (requestId === this.open) this.open = null;
  }

  /** Takes back the reply in progress; its request id, or null if too late. */
  withdraw(): string | null {
    if (this.open === null || this.inARow >= MAX_WITHDRAWN_IN_A_ROW) {
      return null;
    }
    this.withdrawn = this.open;
    this.open = null;
    this.inARow++;
    return this.withdrawn;
  }

  /** Too late to withdraw: the reply is to stop after its next tool. */
  waitFor(connectionId: string | undefined) {
    this.waiting = connectionId ?? null;
  }

  /** The messages were taken back, so the reply carries on. */
  stopWaiting(connectionId: string | undefined) {
    if (connectionId === this.waiting) this.waiting = null;
  }

  /**
   * Whether to end the turn between two steps, so the messages waiting go
   * on from the tools' results. Not for a client that has gone: it would
   * never send them, and the task would be left half done.
   */
  yields(connected: (connectionId: string) => boolean) {
    return this.waiting !== null && connected(this.waiting);
  }

  isWithdrawn(requestId: string | undefined) {
    return requestId !== undefined && requestId === this.withdrawn;
  }

  /** The withdrawn turn is over: the next one is free if it was counted. */
  settled() {
    this.prepaid = this.withdrawn !== null && this.withdrawn === this.admitted;
  }
}
