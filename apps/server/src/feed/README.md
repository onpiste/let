# Feed

The Feed tab: recent stories the user's assistant explores and picks for them
in the background. There is nothing to set up. State lives in the user's `Assistant`
(`feed_items` table, `feed` setting); `agents/think/assistant-feed.ts` holds
the callables and the schedule callback.

- **What about** (`plan.ts`). Once a day the user's own model chooses up to six
  topics from memories, recent chat titles and the stories the user liked and
  hid; about a third are new ground. It is told to leave out health, money,
  religion, politics and other private matters, since topics are sent to a
  search service. Stories of a topic it moves on from stay.
- **Steering it** happens in a chat (`agents/think/tools/feed.ts`): "follow
  Formula 1" or a site's address adds to its choice for good, "no more
  crypto" drops a topic with its stories and keeps it from being chosen
  again, and "more research, no gossip" is guidance for the picks.
- **When** (`feed.ts`). One refresh is planned at a time, six hours after the
  last, starting when the user first opens the feed. If a chat is answering or was written in during the last ten minutes
  it tries again a quarter of an hour later, for up to three hours. Following
  a new topic or pressing Refresh runs it at once. After a week in which
  nobody opened the feed it stops, until someone does.
- **Where from** (`find.ts`). Gemini's grounded search for each topic
  (`web.ts`), and the RSS search in `FEED_NEWS_URL` (`rss.ts`) when there is
  no Gemini key, it fails or it finds nothing. On the deployment's key a
  planned refresh only uses the first half of `DAILY_SEARCH_LIMIT`, so chats
  keep the rest.
- **RSS feeds** (`rss.ts`) are RSS or Atom, up to 20. The user can name a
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

Clients: `apps/web/src/pages/feed` and `apps/mobile/Runlet/Feed`. The browser
extension's side panel has no feed; open it on the web.
