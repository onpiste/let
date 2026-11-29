import { AuthGuard } from "../auth/authGuard";
import { COT_LLM_BASE_URL } from "../constants";

/** What a call is for; each gets its own sampling settings. */
export type CotModelRole = "planner" | "navigator" | "summary" | "scraper";

const PARAMETERS: Record<CotModelRole, { temperature: number; topP: number }> =
  {
    planner: { temperature: 0.7, topP: 0.9 },
    navigator: { temperature: 0.3, topP: 0.85 },
    summary: { temperature: 0.5, topP: 0.8 },
    scraper: { temperature: 0.2, topP: 0.8 }
  };

/** Sent as `model`; Cot ignores it and runs the user's own model. */
export const COT_MODEL_NAME = "cot";

export type CotModelConfig = {
  baseURL: string;
  /** The Cot bearer token; the OpenAI SDK sends it as Authorization. */
  apiKey: string;
  model: string;
  temperature: number;
  topP: number;
};

/**
 * Every LLM call goes to the signed-in user's Cot model (Settings → Model
 * in Cot), through its OpenAI-compatible route. Throws
 * AuthenticationRequiredError when the user isn't signed in.
 */
export async function cotModelConfig(
  role: CotModelRole
): Promise<CotModelConfig> {
  return {
    baseURL: COT_LLM_BASE_URL,
    apiKey: await AuthGuard.requireAuth(),
    model: COT_MODEL_NAME,
    ...PARAMETERS[role]
  };
}
