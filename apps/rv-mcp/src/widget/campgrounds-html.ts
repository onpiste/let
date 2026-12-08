/**
 * The campground cards ChatGPT renders for search_rv_sites: a row of cards,
 * each with a photo carousel and a link to book on Hipcamp. Plain DOM, no
 * build step; text goes in through textContent, never innerHTML.
 *
 * Data arrives as the tool's structuredContent, through whichever bridge the
 * host offers: ChatGPT's window.openai globals, or the MCP Apps postMessage
 * protocol (ui/initialize, then ui/notifications/tool-result).
 */

const STYLE = `
:root{color-scheme:light dark;--fg:#1a1a1a;--muted:#6b6b6b;--card:#fff;--line:#e5e5e5;--accent:#2f6b3a}
@media (prefers-color-scheme:dark){:root{--fg:#f2f2f2;--muted:#a3a3a3;--card:#1f1f1f;--line:#333;--accent:#7cc48a}}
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
.price{font-weight:600}.tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
.tag{font-size:11px;padding:2px 7px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
.book{margin-top:auto;padding-top:8px}.book button{width:100%;border:0;border-radius:10px;padding:8px;background:var(--accent);color:#fff;font-weight:600;cursor:pointer}
.empty{color:var(--muted);padding:12px}`;

const SCRIPT = `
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
function carousel(photos, name) {
  const box = el("div", "pics");
  if (!photos.length) return box;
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
function card(c) {
  const node = el("div", "card");
  node.append(carousel(c.photos || [], c.name));
  const body = el("div", "body");
  body.append(el("div", "name", c.name));
  body.append(el("div", "meta", [c.location, c.distance && c.distance + " away"].filter(Boolean).join(" \\u00b7 ")));
  const price = c.total_price ? c.total_price + " total" : c.price_per_night ? c.price_per_night + " / night" : "";
  if (price) body.append(el("div", "price", price));
  if (c.recommended_percent != null) {
    body.append(el("div", "meta", "\\u2605 " + c.recommended_percent + "% recommend" + (c.reviews ? " (" + c.reviews + ")" : "")));
  }
  const tags = el("div", "tags");
  if (c.matching_sites) tags.append(el("span", "tag", c.matching_sites + " RV sites"));
  if (c.instant_book) tags.append(el("span", "tag", "Instant book"));
  body.append(tags);
  const book = el("div", "book"), btn = el("button", null, "View on Hipcamp");
  btn.onclick = () => openLink(c.url);
  book.append(btn); body.append(book); node.append(body);
  return node;
}
function sizeChanged() {
  const height = document.documentElement.scrollHeight;
  if (window.openai && window.openai.notifyIntrinsicHeight) window.openai.notifyIntrinsicHeight(height);
  post({ method: "ui/notifications/size-changed", params: { height } });
}
let shown = null;
function render(data) {
  if (!data || !Array.isArray(data.results) || data === shown) return;
  shown = data;
  root.replaceChildren();
  const near = data.searched_near ? " near " + data.searched_near : "";
  root.append(el("div", "head", data.results.length + " of " + data.total + " campgrounds" + near));
  if (!data.results.length) root.append(el("div", "empty", "No RV sites match. Try a wider radius or fewer filters."));
  const row = el("div", "row");
  data.results.forEach((c) => row.append(card(c)));
  root.append(row);
  requestAnimationFrame(sizeChanged);
}
window.addEventListener("openai:set_globals", () => render(window.openai && window.openai.toolOutput));
window.addEventListener("message", (event) => {
  if (event.source !== window.parent) return;
  const m = event.data;
  if (!m || m.jsonrpc !== "2.0") return;
  if (m.method === "ui/notifications/tool-result") render(m.params && m.params.structuredContent);
  if (m.id === 1 && m.result) post({ method: "ui/notifications/initialized" });
});
if (window.openai && window.openai.toolOutput) render(window.openai.toolOutput);
else post({ id: 1, method: "ui/initialize", params: { appInfo: { name: "rv-campsites", version: "1" }, appCapabilities: {}, protocolVersion: "2026-01-26" } });
`;

export const CAMPGROUNDS_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${STYLE}</style></head>
<body><div id="root"></div><script type="module">${SCRIPT}</script></body></html>`;
