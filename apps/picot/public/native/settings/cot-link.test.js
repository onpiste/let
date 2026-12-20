import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "../../i18n.js";
import { describeLink, setupCotLinkPanel } from "./cot-link.js";

const linked = {
  available: true,
  origin: "https://cot.example",
  user: { id: "1", email: "me@example.com", name: "Me", picture: null },
  needsSignIn: false,
  tunnel: { status: "up", url: "https://x.trycloudflare.com" },
  link: { status: "registered" },
  policy: { roots: ["/Users/me", "/Users/me/code"], allowShell: true },
  activity: [{ time: 0, tool: "list_dir", summary: '{"path":"~"}', ok: true }],
};

function respond(body, ok = true) {
  return { ok, json: async () => body };
}

// Tests run without a loaded locale, so t() returns the key itself.
function clickButton(key) {
  const target = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === key || b.textContent === t(key),
  );
  if (!target) throw new Error(`No button ${label}`);
  target.click();
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("Settings > Cot", () => {
  let panel;

  beforeEach(() => {
    document.body.innerHTML = '<div id="cot-link-panel"></div>';
  });

  afterEach(() => panel?.stop());

  it("describes each link state in one line", () => {
    expect(describeLink({ available: false, error: "no binary" })).toEqual({
      text: "no binary",
      tone: "error",
    });
    expect(describeLink({ ...linked, needsSignIn: true }).tone).toBe("warn");
    expect(describeLink(linked).tone).toBe("ok");
    expect(describeLink({ ...linked, link: { status: "error", error: "boom" } }).tone).toBe(
      "error",
    );
  });

  it("shows only the status when the sidecar is not running", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(respond({ available: false, error: "not built" }));
    panel = setupCotLinkPanel({ fetchImpl });
    await panel.load();
    expect(fetchImpl).toHaveBeenCalledWith("/v2/cot-link", { cache: "no-store" });
    expect(document.body.textContent).toContain("not built");
    expect(document.querySelector(".cot-link-roots")).toBeNull();
  });

  it("renders the account, folders and activity, and posts policy changes", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(respond(linked))
      .mockResolvedValue(
        respond({
          result: null,
          state: { ...linked, policy: { ...linked.policy, allowShell: false } },
        }),
      );
    panel = setupCotLinkPanel({ fetchImpl });
    await panel.load();

    expect(document.body.textContent).toContain("me@example.com");
    expect(document.body.textContent).toContain("/Users/me/code");
    expect(document.body.textContent).toContain("list_dir");

    expect(document.querySelector('[data-policy="allowPicot"]')).toBeNull();
    document.querySelector('[data-policy="allowShell"]').click();
    await settle();
    expect(fetchImpl).toHaveBeenLastCalledWith("/v2/cot-link/setPolicy", {
      cache: "no-store",
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ allowShell: false }),
    });
    expect(document.querySelector('[data-policy="allowShell"]').classList.contains("on")).toBe(
      false,
    );
  });

  it("offers the Picot control switch when the host is Picot", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        respond({ ...linked, picotControl: true, policy: { ...linked.policy, allowPicot: true } }),
      )
      .mockResolvedValue(respond({ result: null }));
    panel = setupCotLinkPanel({ fetchImpl });
    await panel.load();
    document.querySelector('[data-policy="allowPicot"]').click();
    await settle();
    const [, init] = fetchImpl.mock.calls.at(-1);
    expect(JSON.parse(init.body)).toEqual({ allowPicot: false });
  });

  it("adds a picked folder and shows a refused command as an error", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(respond(linked))
      .mockResolvedValue(respond({ error: { message: "bad folder" } }, false));
    panel = setupCotLinkPanel({ fetchImpl, pickFolderImpl: async () => "/Volumes/data" });
    await panel.load();

    clickButton("settings.cot.addFolder");
    await settle();
    await settle();
    const [, init] = fetchImpl.mock.calls.at(-1);
    expect(JSON.parse(init.body)).toEqual({ roots: [...linked.policy.roots, "/Volumes/data"] });
    expect(document.querySelector(".cot-link-status--error")?.textContent).toBe("bad folder");
  });
});
