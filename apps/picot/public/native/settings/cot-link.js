import { t } from "../../i18n.js";

// Settings > Cot. Mirrors apps/desktop/src/renderer (status, account, access,
// tunnel and activity cards) for the Cot link sidecar the Rust host runs.
// The Host endpoints are trusted-desktop-only; nothing here is reachable from
// a paired phone or from a tool call.

const POLL_MS = 2000;
const ACTIVITY_SHOWN = 20;

function el(tag, { className, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attrs ?? {})) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

function button(label, onClick, variant = "secondary") {
  const node = el("button", {
    className: `ui-button ui-button--${variant}`,
    text: label,
    attrs: { type: "button" },
  });
  node.addEventListener("click", onClick);
  return node;
}

/** One line saying where the link stands, for the status row. */
export function describeLink(state) {
  if (!state || state.available === false) {
    return { text: state?.error || t("settings.cot.unavailable"), tone: "error" };
  }
  if (state.needsSignIn) return { text: t("settings.cot.signInNeeded"), tone: "warn" };
  if (state.link?.status === "registered") return { text: t("settings.cot.connected"), tone: "ok" };
  if (state.link?.status === "error") {
    return { text: t("settings.cot.linkError", { error: state.link.error }), tone: "error" };
  }
  if (state.tunnel?.status === "error") {
    return { text: t("settings.cot.tunnelError", { error: state.tunnel.error }), tone: "error" };
  }
  if (state.tunnel?.status === "up") return { text: t("settings.cot.registering"), tone: "warn" };
  return { text: t("settings.cot.starting"), tone: "warn" };
}

async function pickFolder() {
  const invoke = globalThis.__TAURI__?.core?.invoke;
  if (!invoke) return null;
  const picked = await invoke("plugin:dialog|open", { options: { directory: true } });
  return typeof picked === "string" ? picked : null;
}

