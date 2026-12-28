# apps/mobile — AGENTS.md

The native iOS app (SwiftUI). Root rules in [/AGENTS.md](../../AGENTS.md)
apply; see [README.md](README.md) for what it does and how to build it.

- **Not a Bun workspace.** There is no `package.json`; `bun run check` never
  sees this folder. The `iOS` workflow builds and tests it on macOS for pull
  requests; on a Mac, `scripts/nightly.sh` does it for pushes to `main`.
- **Swift can't be built on Linux.** Keep changes small and let CI be the
  compiler; run the tests in Xcode (⌘U) when you have a Mac.
- **Lint and format with SwiftFormat + SwiftLint** (`brew install swiftformat
swiftlint`). Run `swiftformat .` then `swiftlint lint --strict` in this
  folder on a Mac before committing; neither the git hooks nor CI run them. Config is in
  `.swiftformat` and `.swiftlint.yml`; SwiftFormat owns formatting, so keep
  style rules out of SwiftLint.
- **The Xcode project is generated.** `project.yml` (XcodeGen) is the source;
  `Runlet.xcodeproj` and `Runlet/Info.plist` are gitignored outputs. A new Swift
  file under `Runlet/` or `RunletTests/` needs no project edit.
- **Deployment values live in `project.yml`** (`RunletServerURL`,
  `RunletRedirectURI`, bundle id), read through `Runlet/Core/Config.swift`. Never
  hard-code a domain in Swift.
- **The contract is `@runlet/shared`.** The Swift types in `Runlet/Settings/SettingsTypes.swift`
  and `Runlet/Core/User.swift` mirror it by hand, as does `DevLog.Entry` in `Runlet/Core/DevLog.swift` (`LogEntry` in `logs.ts`). When you change `packages/shared` (a route, an
  `AssistantRpc` method, a settings field), update them in the same change.
- **Layout.** `Core/` is networking and auth (no SwiftUI), `Feed/` the Feed tab, `Chat/` the chat
  protocol, reducer and views, `Settings/` the settings sheet, `Design/` the spacing scale and symbol
  sizes ([docs/spacing.md](../../docs/spacing.md)). Views stay
  thin: protocol and state logic goes in a store/model that tests can drive.
- **Chat messages stay raw JSON** (`JSONValue`) so the whole history can be
  sent back unchanged; read them through the accessors on `ChatMessage`.
