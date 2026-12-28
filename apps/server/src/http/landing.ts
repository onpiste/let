import { pageUserTag } from "@runlet/shared";

import { getUserFromRequest } from "../auth/session";

/** Where apps/site builds the landing page (src/pages/landing.astro). */
const LANDING_PAGE = "/landing/";

/**
 * `/`: the app for someone signed in, the landing page (apps/site) for
 * everyone else, both from the static assets. The app's page carries the
 * user, so it opens without asking `/auth/me` first. The answer depends on
 * the session cookie, so no cache may keep it.
 */
export async function handleRoot(request: Request, env: Env) {
  const user = await getUserFromRequest(request, env);
  const page = new URL(user ? "/" : LANDING_PAGE, request.url);
  const asset = await env.ASSETS.fetch(new Request(page, request));
  const response = new Response(asset.body, asset);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Vary", "Cookie");
  if (!user) return response;
  return new HTMLRewriter()
    .on("head", {
      element: (head) => {
        head.append(pageUserTag(user), { html: true });
      }
    })
    .transform(response);
}
