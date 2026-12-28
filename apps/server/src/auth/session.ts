import {
  SOCKET_TICKET_PARAM,
  type SocketTicket,
  type User
} from "@runlet/shared";

import { buildCookie, getCookie } from "./cookies";
import { sign, verify } from "./signing";

/**
 * The session is the user's profile plus an expiry, signed with
 * SESSION_SECRET (HMAC-SHA256). Browsers keep it in an HttpOnly cookie;
 * native apps send the same value as `Authorization: Bearer`. Nothing is
 * stored server-side, so signing out only forgets the value.
 */

const SESSION_COOKIE = "cot_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

type Session = User & { exp: number };

/** A signed session value and when it expires (unix seconds). */
export async function createSession(user: User, env: Env) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const session: Session = { ...user, exp };
  return { value: await sign(session, env), exp };
}

async function readSessionValue(value: string, env: Env): Promise<User | null> {
  const session = await verify<Session>(value, env);
  if (!session) return null;
  return {
    id: session.id,
    email: session.email,
    name: session.name,
    picture: session.picture
  };
}

function bearerToken(request: Request) {
  const header = request.headers.get("Authorization");
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

const TICKET_PURPOSE = "socket-ticket";
const TICKET_TTL_SECONDS = 60;

/** A short-lived ticket for one WebSocket upgrade (AUTH_ROUTES.ticket). */
export async function createSocketTicket(
  user: User,
  env: Env
): Promise<SocketTicket> {
  const expiresAt = Math.floor(Date.now() / 1000) + TICKET_TTL_SECONDS;
  const session: Session = { ...user, exp: expiresAt };
  return { ticket: await sign(session, env, TICKET_PURPOSE), expiresAt };
}

/** The ticket a WebSocket upgrade carries; plain requests never use one. */
async function ticketUser(request: Request, env: Env) {
  if (request.headers.get("Upgrade") !== "websocket") return null;
  const ticket = new URL(request.url).searchParams.get(SOCKET_TICKET_PARAM);
  if (!ticket) return null;
  const session = await verify<Session>(ticket, env, TICKET_PURPOSE);
  return session
    ? {
        id: session.id,
        email: session.email,
        name: session.name,
        picture: session.picture
      }
    : null;
}

export async function getUserFromRequest(request: Request, env: Env) {
  const value = bearerToken(request) ?? getCookie(request, SESSION_COOKIE);
  const user = value
    ? await readSessionValue(value, env)
    : await ticketUser(request, env);
  // Re-check so removing an email from ALLOWED_EMAILS takes effect at once.
  return user && isAllowed(user.email, env) ? user : null;
}

/** The user a bearer token signs in, when it is valid and still allowed. */
export async function getUserFromToken(token: string, env: Env) {
  const user = await readSessionValue(token, env);
  return user && isAllowed(user.email, env) ? user : null;
}

export function isAllowed(email: string, env: Env) {
  const allowed = (env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.toLowerCase());
}

/** A Set-Cookie value that stores a session from `createSession`. */
export function sessionCookie(request: Request, value: string) {
  return buildCookie(request, SESSION_COOKIE, value, SESSION_TTL_SECONDS);
}

/** A Set-Cookie value that clears the session. */
export function clearSessionCookie(request: Request) {
  return buildCookie(request, SESSION_COOKIE, "", 0);
}
