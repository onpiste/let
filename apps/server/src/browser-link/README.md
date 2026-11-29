# Browser link

Lets the assistant use the user's own browser through the Cot extension
(`apps/extension`). See [ADR 0006](../../../../docs/adr/0006-browser-extension.md).

```
chat tool ──DO RPC──► BrowserLink (one per user) ══WebSocket══► extension service worker ──► page
```

- `route.ts`: `BROWSER_LINK_ROUTE`. Checks the bearer token the extension
  sends as its second WebSocket subprotocol, then hands the socket to the
  user's `BrowserLink`.
- `link.ts`: the `BrowserLink` Durable Object. Keeps the socket
  (hibernating; pings are answered without waking it), sends
  `BrowserCall`s and resolves them with the extension's `BrowserResult`s.
  A newer connection replaces the old one.
- `tools.ts`: the chat tools, added by `chat.ts` while a browser is
  connected. Reads run freely; `BROWSER_ACTION_TOOLS` wait for approval
  unless the approval mode is "Never ask", and are withheld from Telegram
  and scheduled turns (`NEEDS_APPROVAL`).

The extension's side is `apps/extension/chrome-extension/src/background/cot-link/`.
