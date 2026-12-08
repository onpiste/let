/**
 * What every rv-mcp widget shares: styles, DOM helpers, the photo carousel
 * and the bridge to the host. Plain DOM, no build step; text goes in
 * through textContent, never innerHTML.
 *
 * Data arrives as the tool's structuredContent, through whichever bridge the
 * host offers: ChatGPT's window.openai globals, or the MCP Apps postMessage
 * protocol (ui/initialize, then ui/notifications/tool-result). Each page
 * defines `render(data)`, returning false for data it can't show.
 */

const STYLE = `
:root{color-scheme:light dark;--fg:#1a1a1a;--muted:#6b6b6b;--card:#fff;--line:#e5e5e5;--accent:#2f6b3a;--bad:#b3261e}
@media (prefers-color-scheme:dark){:root{--fg:#f2f2f2;--muted:#a3a3a3;--card:#1f1f1f;--line:#333;--accent:#7cc48a;--bad:#f2b8b5}}
*{box-sizing:border-box}body{margin:0;font:14px/1.4 system-ui,-apple-system,sans-serif;color:var(--fg);background:transparent}
.head{padding:4px 2px 10px;color:var(--muted);font-size:13px}
.row{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px}
.card{flex:0 0 260px;scroll-snap-align:start;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;display:flex;flex-direction:column}
.pics{position:relative;height:195px;overflow:hidden;background:var(--line)}
.pics img{width:100%;height:100%;object-fit:cover;display:block}
.nav{position:absolute;top:50%;transform:translateY(-50%);border:0;border-radius:50%;width:28px;height:28px;background:rgba(255,255,255,.85);color:#111;cursor:pointer;font-size:16px}
.prev{left:6px}.next{right:6px}
.dots{position:absolute;bottom:6px;width:100%;text-align:center;font-size:0}
.dot{display:inline-block;width:6px;height:6px;border-radius:50%;margin:0 2px;background:rgba(255,255,255,.55)}.dot.on{background:#fff}
.body{padding:10px 12px 12px;display:flex;flex-direction:column;gap:4px;flex:1}
.name{font-weight:600;font-size:15px}.meta{color:var(--muted);font-size:13px}
.price{font-weight:600}.ok{color:var(--accent);font-weight:600}.no{color:var(--bad);font-weight:600}
.tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
.tag{font-size:11px;padding:2px 7px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
.book{margin-top:auto;padding-top:8px}.book button{width:100%;border:0;border-radius:10px;padding:8px;background:var(--accent);color:#fff;font-weight:600;cursor:pointer}
.empty{color:var(--muted);padding:12px}`;

/**
 * Lifecycle beacons to this server's /widget-log, so Workers Logs shows how
 * far a widget got inside the host (loaded, handshake, data, rendered,
 * errors). Event names and counts only, never chat or result content. Sent
 * as image requests: the CSP's resourceDomains already allows this origin.
 */
const TELEMETRY = `
const T0 = Date.now(), SID = Math.random().toString(36).slice(2, 10);
let beacons = 0;
function beacon(event, detail) {
  if (++beacons > 40) return;
  const d = JSON.stringify({ sid: SID, widget: WIDGET_KIND, event, ms: Date.now() - T0, ...detail });
  new Image().src = LOG_URL + "?d=" + encodeURIComponent(d.slice(0, 1500));
}
window.addEventListener("error", (e) => beacon("error", { message: String(e.message).slice(0, 200), line: e.lineno }));
window.addEventListener("unhandledrejection", (e) => beacon("rejection", { message: String(e.reason).slice(0, 200) }));
beacon("boot", {
  openai: window.openai ? Object.keys(window.openai).filter((k) => typeof window.openai[k] !== "function").slice(0, 30) : null,
  hasToolOutput: Boolean(window.openai && window.openai.toolOutput),
  inFrame: window.parent !== window
});
`;

