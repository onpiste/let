# Feed

The Feed tab: recent stories on the topics a user follows, found and picked
by their assistant in the background. State lives in the user's `Assistant`
(`feed_items` table, `feed` setting); `agents/think/assistant-feed.ts` holds
the callables and the schedule callback.

- **When** (`feed.ts`). One refresh is planned at a time, six hours after the
  last. If a chat is answering or was written in during the last ten minutes
  it tries again a quarter of an hour later, for up to three hours. Following
  a new topic or pressing Refresh runs it at once. After a week in which
  nobody opened the feed it stops, until someone does.
- **Where from** (`find.ts`). Gemini's grounded search for each topic
  (`web.ts`), and the RSS search in `FEED_NEWS_URL` (`rss.ts`) when there is
  no Gemini key, it fails or it finds nothing. On the deployment's key a
  planned refresh only uses the first half of `DAILY_SEARCH_LIMIT`, so chats
  keep the rest.
- **RSS feeds** (`rss.ts`) are RSS or Atom, up to 20. The user can type a
  site's address: its page names the feed. Every hop of a redirect must be a
  public address.
- **What couldn't be read** (a feed gone or down) is listed
  under the status line (`FeedStatus.skipped`); the rest goes on.
- **What gets in** (`gather.ts`, `pick.ts`). At most 120 candidates, an even
  share from each source. The user's own model picks up to 12 stories and sums them
  up, given the topics, the guidance, and the titles the user
  liked, hid or has already seen. It has no tools and names candidates by
  number, so links, sources and dates always come from the search: a page
  can't talk it into adding a link.
- **Asking about a story** starts a chat with its link only. The title and
  summary come from other people's pages and must not read as the user's
  words.
- **Suggested topics** (`suggest.ts`) come from memories and chat titles, are
  only offered, and are never followed without a tap.

Clients: `apps/web/src/pages/feed` and `apps/mobile/Cot/Feed`. In the chat the
user can say "follow Formula 1" (`agents/think/tools/feed.ts`). The browser
extension's side panel has no feed; open it on the web.
