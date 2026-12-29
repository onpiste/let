# Cot for iOS (`apps/mobile`)

A native SwiftUI client for the same assistant the web app talks to. It speaks
the server's own protocols (HTTP auth, the Agents SDK WebSocket) directly, so
there is no WebView: native text, keyboard, haptics and system sign-in.

| Feature                                                                                                                                                                                                                                                                                                         | Where                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google sign-in (system sheet, PKCE, bearer token)                                                                                                                                                                                                                                                               | `Cot/Core/AuthModel.swift`                                                                                                                                        |
| Reconnecting agent WebSocket + `AssistantRpc` calls                                                                                                                                                                                                                                                             | `Cot/Core/AgentSocket.swift`                                                                                                                                      |
| Chat: streaming, reasoning, tools, approvals                                                                                                                                                                                                                                                                    | `Cot/Chat/` (`ChatStore`, `ChunkReducer`, views)                                                                                                                  |
| Behind the assistant's avatar: name, avatar and reply style, approvals and when to ask, tasks, inbox, Deep Research, its thinking and routine tool calls by reply and day, skills, knowledge base, apps, connectors; the chat keeps answers, questions, approvals, email drafts, artifacts and screenshots      | `Cot/Chat/ActivityView.swift`, `Activity.swift`, `ActivityRow.swift`, `AssistantHeader.swift`, `AssistantAvatar.swift`, `WaitingBadge.swift`, `ChatToolbar.swift` |
| Attach files, photos or a camera shot (text inline, images/PDF)                                                                                                                                                                                                                                                 | `Cot/Chat/Attachment.swift`, `ComposerView.swift`, `CameraPicker.swift`                                                                                           |
| Voice input: record, transcribe on the Worker, fill the box                                                                                                                                                                                                                                                     | `Cot/Chat/VoiceRecorder.swift`, `VoiceBarView.swift`, `Core/Transcription.swift`                                                                                  |
| Copy and share a message (buttons, long-press menu); Select Text for part of one                                                                                                                                                                                                                                | `Cot/Chat/MessageRow.swift`                                                                                                                                       |
| Message tools: copy, share, edit text and attachments, versions (‹ 2/3 ›), read aloud; regenerate any reply (hold: another model), Continue a cut-off reply, Retry a failed one, Esc stops                                                                                                                      | `Cot/Chat/MessageRow.swift`, `MessageActionsView.swift`, `VersionNavView.swift`, `Speech.swift`, `ChatStore+Messages.swift`                                       |
| Find in chat (⌘F, or from a history search), per-chat drafts, paste image and drop files                                                                                                                                                                                                                        | `Cot/Chat/FindBarView.swift`, `ChatFind.swift`, `DraftStore.swift`                                                                                                |
| Reply to a message (long-press menu, reply button): quoted above the box and the bubble, sent to the model as context                                                                                                                                                                                           | `Cot/Chat/ReplyQuote.swift`, `MessageRow.swift`                                                                                                                   |
| Message queue: send while the assistant replies; what waits goes out together for one reply, at once if the assistant had said nothing yet, else after the tools it is running                                                                                                                                  | `Cot/Chat/QueuedView.swift`, `ChatStore` queue                                                                                                                    |
| Scheduled tasks: list by day, pause, resume, delete, edit                                                                                                                                                                                                                                                       | `Cot/Chat/TasksView.swift`, `TaskRow.swift`, `ChatStore+Tasks.swift`                                                                                              |
| Main chat: opens on launch, leads the history list, where any other chat goes back to it                                                                                                                                                                                                                        | `Cot/Chat/ChatStore+History.swift`, `HistoryView.swift`                                                                                                           |
| Chat history: side drawer (swipe from the left edge; swipe the dimmed chat, header or footer back to close), keyword search (tap the magnifier or pull the list down), open, pin, rename, archive, export, delete with undo, Select for several, new chat; switching never stops a running reply ("Answering…") | `Cot/Chat/HistoryView.swift`, `HistoryModel.swift`, `HistoryRowView.swift`, `HistoryHeader.swift`, `ChatExport.swift`                                             |
| Account data: export all chats as Markdown, download as JSON, delete account                                                                                                                                                                                                                                    | `Cot/Settings/AccountSection.swift`                                                                                                                               |
| Code blocks with language and a copy button                                                                                                                                                                                                                                                                     | `Cot/Chat/CodeBlockView.swift`                                                                                                                                    |
| Persona: avatar (emoji or letters), name and reply style; the new-chat screen shows them and offers to continue the last chat                                                                                                                                                                                   | `Cot/Chat/AssistantHeader.swift`, `Cot/Chat/EmptyStateView.swift`                                                                                                 |
| Settings: model and keys, skills, knowledge base (upload, status, delete, retry), apps, connectors, Telegram, email                                                                                                                                                                                             | `Cot/Settings/`                                                                                                                                                   |
| Reminder and mail notices                                                                                                                                                                                                                                                                                       | in-app banner; APNs push (`Cot/Core/Push.swift`), else a local notification                                                                                       |
| Inbox: list, archive, read an email, mark all read, "Ask Cot"; unread badge; tapping a mail banner or push opens the email                                                                                                                                                                                      | `Cot/Chat/InboxView.swift`, `EmailView.swift`, `ChatStore+Inbox.swift`                                                                                            |
| Feed tab: stories the assistant explores for you, more like this, not interested, "Ask Cot", refresh; a dot for new stories                                                                                                                                                                                     | `Cot/Feed/`                                                                                                                                                       |
| Share to Cot from any app's share sheet (text, links, photos, PDFs, text files), with a question; sent as a new chat                                                                                                                                                                                            | `Share/ShareViewController.swift`, `Cot/Core/SharedInbox.swift`, `Cot/Chat/ChatStore+Share.swift`                                                                 |

