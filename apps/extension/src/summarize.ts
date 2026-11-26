/** Reads the active page and asks Cot for the summary card's markdown. */

import { readPage } from "./browser";
import { getConfig } from "./config";
import { isRecord } from "./protocol";

export async function summarizePage() {
  const page = await readPage();
  const { origin, session } = await getConfig();
  if (!session) throw new Error("Sign in with your Cot account first.");

  const response = await fetch(`${origin}/extension/summarize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(page)
  });
  const body: unknown = await response.json();
  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.error === "string"
        ? body.error
        : `Summary failed (${response.status}).`;
    throw new Error(message);
  }
  if (!isRecord(body) || typeof body.summary !== "string") {
    throw new Error("The summary response was malformed.");
  }
  return { page, summary: body.summary };
}
