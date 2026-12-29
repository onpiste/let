import type { Policy } from "./bridge/policy";
import type { Controller } from "./controller";

const CALENDARS = new Set(["auto", "macos", "outlook", "ics", "khal"]);

/**
 * The settings screen renders text from a model's tool calls, so every value
 * it sends is checked as if it came from the network. Only these policy
 * fields can be changed from it; agents and probes are edited in policy.json.
 */
export function sanitizePolicy(input: unknown): Partial<Policy> {
  const patch: Partial<Policy> = {};
  if (typeof input !== "object" || input === null) return patch;
  const raw = input as Record<string, unknown>;
  if (
    Array.isArray(raw.roots) &&
    raw.roots.length > 0 &&
    raw.roots.every((r) => typeof r === "string" && r !== "")
  ) {
    patch.roots = raw.roots as string[];
  }
  if (typeof raw.allowShell === "boolean") patch.allowShell = raw.allowShell;
  if (typeof raw.allowPicot === "boolean") patch.allowPicot = raw.allowPicot;
  if (typeof raw.calendar === "string" && CALENDARS.has(raw.calendar)) {
    patch.calendar = raw.calendar as Policy["calendar"];
  }
  if (typeof raw.icsPath === "string" && raw.icsPath !== "") {
    patch.icsPath = raw.icsPath;
  }
  return patch;
}

/** A Cot deployment address without a trailing slash, or an error. */
export function parseOrigin(input: unknown): string {
  const origin =
    typeof input === "string" ? input.trim().replace(/\/+$/, "") : "";
  if (!/^https?:\/\/[^\s/]+$/.test(origin)) {
    throw new Error(
      "Enter the address of your Cot deployment, e.g. https://example.com"
    );
  }
  return origin;
}

const field = (params: unknown, key: string): unknown =>
  typeof params === "object" && params !== null
    ? (params as Record<string, unknown>)[key]
    : undefined;

/**
 * Runs one command from a settings screen that is not in this process (the
 * Picot sidecar's stdin). Unknown methods and malformed values are refused.
 */
export async function runCommand(
  controller: Controller,
  method: string,
  params: unknown
): Promise<unknown> {
  switch (method) {
    case "getState":
      return controller.state();
    case "signIn":
      return controller.signIn();
    case "signOut":
      return controller.signOut();
    case "rotateSecret":
      return controller.rotateSecret();
    case "mcpUrl":
      return controller.mcpUrl();
    case "setPolicy":
      return controller.setPolicy(sanitizePolicy(params));
    case "setOrigin":
      return controller.setOrigin(parseOrigin(field(params, "origin")));
    case "setTunnel": {
      const host = field(params, "host");
      const token = field(params, "token");
      if (typeof host !== "string" || typeof token !== "string") {
        throw new Error("A tunnel needs a host and a token.");
      }
      return controller.setTunnel(host, token);
    }
    default:
      throw new Error(`Unknown command: ${method}`);
  }
}