The web has a light/dark switch in Settings; the app follows the system.

Share to Cot has no web counterpart yet: a browser page can only receive
shares as an installed PWA (the Web Share Target API), and the web app has
no manifest.

A long chat opens on its newest messages, with **Show earlier messages** at
the top (`ChatStore+Window.swift`): laying all of it out kept the screen black
at launch. The web shows the whole chat.

Small platform differences from the web: Copy puts the reply's Markdown on
the pasteboard (the web adds rich text beside it); images are pasted from
the attach menu's **Paste image** rather than into the text field; and the
hardware-keyboard shortcuts are ⌘K (history), ⌘F (find) and ⌘⇧O (new chat),
with ↑ in the empty box to edit the last message.

Requires iOS 17 and Xcode 16+.

## How it connects

Sign-in is the native flow from `NATIVE_AUTH_PARAMS` in `@cot/shared`:
`ASWebAuthenticationSession` → `/auth/login` with a PKCE challenge →
`cot://auth/callback?code=…` → `POST /auth/token`, which returns a bearer
token. The token is kept in the Keychain and sent as `Authorization: Bearer`
on `/auth/me` and on the WebSocket upgrade to `/chat`.
The user is kept beside it, so a launch opens on the cached chat at once and
`/auth/me` only confirms the session in the background.

Chat uses the Agents SDK frames (`cf_agent_use_chat_request`, `…_response`,
`…_chat_messages`, tool approval, stream resume); the settings page calls the
`AssistantRpc` methods as `{type:"rpc"}` frames. `ChatStore` is the single
place that interprets them.

## Build and run (macOS)

```bash
brew install xcodegen
cd apps/mobile
xcodegen generate        # writes Cot.xcodeproj from project.yml
open Cot.xcodeproj
```

Pick your team under **Signing & Capabilities**, choose a simulator or device
and press Run. Run `xcodegen generate` again after editing `project.yml`.
⌘U runs the unit tests (`CotTests`), which cover the stream reducer, the
message round trip and the Markdown reader, and the UI tests (`CotUITests`),
which check that swipes don't set each other off and that everything in the
top bar shows in full.

