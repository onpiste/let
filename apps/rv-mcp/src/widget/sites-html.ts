import { widgetPage } from "./shell";

/**
 * The site cards for get_rv_sites: one card per RV site with its photos, the
 * longest rig it takes, hookups, road, and (with dates) whether it is free
 * and the total with fees.
 */
const RENDER = `
const ROADS = { two_wheel_drive: "2WD road", four_wheel_drive_recommended: "4WD recommended", four_wheel_drive_required: "4WD required" };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function card(s, url) {
  const node = el("div", "card");
  node.append(carousel(photosOf(s), s.name));
  const body = el("div", "body");
  body.append(el("div", "name", s.name));
  body.append(el("div", "meta", "Fits rigs up to " + s.max_rig_length));
  if (s.available === true) body.append(el("div", "ok", "Available" + (s.sites_left ? " \\u00b7 " + s.sites_left + " left" : "")));
  if (s.available === false) body.append(el("div", "no", "Not available for these dates"));
  const price = s.total_with_fees ? s.total_with_fees + " total with fees" : s.price_per_night ? s.price_per_night + " / night" : "";
  if (price) body.append(el("div", "price", price));
  const tags = el("div", "tags");
  const hookups = s.hookups || [];
  tags.append(el("span", "tag", hookups.length === 3 ? "Full hookups" : hookups.length ? hookups.map(cap).join(" + ") : "No hookups listed"));
  if (ROADS[s.road]) tags.append(el("span", "tag", ROADS[s.road]));
  if (s.min_nights > 1) tags.append(el("span", "tag", s.min_nights + "-night minimum"));
  if (s.instant_book) tags.append(el("span", "tag", "Instant book"));
  body.append(tags, bookButton("Book on Hipcamp", url));
  node.append(body);
  return node;
}
function render(data) {
  if (!Array.isArray(data.sites)) return false;
  const free = data.sites.filter((s) => s.available === true).length;
  const dated = data.sites.some((s) => s.available !== undefined);
  root.append(el("div", "head", data.sites.length + " RV sites" + (dated ? ", " + free + " available" : "")));
  if (!data.sites.length) root.append(el("div", "empty", "No RV sites here match. Try fewer filters."));
  const row = el("div", "row");
  data.sites.forEach((s) => row.append(card(s, data.url)));
  root.append(row);
}
`;

export function sitesHtml(logUrl: string): string {
  return widgetPage(RENDER, "rv-sites", logUrl);
}
