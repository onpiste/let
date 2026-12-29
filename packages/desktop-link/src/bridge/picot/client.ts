/**
 * How the sidecar reaches the Picot that started it: its host origin on
 * loopback and a per-launch token, both received on stdin (see stdio.ts).
 */
export type PicotEndpoint = { origin: string; token: string };

type LiveSession = {
  instanceId: string;
  sessionId: string;
  projectPath: string | null;
  state: string;
  isStreaming: boolean | null;
  name: string | null;
  messageCount: number | null;
};

type Overview = {
  live: LiveSession[];
  projects: { path: string; name: string; lastActiveMs: number }[];
};

export type SessionRead = {
  instanceId: string;
  projectPath: string | null;
  isStreaming: boolean | null;
  name: string | null;
  messageCount: number | null;
  messages: unknown[];
};

/** Calls Picot's /v2/remote-control routes (src-tauri/src/remote_control.rs). */
export class PicotClient {
  constructor(
    private readonly endpoint: PicotEndpoint,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  overview() {
    return this.call<Overview>("GET", "/overview");
  }

  startTask(projectPath: string, prompt: string) {
    return this.call<{ instanceId: string; sessionId: string }>(
      "POST",
      "/tasks",
      { projectPath, prompt }
    );
  }

  read(instanceId: string, limit?: number) {
    const query = limit ? `?limit=${limit}` : "";
    return this.call<SessionRead>(
      "GET",
      `/sessions/${encodeURIComponent(instanceId)}${query}`
    );
  }

  send(instanceId: string, message: string) {
    return this.call<{ queued: boolean }>(
      "POST",
      `/sessions/${encodeURIComponent(instanceId)}/message`,
      { message }
    );
  }

  abort(instanceId: string) {
    return this.call<{ aborted: boolean }>(
      "POST",
      `/sessions/${encodeURIComponent(instanceId)}/abort`
    );
  }

  private async call<T>(method: string, path: string, body?: unknown) {
    const res = await this.fetchImpl(
      `${this.endpoint.origin}/v2/remote-control${path}`,
      {
        method,
        headers: {
          "x-picot-control": this.endpoint.token,
          ...(body === undefined ? {} : { "content-type": "application/json" })
        },
        body: body === undefined ? undefined : JSON.stringify(body)
      }
    );
    // Trust boundary: our own host's JSON.
    const json = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!res.ok) {
      const error = json.error as
        | { code?: string; message?: string }
        | undefined;
      if (error?.code === "session_not_running") {
        throw new Error(
          "That Picot session is not running any more. Call picot_overview for the live ones."
        );
      }
      throw new Error(
        `Picot refused (${res.status}): ${error?.message ?? error?.code ?? "unknown error"}`
      );
    }
    return json as T;
  }
}
