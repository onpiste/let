import type { User } from "./user";

/** The element of the web app's page that holds the signed-in user. */
export const PAGE_USER_ID = "runlet-user";

/**
 * The signed-in user as a tag the server adds to the web app's page, so the
 * app opens at once instead of waiting for `/auth/me`. `<` is escaped: a
 * name can't close the tag and add markup of its own.
 */
export function pageUserTag(user: User) {
  const json = JSON.stringify(user).replaceAll("<", "\\u003c");
  return `<script type="application/json" id="${PAGE_USER_ID}">${json}</script>`;
}
