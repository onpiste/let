import { getAgentByName, routeSubAgentRequest } from "agents";

import {
  ASSISTANT,
  AUTH_ROUTES,
  DEV_LOG_ROUTES,
  EXTENSION_ROUTE,
  EXTENSION_TICKET_PARAM,
  KNOWLEDGE_ROUTE,
  TRANSCRIBE_ROUTE
} from "@cot/shared";

import {
  handleExtensionTicket,
  verifyExtensionTicket
} from "../auth/extension";
import { extensionCors } from "../auth/extension-cors";
import { handleCallback, handleLogin, handleLogout } from "../auth/google";
import { handleToken } from "../auth/native";
import { getUserFromRequest } from "../auth/session";
import { handleTelegramWebhook } from "../integrations/telegram/webhook";
import { handleKnowledge } from "../knowledge/routes";
import { log } from "../log/logger";
import {
  handleDevHealth,
  handleDevIngest,
  handleDevStatus
} from "../log/routes";
import { jsonResponse } from "./responses";
import { handleTranscribe } from "./transcribe";

/**
 * The Worker's HTTP entry point. Static assets are served before this runs;
 * only the paths in `assets.run_worker_first` (wrangler.jsonc) reach it.
 */
export const router = {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);

    try {
      if (url.pathname === AUTH_ROUTES.login) return handleLogin(request, env);
      if (url.pathname === AUTH_ROUTES.callback) {
        return await handleCallback(request, env);
      }
      if (url.pathname === AUTH_ROUTES.token) {
        return await handleToken(request, env);
      }
      if (url.pathname === AUTH_ROUTES.extensionTicket) {
        return await handleExtensionTicket(request, env);
      }
      if (url.pathname === AUTH_ROUTES.logout) {
        if (request.method !== "POST") {
          return new Response("Method not allowed", { status: 405 });
        }
        return handleLogout(request);
      }
      if (url.pathname === DEV_LOG_ROUTES.status) return handleDevStatus();
      if (url.pathname === DEV_LOG_ROUTES.health) return handleDevHealth();
      if (url.pathname === DEV_LOG_ROUTES.ingest) {
        return await handleDevIngest(request, env);
      }
      if (url.pathname.startsWith("/messengers/telegram/")) {
        return await handleTelegramWebhook(request, env);
      }
      if (url.pathname === AUTH_ROUTES.me) {
        const user = await getUserFromRequest(request, env);
        return user
          ? jsonResponse(user)
          : jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      // The extension's own socket. A browser WebSocket cannot send an
      // Authorization header, so it presents a one-time ticket in the query.
      if (url.pathname === EXTENSION_ROUTE) {
        return await routeExtension(request, env);
      }
      if (url.pathname === `${EXTENSION_ROUTE}/summarize`) {
        return await summarizeExtensionPage(request, env);
      }

      if (url.pathname === TRANSCRIBE_ROUTE) {
        if (!(await getUserFromRequest(request, env))) {
          return new Response("Unauthorized", { status: 401 });
        }
        return await handleTranscribe(request, env);
      }

      if (
        url.pathname === KNOWLEDGE_ROUTE ||
        url.pathname.startsWith(`${KNOWLEDGE_ROUTE}/`)
      ) {
        const user = await getUserFromRequest(request, env);
        if (!user) return new Response("Unauthorized", { status: 401 });
        // The assistant's name, so uploads land in the instance its chats
        // search.
        return await handleKnowledge(request, env, `google:${user.id}`);
      }

      // The Worker, not the browser, decides which assistant instance a
      // request reaches. There is deliberately no generic /agents/* route.
      const segments = url.pathname.split("/");
      if (segments[1] === ASSISTANT.basePath) {
        const user = await getUserFromRequest(request, env);
        if (!user) return new Response("Unauthorized", { status: 401 });
        const agent = await getAgentByName(env.Assistant, `google:${user.id}`);
        // `/chat/sub/chat/<id>`: one of this user's chats, which the
        // assistant's onBeforeSubAgent checks before waking it.
        if (segments[2] === "sub") {
          if (segments[3] !== ASSISTANT.chatPath) {
            return new Response("Not found", { status: 404 });
          }
          return await routeSubAgentRequest(request, agent, {
            fromPath: `/${segments.slice(2).join("/")}`
          });
        }
        if (request.headers.get("Upgrade") === "websocket") {
          await agent.setOwner(user.email, user.name);
        }
        return agent.fetch(request);
      }
    } catch (error) {
      // Clients send X-Request-Id so their lines join this one.
      const requestId =
        request.headers.get("X-Request-Id") ??
        request.headers.get("cf-ray") ??
        undefined;
      log
        .with({ requestId })
        .error("http", `${request.method} ${url.pathname} failed`, error);
      const message =
        error instanceof Error ? error.message : "Unexpected error";
      return jsonResponse({ error: message }, { status: 500 });
    }

    return new Response("Not found", { status: 404 });
  }
} satisfies ExportedHandler<Env>;

/**
 * The extension's socket. The ticket names the account, so the Worker — not
 * the extension — chooses which `BrowserHost` the connection reaches.
 */
async function summarizeExtensionPage(request: Request, env: Env) {
  const cors = extensionCors(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: cors
    });
  }
  const user = await getUserFromRequest(request, env);
  if (!user)
    return new Response("Unauthorized", { status: 401, headers: cors });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: "Expected a JSON body" },
      { status: 400, headers: cors }
    );
  }
  if (
    typeof body !== "object" ||
    body === null ||
    !("url" in body) ||
    !("title" in body) ||
    !("text" in body) ||
    typeof body.url !== "string" ||
    typeof body.title !== "string" ||
    typeof body.text !== "string"
  ) {
    return jsonResponse(
      { error: "url, title and text are required" },
      { status: 400, headers: cors }
    );
  }

  const agent = await getAgentByName(env.Assistant, `google:${user.id}`);
  const summary = await agent.summarizePage({
    url: body.url,
    title: body.title,
    text: body.text.slice(0, 100_000)
  });
  return jsonResponse({ summary }, { headers: cors });
}

async function routeExtension(request: Request, env: Env) {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("WebSocket upgrade required", { status: 426 });
  }
  const ticket = new URL(request.url).searchParams.get(EXTENSION_TICKET_PARAM);
  const verified = ticket ? await verifyExtensionTicket(ticket, env) : null;
  if (!verified) return new Response("Unauthorized", { status: 401 });

  const agent = await getAgentByName(
    env.BROWSER_HOST,
    `google:${verified.userId}`
  );
  // Consume before the upgrade so a replay is a plain 401, not an accepted
  // socket that closes itself.
  if (!(await agent.consumeTicket(verified.jti))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const headers = new Headers(request.headers);
  // Overwrite anything the client sent: this header is the Worker's
  // statement of who this socket belongs to.
  headers.set("x-cot-user-id", verified.userId);
  return await agent.fetch(new Request(request, { headers }));
}
