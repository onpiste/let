import { widgetPage } from "./shell";

/**
 * The campground cards for search_rv_sites: a row of cards, each with a
 * photo carousel, price, rating and a link to book on Hipcamp.
 */
const RENDER = `
function card(c) {
  const node = el("div", "card");
  node.append(carousel(photosOf(c), c.name));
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
  body.append(tags, bookButton("View on Hipcamp", c.url));
  node.append(body);
  return node;
}
function render(data) {
  if (!Array.isArray(data.results)) return false;
  const near = data.searched_near ? " near " + data.searched_near : "";
  root.append(el("div", "head", data.results.length + " of " + data.total + " campgrounds" + near));
  if (!data.results.length) root.append(el("div", "empty", "No RV sites match. Try a wider radius or fewer filters."));
  const row = el("div", "row");
  data.results.forEach((c) => row.append(card(c)));
  root.append(row);
}
`;

export function campgroundsHtml(logUrl: string): string {
  return widgetPage(RENDER, "campgrounds", logUrl);
}