export function setupCotLinkPanel({
  fetchImpl = globalThis.fetch,
  pickFolderImpl = pickFolder,
} = {}) {
  const root = document.getElementById("cot-link-panel");
  if (!root) return { load: async () => {}, stop: () => {} };

  let state = null;
  let timer = null;
  let busy = false;
  let message = { text: "", isError: false };

  async function request(path, init) {
    const response = await fetchImpl(path, { cache: "no-store", ...init });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(body?.error?.message || t("settings.cot.unavailable"));
    }
    return body;
  }

  async function refresh() {
    try {
      state = await request("/v2/cot-link");
    } catch (error) {
      state = { available: false, error: String(error.message || error) };
    }
    render();
  }

  async function run(method, params, done) {
    if (busy) return;
    busy = true;
    message = { text: "", isError: false };
    render();
    try {
      const body = await request(`/v2/cot-link/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(params ?? null),
      });
      if (body.state) state = body.state;
      if (done) message = { text: done(body.result), isError: false };
    } catch (error) {
      message = { text: String(error.message || error), isError: true };
    } finally {
      busy = false;
      render();
    }
  }

  function statusSection() {
    const { text, tone } = describeLink(state);
    return el("div", { className: "settings-section" }, [
      el("div", { className: "settings-section-title", text: t("settings.cot.title") }),
      el("p", { className: "settings-help", text: t("settings.cot.help") }),
      el("div", { className: "settings-row" }, [
        el("span", { className: "settings-label", text: t("settings.cot.status") }),
        el("span", { className: `cot-link-status cot-link-status--${tone}`, text }),
      ]),
    ]);
  }

  function accountSection() {
    const signedIn = state.user && !state.needsSignIn;
    const origin = el("input", {
      className: "ui-input cot-link-origin",
      attrs: { type: "url", value: state.origin ?? "", "aria-label": t("settings.cot.address") },
    });
    const account = signedIn
      ? [
          el("span", { className: "settings-label settings-label-stack" }, [
            el("span", {
              className: "settings-label-main",
              text: state.user.name || state.user.email,
            }),
            el("span", { className: "settings-label-sub", text: state.user.email ?? "" }),
          ]),
          button(t("settings.cot.signOut"), () => void run("signOut")),
        ]
      : [
          el("span", { className: "settings-label", text: t("settings.cot.notSignedIn") }),
          button(t("settings.cot.signIn"), () => void run("signIn"), "primary"),
        ];
    return el("div", { className: "settings-section" }, [
      el("div", { className: "settings-section-title", text: t("settings.cot.account") }),
      el("div", { className: "settings-row cot-link-row" }, [
        el("span", { className: "settings-label", text: t("settings.cot.address") }),
        el("span", { className: "cot-link-actions" }, [
          origin,
          button(
            t("settings.cot.save"),
            () => void run("setOrigin", { origin: origin.value }, () => t("settings.cot.saved")),
          ),
        ]),
      ]),
      el("div", { className: "settings-row cot-link-row" }, account),
    ]);
  }

  /** An on/off switch for one boolean policy field. */
  function policyToggle(field) {
    const on = Boolean(state.policy?.[field]);
    const toggle = el("button", {
      className: `settings-toggle${on ? " on" : ""}`,
      attrs: { type: "button", "aria-pressed": String(on), "data-policy": field },
    });
    toggle.addEventListener("click", () => void run("setPolicy", { [field]: !on }));
    return toggle;
  }

  function accessSection() {
    const roots = state.policy?.roots ?? [];
    const list = el(
      "ul",
      { className: "cot-link-roots" },
      roots.map((root) =>
        el("li", {}, [
          el("code", { text: root }),
          roots.length > 1
            ? button(
                t("settings.cot.remove"),
                () => void run("setPolicy", { roots: roots.filter((r) => r !== root) }),
              )
            : el("span"),
        ]),
      ),
    );
    const shell = policyToggle("allowShell");
    const picot = state.picotControl
      ? el("div", { className: "settings-row" }, [
          el("span", { className: "settings-label settings-label-stack" }, [
            el("span", { className: "settings-label-main", text: t("settings.cot.allowPicot") }),
            el("span", { className: "settings-label-sub", text: t("settings.cot.allowPicotHelp") }),
          ]),
          policyToggle("allowPicot"),
        ])
      : el("span");
    return el("div", { className: "settings-section" }, [
      el("div", { className: "settings-section-title", text: t("settings.cot.access") }),
      el("p", { className: "settings-help", text: t("settings.cot.foldersHelp") }),
      list,
      button(t("settings.cot.addFolder"), async () => {
        const folder = await pickFolderImpl();
        if (folder && !roots.includes(folder)) void run("setPolicy", { roots: [...roots, folder] });
      }),
      el("div", { className: "settings-row" }, [
        el("span", { className: "settings-label settings-label-stack" }, [
          el("span", { className: "settings-label-main", text: t("settings.cot.allowShell") }),
          el("span", { className: "settings-label-sub", text: t("settings.cot.allowShellHelp") }),
        ]),
        shell,
      ]),
      picot,
      el("div", { className: "settings-row cot-link-row" }, [
        el("span", { className: "settings-label settings-label-stack" }, [
          el("span", { className: "settings-label-main", text: t("settings.cot.secret") }),
          el("span", { className: "settings-label-sub", text: t("settings.cot.secretHelp") }),
        ]),
        el("span", { className: "cot-link-actions" }, [
          button(
            t("settings.cot.copyUrl"),
            () =>
              void run("mcpUrl", null, (url) => {
                if (!url) return t("settings.cot.noUrl");
                void navigator.clipboard?.writeText(url);
                return t("settings.cot.copied");
              }),
          ),
          button(
            t("settings.cot.rotate"),
            () => void run("rotateSecret", null, () => t("settings.cot.rotated")),
          ),
        ]),
      ]),
    ]);
  }

  function activitySection() {
    const entries = (state.activity ?? []).slice(0, ACTIVITY_SHOWN);
    const items = entries.length
      ? entries.map((entry) =>
          el("li", { className: entry.ok ? "" : "cot-link-activity--failed" }, [
            el("time", { text: new Date(entry.time).toLocaleTimeString() }),
            el("code", { text: entry.tool }),
            el("span", { text: entry.summary }),
          ]),
        )
      : [el("li", { className: "settings-help", text: t("settings.cot.noActivity") })];
    return el("div", { className: "settings-section" }, [
      el("div", { className: "settings-section-title", text: t("settings.cot.activity") }),
      el("ul", { className: "cot-link-activity" }, items),
    ]);
  }

  function render() {
    const sections = [statusSection()];
    if (state && state.available !== false) {
      sections.push(accountSection(), accessSection(), activitySection());
    }
    const status = el("p", {
      className: `settings-save-status${message.isError ? " cot-link-status--error" : ""}`,
      text: busy ? t("settings.cot.working") : message.text,
      attrs: { role: "status", "aria-live": "polite" },
    });
    // Keep a half-typed address across the poll's re-render.
    const typing = root.querySelector(".cot-link-origin:focus");
    const draft = typing?.value;
    root.replaceChildren(...sections, status);
    if (typing) {
      const input = root.querySelector(".cot-link-origin");
      if (input) {
        input.value = draft;
        input.focus();
      }
    }
  }

  return {
    load: async () => {
      await refresh();
      if (!timer) timer = setInterval(() => void refresh(), POLL_MS);
    },
    stop: () => {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