const HELPERS = `
const root = document.getElementById("root");
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function post(msg) { window.parent.postMessage({ jsonrpc: "2.0", ...msg }, "*"); }
function openLink(href) {
  if (window.openai && window.openai.openExternal) window.openai.openExternal({ href });
  else { post({ id: Date.now(), method: "ui/open-link", params: { url: href } }); }
}
function bookButton(label, href) {
  const book = el("div", "book"), btn = el("button", null, label);
  btn.onclick = () => openLink(href);
  book.append(btn);
  return book;
}
function carousel(photos, name) {
  const box = el("div", "pics");
  if (!photos || !photos.length) return box;
  let i = 0;
  const img = el("img");
  img.alt = name; img.loading = "lazy";
  const dots = el("div", "dots");
  const show = () => {
    img.src = photos[i];
    [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i));
  };
  box.append(img);
  if (photos.length > 1) {
    photos.forEach(() => dots.append(el("span", "dot")));
    const prev = el("button", "nav prev", "\\u2039"), next = el("button", "nav next", "\\u203a");
    prev.onclick = () => { i = (i + photos.length - 1) % photos.length; show(); };
    next.onclick = () => { i = (i + 1) % photos.length; show(); };
    box.append(prev, next, dots);
  }
  show();
  return box;
}
`;

const BRIDGE = `
function sizeChanged() {
  const height = document.documentElement.scrollHeight;
  if (window.openai && window.openai.notifyIntrinsicHeight) window.openai.notifyIntrinsicHeight(height);
  post({ method: "ui/notifications/size-changed", params: { height } });
}
let shown = null;
// Photo lists come in the result's _meta (hidden from the model), keyed by
// item id; items carry one cover photo for hosts that drop _meta.
let photoMeta = {};
function photosOf(item) {
  return photoMeta[item.id] || item.photos || (item.photo ? [item.photo] : []);
}
function show(data, meta) {
  if (meta && meta.photos && meta.photos !== photoMeta) { photoMeta = meta.photos; shown = null; }
  if (!data || data === shown) return;
  root.replaceChildren();
  if (render(data) === false) { beacon("unrenderable", { keys: Object.keys(data).slice(0, 10) }); return; }
  shown = data;
  beacon("rendered", { cards: root.querySelectorAll(".card").length });
  requestAnimationFrame(sizeChanged);
}
const INIT_ID = "rv-init";
window.addEventListener("openai:set_globals", () => {
  beacon("set_globals", { hasToolOutput: Boolean(window.openai && window.openai.toolOutput) });
  show(window.openai && window.openai.toolOutput, window.openai && window.openai.toolResponseMetadata);
});
window.addEventListener("message", (event) => {
  if (event.source !== window.parent) return;
  const m = event.data;
  if (!m || m.jsonrpc !== "2.0") return;
  beacon("host", { method: m.method || null, id: m.id == null ? null : String(m.id), error: m.error ? String(m.error.message).slice(0, 120) : undefined });
  if (m.id === INIT_ID && "result" in m) { post({ method: "ui/notifications/initialized", params: {} }); return; }
  if (m.method === "ui/notifications/tool-result") show(m.params && m.params.structuredContent, m.params && m.params._meta);
  // The host waits for an answer to every request it sends (teardown, ping…).
  if (m.method && m.id != null) {
    const known = m.method === "ui/resource-teardown" || m.method === "ping";
    post(known ? { id: m.id, result: {} } : { id: m.id, error: { code: -32601, message: "Method not found" } });
  }
});
show(window.openai && window.openai.toolOutput, window.openai && window.openai.toolResponseMetadata);
// Always complete the MCP Apps handshake: hosts send the tool result only to
// an initialized view, and ChatGPT may wait for it even with window.openai.
post({ id: INIT_ID, method: "ui/initialize", params: { appInfo: { name: "rv-campsites", version: "1" }, appCapabilities: {}, protocolVersion: "2026-01-26" } });
`;

/**
 * A complete widget page around `renderScript`, which defines render(data).
 * `logUrl` is where its lifecycle beacons go; `kind` names it in the logs.
 */
export function widgetPage(
  renderScript: string,
  kind: string,
  logUrl: string
): string {
  const constants = `const WIDGET_KIND = ${JSON.stringify(kind)}, LOG_URL = ${JSON.stringify(logUrl)};`;
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${STYLE}</style></head>
<body><div id="root"></div><script type="module">${constants}${TELEMETRY}${HELPERS}${renderScript}${BRIDGE}</script></body></html>`;
}