The app talks to the production Worker (`CotServerURL`) by default.

### Against a local server

To debug in the simulator against `bun run dev` on the same Mac:

```bash
cp Local.xcconfig.example Local.xcconfig   # COT_DEV_SERVER = localhost:5173
xcodegen generate
```

then run the Debug build. `Local.xcconfig` is gitignored and only Debug builds
read it (through `Debug.xcconfig`), so Release and TestFlight builds always use
`CotServerURL`. `NSAllowsLocalNetworking` lets the app use plain HTTP for
local hosts (localhost, `.local`) only. Sign-in needs `http://localhost:5173/auth/callback` among the
OAuth client's redirect URIs, as for the web app, and `NATIVE_REDIRECT_URI` on
the server (it is in `apps/server/wrangler.jsonc`).

A physical device can't sign in this way: Google accepts plain-HTTP redirect
URIs only for `localhost`, so a phone would need the dev server behind HTTPS.

## TestFlight without a Mac

The **TestFlight** workflow (`.github/workflows/testflight.yml`) archives,
signs and uploads the app from a GitHub macOS runner. Install it on your
phone with the TestFlight app. One-time setup:

1. In [App Store Connect](https://appstoreconnect.apple.com), create an app
   with your bundle id (`PRODUCT_BUNDLE_IDENTIFIER` in `project.yml`).
2. Under **Users and Access → Integrations → App Store Connect API**, create a
   team key with the **Admin** role (cloud-managed signing needs it) and
   download the `.p8` file; it can only be downloaded once.
3. Add the repository secrets `APPLE_TEAM_ID` (from developer.apple.com →
   Membership), `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID` and
   `APP_STORE_CONNECT_KEY` (the `.p8` file's contents).
4. Run the workflow from the **Actions** tab. Once App Store Connect has
   processed the build, add yourself under **TestFlight → Internal Testing**.

After that it runs on every push to `main` that changes `apps/mobile`. The
build number is the workflow's run number, so TestFlight shows e.g.
`1.1 (115)`. As soon as a run is queued it is named `TestFlight build 115` in
the Actions tab and comments the number on the merged pull request (or the
commit), then edits that comment when the upload finishes. Only the newest
push is built: a newer run cancels an older one still building, and its
comment says so. Bump
`MARKETING_VERSION` in `project.yml` for a new version.

### From your own Mac

With Xcode installed, `scripts/testflight.sh` archives and uploads from your
Mac instead, with no runner minutes. Put `TEAM_ID=<your team id>` in
`~/.config/cot/testflight.env`; it signs with the Apple account in Xcode
(or set `ASC_KEY_PATH`, `ASC_KEY_ID` and `ASC_ISSUER_ID` there to use an API
key). It needs `gh` signed in (or `BUILD` set): its build number is
`<last workflow run>.<timestamp>`, which sorts between two workflow builds, so
the two can be mixed. `scripts/nightly.sh` runs it too when
`COT_NIGHTLY_TESTFLIGHT=1` is set in that file; then you may want to drop the
workflow's `push` trigger.

### Manual signing (recommended)

By default each run's runner asks Apple for a fresh Development certificate,
and once the account's limit is reached the archive fails with "Your account
has reached the maximum number of certificates". To avoid that, sign every
build with one fixed distribution certificate. No Mac is needed; run this
anywhere with OpenSSL:

1. Make a key and certificate request, keeping `dist.key` private:
   `openssl genrsa -out dist.key 2048 && openssl req -new -key dist.key -out dist.csr -subj "/CN=Cot Distribution"`
2. On developer.apple.com → **Certificates** → **+** → **Apple Distribution**,
   upload `dist.csr` and download the certificate (`distribution.cer`).
3. Turn it into a `.p12` (the legacy ciphers are what macOS can import):
   `openssl x509 -inform der -in distribution.cer -out dist.pem && openssl pkcs12 -export -inkey dist.key -in dist.pem -out dist.p12 -certpbe PBE-SHA1-3DES -keypbe PBE-SHA1-3DES -macalg sha1`
   and choose a password when asked.
4. On developer.apple.com → **Profiles** → **+** → **App Store Connect**, pick
   your App ID (the bundle id) and that certificate, and download the
   `.mobileprovision`.
5. Add the repository secrets `IOS_DIST_CERT_P12` (`base64 -w0 dist.p12`, or
   `base64 -i dist.p12` on macOS), `IOS_DIST_CERT_PASSWORD` and
   `IOS_PROVISIONING_PROFILE` (`base64` of the `.mobileprovision`). Repeat
   step 4 for the share extension's App ID (`<bundle id>.share`) and add it as
   `IOS_SHARE_PROVISIONING_PROFILE` (see [Share extension](#share-extension)).

Once `IOS_DIST_CERT_P12` is set the workflow uses it; remove the secret to
go back to automatic signing. The certificate and profile last a year, so
renew them (repeat steps 2-5) before they expire.

## Share extension

`Share/` is an app extension that puts Cot in other apps' share sheets. It
can't hold the chat socket, so it saves what was shared in the App Group
container (`SharedInbox`) and opens the app with `cot://share`; the app sends
it as a new chat's first message. If iOS doesn't open the app, the share is
sent the next time Cot comes to the front.

Both App IDs (`runlet.GoodMenu` and `runlet.GoodMenu.share`) need the **App
Groups** capability with the group `COT_APP_GROUP` from `project.yml`.
Automatic signing (Xcode, or the workflow without the `IOS_*` secrets)
registers them itself. With manual signing, on developer.apple.com create the
group under **Identifiers → App Groups**, turn on App Groups for both App IDs
with it, make an App Store profile for each (step 4 above) and set both
`IOS_PROVISIONING_PROFILE` and `IOS_SHARE_PROVISIONING_PROFILE`, or the
archive fails because a profile lacks the entitlement.

## Push notifications

The app asks for notification permission on the first message, then
registers its APNs device token with the assistant every time the chat socket
connects (`registerPushDevice`). When the Worker has an APNs key it pushes
reminders and new mail, so they arrive while the app is closed; without one
the app falls back to local notifications while it is still connected. Server
setup: [iOS push notifications](../../README.md#ios-push-notifications).

The `aps-environment` entitlement comes from `project.yml`: `development` for
Debug builds from Xcode (sandbox tokens), `production` for Release builds
(TestFlight, App Store). The app tells the server which, so both work.

Turn on **Push Notifications** for the App ID on developer.apple.com.
Automatic signing picks it up by itself; with manual signing, make a new App
Store profile after turning it on and update `IOS_PROVISIONING_PROFILE`, or
the TestFlight archive fails because the old profile lacks the entitlement.

## Make it yours

All in `project.yml`:

- `PRODUCT_BUNDLE_IDENTIFIER`, `CFBundleDisplayName` (for the share
  extension too: its bundle id must start with the app's), and
  `COT_APP_GROUP`. The TestFlight workflow's `BUNDLE_ID` must match.
- `CotServerURL`: your Worker's origin (the `routes` pattern in
  `apps/server/wrangler.jsonc`).
- `CotRedirectURI` (in both targets) and the `CFBundleURLSchemes` entry: the
  URL scheme sign-in returns to and the share extension opens. It must equal `NATIVE_REDIRECT_URI` in
  `apps/server/wrangler.jsonc`.
- Icon: `Cot/Assets.xcassets/AppIcon.appiconset`.

## Limitations

- Without an APNs key on the server, notices arrive over the WebSocket only,
  so a reminder reaches the phone only while the app is running or recently
  backgrounded.
- MCP servers that need OAuth must be authorized once in the web app: the
  OAuth callback is a web page that needs the browser's session cookie.
