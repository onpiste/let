/**
 * One-time tickets for the extension's WebSocket. A browser WebSocket cannot
 * set an Authorization header, and a 30-day session token should not sit in a
 * URL, so a signed-in extension trades its bearer for a 60-second ticket.
 */

import {
  EXTENSION_TICKET_TTL_SECONDS,
  type ExtensionTicketResponse
} from "@cot/shared";

import { jsonResponse } from "../http/responses";
import { extensionCors } from "./extension-cors";
import { getUserFromRequest } from "./session";
import { sign, verify } from "./signing";

const PURPOSE = "extension-ticket";

export type ExtensionTicket = {
  userId: string;
  jti: string;
  exp: number;
};

/** POST /auth/extension-ticket: bearer/session cookie → ticket. */
export async function handleExtensionTicket(request: Request, env: Env) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: extensionCors(request) });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }
  const user = await getUserFromRequest(request, env);
  if (!user) {
    return new Response("Unauthorized", {
      status: 401,
      headers: extensionCors(request)
    });
  }

  const exp = Math.floor(Date.now() / 1000) + EXTENSION_TICKET_TTL_SECONDS;
  const ticket = await sign(
    {
      userId: user.id,
      jti: crypto.randomUUID(),
      exp
    } satisfies ExtensionTicket,
    env,
    PURPOSE
  );
  const body: ExtensionTicketResponse = { ticket, expiresAt: exp };
  return jsonResponse(body, { headers: extensionCors(request) });
}

/** The ticket's payload if its signature and expiry are valid, else null. */
export async function verifyExtensionTicket(ticket: string, env: Env) {
  const data = await verify<ExtensionTicket>(ticket, env, PURPOSE);
  if (!data) return null;
  if (typeof data.userId !== "string" || typeof data.jti !== "string") {
    return null;
  }
  return data;
}
