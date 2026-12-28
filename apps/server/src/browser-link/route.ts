import { BROWSER_LINK_PROTOCOL } from "@runlet/shared";

import { getUserFromToken } from "../auth/session";
import { OWNER_HEADER } from "./link";

/**
 * GET BROWSER_LINK_ROUTE (WebSocket): the browser extension's link to the
 * user's BrowserLink. Browsers can't set headers on a WebSocket, so the
 * bearer token comes as the second subprotocol.
 */
export async function handleBrowserLink(request: Request, env: Env) {
  if (request.headers.get("Upgrade") !== "websocket") {
    return new Response("Expected a WebSocket", { status: 426 });
  }
  const [protocol, token] = (
    request.headers.get("Sec-WebSocket-Protocol") ?? ""
  )
    .split(",")
    .map((part) => part.trim());
  const user =
    protocol === BROWSER_LINK_PROTOCOL && token
      ? await getUserFromToken(token, env)
      : null;
  if (!user) return new Response("Unauthorized", { status: 401 });
  const owner = `google:${user.id}`;
  // The link tells this owner's Assistant when the browser comes and goes.
  const forwarded = new Request(request);
  forwarded.headers.set(OWNER_HEADER, owner);
  return await env.BROWSER_LINK.getByName(owner).fetch(forwarded);
}
