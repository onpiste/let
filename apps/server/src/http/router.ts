import { getAgentByName, routeSubAgentRequest } from "agents";

import {
  ACCOUNT_EXPORT_PATH,
  ASSISTANT,
  AUTH_ROUTES,
  BROWSER_LINK_ROUTE,
  CHATS_EXPORT_PATH,
  chatsExportFileName,
  DEV_LOG_ROUTES,
  exportFileName,
  KNOWLEDGE_ROUTE,
  LINK_PREVIEW_ROUTE,
  LLM_CHAT_COMPLETIONS_ROUTE,
  TRANSCRIBE_ROUTE
} from "@runlet/shared";

import { handleCallback, handleLogin, handleLogout } from "../auth/google";
import { handleToken } from "../auth/native";
import { createSocketTicket, getUserFromRequest } from "../auth/session";
import { handleBrowserLink } from "../browser-link/route";
import { handleTelegramWebhook } from "../integrations/telegram/webhook";
import { handleKnowledge } from "../knowledge/routes";
import { handleChatCompletions } from "../llm/route";
import { log } from "../log/logger";
import {
  handleDevHealth,
  handleDevIngest,
  handleDevStatus
} from "../log/routes";
import { BUILT_ASSETS_PATH, handleBuiltAsset } from "./built-assets";
import { handleRoot } from "./landing";
import { handleLinkPreview } from "./link-preview";
import { downloadResponse, jsonResponse } from "./responses";
import { handleTranscribe } from "./transcribe";

/**
 * The Worker's HTTP entry point. Static assets are served before this runs;
 * only the paths in `assets.run_worker_first` (wrangler.jsonc) reach it.
 */
export const router = {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);

    try {
      if (url.pathname === "/") return await handleRoot(request, env);
      if (url.pathname.startsWith(BUILT_ASSETS_PATH)) {
        return await handleBuiltAsset(request, env);
      }
      if (url.pathname === AUTH_ROUTES.login) return handleLogin(request, env);
      if (url.pathname === AUTH_ROUTES.callback) {
        return await handleCallback(request, env);
      }
      if (url.pathname === AUTH_ROUTES.token) {
        return await handleToken(request, env);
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
      if (url.pathname === AUTH_ROUTES.ticket) {
        if (request.method !== "POST") {
          return new Response("Method not allowed", { status: 405 });
        }
        const user = await getUserFromRequest(request, env);
        return user
          ? jsonResponse(await createSocketTicket(user, env))
          : jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }
      if (url.pathname === AUTH_ROUTES.me) {
        const user = await getUserFromRequest(request, env);
        return user
          ? jsonResponse(user)
          : jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      if (url.pathname === TRANSCRIBE_ROUTE) {
        if (!(await getUserFromRequest(request, env))) {
          return new Response("Unauthorized", { status: 401 });
        }
        return await handleTranscribe(request, env);
      }

      if (url.pathname === LINK_PREVIEW_ROUTE) {
        if (!(await getUserFromRequest(request, env))) {
          return new Response("Unauthorized", { status: 401 });
        }
        return await handleLinkPreview(request);
      }

      if (url.pathname === BROWSER_LINK_ROUTE) {
        return await handleBrowserLink(request, env);
      }
      if (url.pathname === LLM_CHAT_COMPLETIONS_ROUTE) {
        const user = await getUserFromRequest(request, env);
        if (!user) {
          return jsonResponse(
            { error: { message: "Unauthorized", type: "auth_error" } },
            { status: 401 }
          );
        }
        const agent = await getAgentByName(env.Assistant, `google:${user.id}`);
        const settings = await agent.modelSettings();
        return await handleChatCompletions(request, settings, env);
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
        if (url.pathname === ACCOUNT_EXPORT_PATH) {
          return downloadResponse(
            await agent.exportData("account"),
            exportFileName(new Date()),
            "application/json"
          );
        }
        if (url.pathname === CHATS_EXPORT_PATH) {
          return downloadResponse(
            await agent.exportData("chats"),
            chatsExportFileName(new Date()),
            "text/markdown"
          );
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
