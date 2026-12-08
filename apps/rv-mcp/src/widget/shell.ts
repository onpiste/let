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
*{box-sizing:border-box}html,body{overflow-x:hidden}body{margin:0;font:14px/1.4 system-ui,-apple-system,sans-serif;color:var(--fg);background:transparent}
.head{padding:2px 2px 8px;color:var(--muted);font-size:13px}
.rowwrap{position:relative}
.row{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;scrollbar-width:none;padding:2px 2px 4px}
.row::-webkit-scrollbar,.track::-webkit-scrollbar{display:none}
.card{flex:0 0 min(320px,86%);scroll-snap-align:start;background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}
.pics{position:relative;aspect-ratio:3/2;height:var(--pic-h,auto);overflow:hidden;background:var(--line)}
.track{position:absolute;inset:0;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;scrollbar-width:none}
.track img{flex:0 0 100%;width:100%;height:100%;object-fit:cover;display:block;scroll-snap-align:center}
.count{position:absolute;top:8px;right:8px;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font-size:12px}
.nav,.rnav{position:absolute;top:50%;transform:translateY(-50%);border:0;border-radius:50%;background:rgba(255,255,255,.92);color:#111;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.25);display:none;align-items:center;justify-content:center;padding:0}
.nav{width:30px;height:30px;font-size:18px}.prev{left:8px}.next{right:8px}
.rnav{width:36px;height:36px;font-size:22px;z-index:2}.rprev{left:6px}.rnext{right:6px}
@media (hover:hover){.pics:hover .nav:not([hidden]),.rowwrap .rnav:not([hidden]){display:flex}}
.dots{position:absolute;bottom:8px;width:100%;text-align:center;font-size:0;pointer-events:none}
.dot{display:inline-block;width:6px;height:6px;border-radius:50%;margin:0 2px;background:rgba(255,255,255,.55)}.dot.on{background:#fff}
.body{padding:8px 12px 10px;display:flex;flex-direction:column;gap:3px;flex:1}
.name{font-weight:600;font-size:15px}.meta{color:var(--muted);font-size:13px}
.price{font-weight:600}.ok{color:var(--accent);font-weight:600}.no{color:var(--bad);font-weight:600}
.tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
.tag{font-size:11px;padding:2px 7px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
.book{margin-top:auto;padding-top:6px}.book button{width:100%;border:0;border-radius:10px;padding:8px;background:var(--accent);color:#fff;font-weight:600;cursor:pointer}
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
// A swipeable track of photos: touch and trackpads scroll it natively; the
// arrows (hover devices only) and the dots follow the scroll position.
function carousel(photos, name) {
  const box = el("div", "pics");
  if (!photos || !photos.length) return box;
  const track = el("div", "track");
  photos.forEach((src, k) => {
    const img = el("img");
    img.src = src; img.alt = name + " photo " + (k + 1);
    if (k > 0) img.loading = "lazy";
    track.append(img);
  });
  box.append(track);
  if (photos.length < 2) return box;
  const dots = el("div", "dots"), count = el("div", "count");
  photos.forEach(() => dots.append(el("span", "dot")));
  const prev = el("button", "nav prev", "\u2039"), next = el("button", "nav next", "\u203a");
  prev.setAttribute("aria-label", "Previous photo"); next.setAttribute("aria-label", "Next photo");
  const at = () => Math.round(track.scrollLeft / (track.clientWidth || 1));
  const go = (k) => track.scrollTo({ left: k * track.clientWidth });
  const sync = () => {
    const i = Math.min(photos.length - 1, Math.max(0, at()));
    [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i));
    count.textContent = (i + 1) + " / " + photos.length;
    prev.hidden = i === 0; next.hidden = i === photos.length - 1;
  };
  prev.onclick = () => go(at() - 1);
  next.onclick = () => go(at() + 1);
  track.addEventListener("scroll", sync, { passive: true });
  box.append(prev, next, dots, count);
  sync();
  return box;
}
// The row of cards, scrolled by swipe or trackpad; no scrollbar. Hover
// devices get edge arrows that move one card at a time.
function cardRow(cards) {
  const wrap = el("div", "rowwrap"), row = el("div", "row");
  cards.forEach((c) => row.append(c));
  const prev = el("button", "rnav rprev", "\u2039"), next = el("button", "rnav rnext", "\u203a");
  prev.setAttribute("aria-label", "Previous"); next.setAttribute("aria-label", "Next");
  const step = () => (row.firstElementChild ? row.firstElementChild.getBoundingClientRect().width + 12 : row.clientWidth);
  prev.onclick = () => row.scrollBy({ left: -step() });
  next.onclick = () => row.scrollBy({ left: step() });
  const sync = () => {
    prev.hidden = row.scrollLeft <= 2;
    next.hidden = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
  };
  row.addEventListener("scroll", sync, { passive: true });
  wrap.append(row, prev, next);
  requestAnimationFrame(sync);
  return wrap;
}
`;

const BRIDGE = `
let lastHeight = 0;
// Shrink the photos until the cards fit the height the host allows
// (ChatGPT's inline frame), so the frame never scrolls.
const PIC_MIN = 140;
function fit() {
  const max = window.openai && window.openai.maxHeight;
  const pic = document.querySelector(".pics");
  if (!max || !pic) return;
  const over = document.documentElement.scrollHeight - max;
  const h = pic.getBoundingClientRect().height;
  if (over > 0 && h > PIC_MIN) {
    document.documentElement.style.setProperty("--pic-h", Math.max(PIC_MIN, Math.floor(h - over)) + "px");
  } else if (over < -24 && document.documentElement.style.getPropertyValue("--pic-h")) {
    // More room now (e.g. the host grew): give the photos their natural size back.
    document.documentElement.style.removeProperty("--pic-h");
    if (document.documentElement.scrollHeight > max) fit();
  }
}
function sizeChanged() {
  fit();
  const height = document.documentElement.scrollHeight;
  // Hosts answer a height report by updating their globals; reporting an
  // unchanged height would loop.
  if (height === lastHeight) return;
  lastHeight = height;
  if (window.openai && window.openai.notifyIntrinsicHeight) window.openai.notifyIntrinsicHeight(height);
  post({ method: "ui/notifications/size-changed", params: { height } });
}
// ChatGPT re-sends its globals (the result included) as new objects on every
// change, often many times a second. Render only when the content changed,
// or every update resets the carousels to their first photo.
let shownKey = "", layoutReported = false;
// Photo lists come in the result's _meta (hidden from the model), keyed by
// item id; items carry one cover photo for hosts that drop _meta.
let photoMeta = {};
function photosOf(item) {
  return photoMeta[item.id] || item.photos || (item.photo ? [item.photo] : []);
}
function show(data, meta) {
  if (!data) return;
  const photos = (meta && meta.photos) || photoMeta;
  const key = JSON.stringify([data, photos]);
  if (key === shownKey) return;
  photoMeta = photos;
  root.replaceChildren();
  if (render(data) === false) { beacon("unrenderable", { keys: Object.keys(data).slice(0, 10) }); return; }
  shownKey = key;
  beacon("rendered", { cards: root.querySelectorAll(".card").length });
  // Report the settled layout once: whether the host's frame would scroll.
  if (!layoutReported) {
    layoutReported = true;
    setTimeout(() => {
      const d = document.documentElement, pic = document.querySelector(".pics");
      beacon("layout", {
        frame: [innerWidth, innerHeight],
        maxHeight: (window.openai && window.openai.maxHeight) || null,
        content: [d.scrollWidth, d.scrollHeight],
        scrollsX: d.scrollWidth > d.clientWidth,
        scrollsY: d.scrollHeight > innerHeight + 1,
        pic: pic ? Math.round(pic.getBoundingClientRect().height) : null
      });
    }, 1500);
  }
  requestAnimationFrame(sizeChanged);
}
const INIT_ID = "rv-init";
window.addEventListener("openai:set_globals", () => {
  requestAnimationFrame(sizeChanged);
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
