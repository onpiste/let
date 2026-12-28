import { configureConnection } from "@runlet/chat/lib/connection";
import { API_URL, extensionAuthStore } from "@runlet/extension-storage";
import { AUTH_ROUTES, type SocketTicket, type User } from "@runlet/shared";

async function bearer() {
  const token = await extensionAuthStore.getToken();
  if (!token) throw new Error("Not signed in to Runlet");
  return { Authorization: `Bearer ${token}` };
}

/**
 * Points @runlet/chat at the Runlet deployment: HTTP calls carry the extension's
 * bearer token, and each socket (re)connect a fresh one-minute ticket, since
 * an extension page can't send headers or Runlet's cookie on a WebSocket.
 */
export function connectToRunlet() {
  configureConnection({
    origin: API_URL,
    headers: bearer,
    logSource: "extension",
    socketQuery: async () => {
      const res = await fetch(`${API_URL}${AUTH_ROUTES.ticket}`, {
        method: "POST",
        headers: await bearer()
      });
      if (!res.ok) throw new Error(`Ticket failed (${res.status})`);
      // Trust boundary: Runlet's SocketTicket response.
      const { ticket } = (await res.json()) as SocketTicket;
      return { ticket };
    }
  });
}

/** The signed-in Runlet user, or null when the token is missing or refused. */
export async function fetchRunletUser(): Promise<User | null> {
  const token = await extensionAuthStore.getToken();
  if (!token) return null;
  const res = await fetch(`${API_URL}${AUTH_ROUTES.me}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  // Trust boundary: Runlet's /auth/me response.
  return res.ok ? ((await res.json()) as User) : null;
}
