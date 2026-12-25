import { isPublicUrl } from "../http/public-fetch";
import type { GeminiKey } from "../tools/gemini";
import { groundedAnswer, type GroundedAnswer } from "../tools/web-search";
import type { Candidate } from "./find";

const REDIRECT_TIMEOUT_MS = 5_000;
/** Separates a headline from its sentence in the answer. */
const SEPARATOR = "::";

function question(topic: string, now: Date) {
  return `Today is ${now.toISOString().slice(0, 10)}. Search for what is new about this topic in the last few days: ${JSON.stringify(topic)}

List up to 6 separate developments, the most recent and important first, in the language the topic is written in. One per line, and nothing else:
headline ${SEPARATOR} one sentence saying what happened and when

Leave out anything older than a week, evergreen pages and adverts. If there is nothing new, reply with an empty line.`;
}

/**
 * The answer's lines that a search result backs up, each with that page's
 * link. A line Google ties to no source is dropped: it may be made up.
 */
export function groundedStories({
  text,
  sources,
  supports
}: GroundedAnswer): Candidate[] {
  const stories: Candidate[] = [];
  for (const line of text.split("\n")) {
    const at = line.indexOf(SEPARATOR);
    if (at < 0) continue;
    const support = supports.find(
      (s) => s.text.trim() && (line.includes(s.text) || s.text.includes(line))
    );
    const source = support ? sources[support.source] : undefined;
    if (!source) continue;
    const plain = (part: string) => part.replace(/[*`]/g, "").trim();
    const title = plain(line.slice(0, at)).replace(/^(?:[-•]|\d+[.)])\s*/, "");
    const summary = plain(line.slice(at + SEPARATOR.length));
    if (!title) continue;
    stories.push({
      title,
      summary,
      url: source.uri,
      source: source.title,
      image: null,
      publishedAt: null
    });
  }
  return stories;
}

/** Google links sources through a redirect that expires; keep the page's own. */
async function withPageUrl(story: Candidate): Promise<Candidate> {
  try {
    const response = await fetch(story.url, {
      redirect: "manual",
      signal: AbortSignal.timeout(REDIRECT_TIMEOUT_MS)
    });
    void response.body?.cancel();
    const target = response.headers.get("Location");
    const url = target ? new URL(target, story.url) : null;
    return url && isPublicUrl(url) ? { ...story, url: url.href } : story;
  } catch {
    // The redirect still opens for the weeks it lives.
    return story;
  }
}

/** The latest on `topic` from the whole web, through Gemini's search. */
export async function searchLatest(env: Env, key: GeminiKey, topic: string) {
  const answer = await groundedAnswer(env, key, question(topic, new Date()));
  return Promise.all(groundedStories(answer).map(withPageUrl));
}
