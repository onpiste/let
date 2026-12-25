import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GeminiKey } from "../../tools/gemini";
import { searchWeb } from "../../tools/web-search";
import { findOnWeb } from "./web-search";

// The logger reaches `cloudflare:workers`, which only exists in workerd.
vi.mock("../../log/logger", () => ({ log: { warn: vi.fn() } }));
vi.mock("../../tools/web-search", () => ({ searchWeb: vi.fn() }));

const OWN: GeminiKey = { apiKey: "own", ownKey: true };
const fetchMock = vi.fn<typeof fetch>();

function setup({
  key = null,
  secret,
  url = "https://keenable.test",
  overLimit = false
}: {
  key?: GeminiKey | null;
  secret?: string;
  url?: string;
  overLimit?: boolean;
} = {}) {
  // Only what a search reads.
  const env = { KEENABLE_API_URL: url, KEENABLE_API_KEY: secret } as never;
  const count = vi.fn();
  const access = {
    key: () => key,
    allow: (_use: string, { ownKey }: { ownKey: boolean }) => {
      if (overLimit && !ownKey) throw new Error("limit used up");
    },
    count
  };
  return { search: () => findOnWeb(env, access, "cats"), count };
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(searchWeb).mockResolvedValue("from Gemini");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("findOnWeb", () => {
  it("searches Keenable without any key and lists the pages", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        results: [
          {
            title: "Cats",
            url: "https://a.test",
            snippet: "They purr.",
            published_at: "2026-12-01T00:00:00Z"
          },
          { url: "https://b.test" }
        ]
      })
    );
    const { search, count } = setup();
    expect(await search()).toBe(
      "[1] Cats — https://a.test\nPublished: 2026-12-01\nThey purr.\n\n[2] https://b.test — https://b.test"
    );
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://keenable.test/v1/search/public");
    expect(init?.headers).toHaveProperty("x-keenable-title");
    expect(count).toHaveBeenCalledOnce();
  });

  it("uses the deployment's Keenable key when it has one", async () => {
    fetchMock.mockResolvedValue(Response.json({ results: [] }));
    expect(await setup({ secret: "k" }).search()).toMatch(/nothing/);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("https://keenable.test/v1/search");
    expect(init?.headers).toHaveProperty("x-api-key", "k");
  });

  it("falls back to Gemini when Keenable fails", async () => {
    fetchMock.mockResolvedValue(new Response("slow down", { status: 429 }));
    const { search, count } = setup({ key: OWN });
    expect(await search()).toBe("from Gemini");
    expect(count).toHaveBeenCalledExactlyOnceWith("search", OWN);
  });

  it("reports the failure when there is no Gemini to fall back to", async () => {
    fetchMock.mockResolvedValue(new Response("slow down", { status: 429 }));
    await expect(setup().search()).rejects.toThrow("429");
  });

  it("goes on with the user's own Google key once over the limit", async () => {
    expect(await setup({ key: OWN, overLimit: true }).search()).toBe(
      "from Gemini"
    );
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(setup({ overLimit: true }).search()).rejects.toThrow("limit");
  });

  it("leaves Keenable out when it is turned off", async () => {
    expect(await setup({ key: OWN, url: "" }).search()).toBe("from Gemini");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
