import { log } from "../../log/logger";
import type { GeminiKey } from "../../tools/gemini";
import { keenableEnabled, keenableSearch } from "../../tools/keenable";
import { searchWeb } from "../../tools/web-search";
import type { ResearchJobs } from "./research-jobs";

type SearchAccess = Pick<ResearchJobs, "allow" | "count"> & {
  key(): GeminiKey | null;
};

/** Keenable is the deployment's, so its searches count towards the limit. */
const SHARED = { ownKey: false } satisfies Pick<GeminiKey, "ownKey">;

/**
 * Searches with Keenable, or with Gemini when Keenable is off, fails, finds
 * nothing or is over today's limit (which a user's own Google key is not).
 */
export async function findOnWeb(
  env: Env,
  access: SearchAccess,
  query: string
): Promise<string> {
  const key = access.key();
  if (keenableEnabled(env)) {
    try {
      access.allow("search", SHARED);
      const found = await keenableSearch(env, query);
      access.count("search", SHARED);
      if (found) return found;
    } catch (error) {
      if (!key) throw error;
      log.warn("web-search", "Keenable failed, using Gemini", {
        error: String(error)
      });
    }
    if (!key) return "The search returned nothing.";
  }
  if (!key) throw new Error("Web search isn't set up on this deployment.");
  access.allow("search", key);
  const answer = await searchWeb(env, key, query);
  access.count("search", key);
  return answer;
}
