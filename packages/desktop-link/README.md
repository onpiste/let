# @cot/desktop-link

Links a computer to its owner's Cot account so the assistant can use it:

- **Sign-in** with a loopback redirect and PKCE (`cot/auth.ts`), the same
  contract as the iOS app.
- **The bridge**: an MCP server on a loopback port, at `/mcp/<secret>`, with
  file, command, calendar, reminder and coding-agent tools (`bridge/`). What
  it may touch is the owner's `policy.json`, which no tool call can change.
- **The tunnel**: `cloudflared`, downloaded and checksum-verified on first
  run (`cloudflared.ts`, `tunnel.ts`), and **registration** of the tunnel URL
  as one of the account's MCP servers (`cot/register.ts`).
- **The vault**: the token and URL secret, encrypted on disk (`vault.ts`).

`Controller` ties these together. Two hosts run it:

| Host                                   | Vault encryption            | Settings screen              |
| -------------------------------------- | --------------------------- | ---------------------------- |
| [Cot Desktop](../../apps/desktop/)     | Electron `safeStorage`      | React window over IPC        |
| [Picot](../../apps/picot/) via sidecar | AES-GCM, key in OS keychain | Settings → Cot over the host |

## The sidecar

`src/cli.ts` is compiled with `bun build --compile`
(`apps/picot/scripts/build-cot-link.js`) into `cot-link`, which Picot's Rust
host spawns (`apps/picot/src-tauri/src/cot_link.rs`). It speaks one JSON
object per line on stdio; see `src/stdio.ts`. The first line is the vault
key from the OS keychain, so the key never touches disk or the command line.
Commands from the settings screen go through `runCommand` (`src/commands.ts`),
which validates every value as if it came from the network.

```bash
bun run --filter @cot/desktop-link test
```
