# Bun-Only Monorepo Migration Design

## Goal

Migrate this monorepo from `pnpm` to `bun` as the only supported package manager, so local development, Turbo orchestration, workspace scripts, and repo documentation all use Bun consistently.

## Current State

The repository is currently coupled to `pnpm` in four places:

1. Dependency metadata and workspace wiring
   - Root [package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/package.json) uses `packageManager: "pnpm@9.15.1"`.
   - Root [pnpm-workspace.yaml](/Users/ShixinGuo/code/browser-copliot/nanobrowser/pnpm-workspace.yaml) defines workspace membership.
   - Root [package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/package.json) uses a `pnpm.overrides` block for dependency pinning.

2. Root scripts
   - Build, clean-install, e2e, zip, and helper commands shell out to `pnpm`, `pnpm -F`, or recursive `pnpm` script calls.

3. Workspace-local scripts
   - Several packages call `pnpm` internally, including [chrome-extension/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/chrome-extension/package.json), [packages/hmr/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/hmr/package.json), [packages/i18n/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/i18n/package.json), [packages/mcp/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/mcp/package.json), and [web/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/web/package.json).

4. Repo tooling and docs
   - [sh-lint-and-format.sh](/Users/ShixinGuo/code/browser-copliot/nanobrowser/sh-lint-and-format.sh) runs `pnpm run`.
   - [AGENTS.md](/Users/ShixinGuo/code/browser-copliot/nanobrowser/AGENTS.md), [web/README.md](/Users/ShixinGuo/code/browser-copliot/nanobrowser/web/README.md), [e2e/README.md](/Users/ShixinGuo/code/browser-copliot/nanobrowser/e2e/README.md), and [packages/i18n/README.md](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/i18n/README.md) instruct contributors to use `pnpm`.

## Decision

Adopt a strict Bun-only migration:

- `bun` becomes the only documented and supported package manager.
- `pnpm-workspace.yaml` is removed.
- `pnpm-lock.yaml` is replaced by `bun.lock`.
- `pnpm.overrides` is replaced by Bun-compatible root `overrides`.
- All repo scripts and docs are updated to Bun syntax.
- No dual-path compatibility layer is kept.

This keeps the toolchain coherent and avoids leaving hidden `pnpm` dependencies behind.

## Non-Goals

- Do not change Turbo task topology or workspace boundaries unless Bun requires a direct compatibility fix.
- Do not refactor unrelated app code.
- Do not introduce new dependencies purely for migration convenience.
- Do not keep fallback `pnpm` commands in docs or scripts.

## Target State

After migration:

- `bun install` installs the full monorepo and produces a Bun lockfile.
- `bun run build`, `bun run dev`, `bun run type-check`, `bun run e2e`, and `./sh-lint-and-format.sh` all execute without calling `pnpm`.
- Workspace-targeted commands use Bun workspace filters instead of `pnpm -F`.
- Repo docs and contributor instructions consistently say `bun`.

## Approach Options Considered

### Option A: Bun-only migration

Update metadata, scripts, tooling, lockfile, and docs in one pass and remove `pnpm` artifacts.

Pros:
- One clear package-manager story.
- Lower chance of hidden `pnpm` regressions later.
- Easier onboarding and CI alignment.

Cons:
- Larger migration surface in one change.
- May expose Bun incompatibilities immediately.

### Option B: Bun-primary with `pnpm` compatibility retained

Switch top-level install/docs to Bun but keep `pnpm` files and some `pnpm`-based scripts.

Pros:
- Lower immediate migration risk.

Cons:
- Leaves ambiguous support policy.
- Hidden `pnpm` calls still break the goal.
- More cleanup work later.

### Option C: Install-only migration

Only make `bun install` work and defer script/doc cleanup.

Pros:
- Smallest first diff.

Cons:
- Fails the stated goal of upgrading the repo to use Bun instead of `pnpm`.
- Keeps daily workflows inconsistent.

### Recommendation

Use Option A. The repo owner explicitly chose Bun-only, and partial migration would leave the repo in an internally inconsistent state.

## File-Level Design

### 1. Root package-manager metadata

Modify [package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/package.json):

- Change `packageManager` from `pnpm@...` to `bun@1.3.11`.
- Replace the `pnpm.overrides` block with root-level `overrides` using the same pinned packages if Bun accepts the mapping.
- Rewrite root scripts that shell out to `pnpm`.

Remove [pnpm-workspace.yaml](/Users/ShixinGuo/code/browser-copliot/nanobrowser/pnpm-workspace.yaml).

Expected Bun workspace source of truth:
- Root `package.json.workspaces` remains authoritative.

### 2. Root script syntax migration

Modify [package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/package.json):

- `clean:install`: `bun run clean:node_modules && bun install --frozen-lockfile`
- `build` / `build:firefox` / `zip`: replace `pnpm clean:bundle` with `bun run clean:bundle`
- `e2e`: replace root `pnpm build` and nested `pnpm test` with Bun equivalents
- `dev:web`, `deps:check`, `deps:fix`, `mcp:inspector`, `log-server*`: replace `pnpm -F`/recursive script calls with Bun workspace filters or `bun run --filter`

Design rule:
- Prefer `bun run <script>` for root script chaining.
- Prefer `bun --filter <workspace> run <script>` for workspace targeting.
- Prefer `bunx` where the repo currently uses `pnpx` or `npx` for package-manager-managed CLIs.

### 3. Workspace-local script migration

Modify these files:

- [chrome-extension/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/chrome-extension/package.json)
- [packages/hmr/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/hmr/package.json)
- [packages/i18n/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/i18n/package.json)
- [packages/mcp/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/mcp/package.json)
- [web/package.json](/Users/ShixinGuo/code/browser-copliot/nanobrowser/web/package.json)

Migration rules:

- Replace internal `pnpm run foo` with `bun run foo`.
- Replace bare `pnpm foo` where `foo` is a script with `bun run foo`.
- Replace `pnpx @modelcontextprotocol/inspector ...` with `bunx @modelcontextprotocol/inspector ...`.
- Keep existing command bodies unchanged unless Bun invocation semantics require a small compatibility tweak.

### 4. Repo shell tooling migration

Modify [sh-lint-and-format.sh](/Users/ShixinGuo/code/browser-copliot/nanobrowser/sh-lint-and-format.sh):

- Replace `pnpm run lint:fix`, `pnpm run format:fix`, and `pnpm run check:fix` with `bun run ...`.

Do not change the task structure or log formatting.

### 5. Documentation migration

Modify:

- [AGENTS.md](/Users/ShixinGuo/code/browser-copliot/nanobrowser/AGENTS.md)
- [web/README.md](/Users/ShixinGuo/code/browser-copliot/nanobrowser/web/README.md)
- [e2e/README.md](/Users/ShixinGuo/code/browser-copliot/nanobrowser/e2e/README.md)
- [packages/i18n/README.md](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/i18n/README.md)

Documentation rules:

- Replace all contributor-facing `pnpm` examples with Bun equivalents.
- Update workspace-targeted examples from `pnpm -F ...` to Bun filter syntax.
- Update statements that say `pnpm` is required so they instead say Bun is required.
- If a command form is uncertain during migration, prefer only documenting commands that are verified during this rollout.

### 6. Lockfile migration

Run Bun install at the repo root to:

- generate `bun.lock`
- refresh workspace install state under Bun

Remove [pnpm-lock.yaml](/Users/ShixinGuo/code/browser-copliot/nanobrowser/pnpm-lock.yaml) only after Bun install succeeds.

Keep nested [packages/mcp/pnpm-lock.yaml](/Users/ShixinGuo/code/browser-copliot/nanobrowser/packages/mcp/pnpm-lock.yaml) under review during implementation:

- If it is unused historical residue, remove it as part of Bun-only cleanup.
- If it is intentionally package-local and still required by an isolated workflow, document the exception explicitly before keeping it.

Default recommendation:
- Remove it unless implementation verification proves it is still needed.

## Compatibility Risks

### Risk 1: Bun filter syntax differs from `pnpm -F`

Impact:
- Root helper scripts and docs could point at invalid commands.

Mitigation:
- Validate actual Bun workspace filter syntax in this repo before finalizing script/doc replacements.
- Prefer the same verified syntax everywhere once confirmed.

### Risk 2: Bun may not honor the same override shape

Impact:
- Dependency pinning may silently drift.

Mitigation:
- Verify Bun accepts the chosen override field and inspect install output for override application.
- If Bun needs a different field shape, migrate the exact pins rather than dropping them.

### Risk 3: Existing scripts assume `pnpm` recursive behavior

Impact:
- Nested script calls may stop resolving correctly.

Mitigation:
- Replace each recursive call explicitly with the Bun equivalent instead of relying on implicit behavior.

### Risk 4: Bun exposes pre-existing script or dependency issues

Impact:
- Migration verification may fail for reasons that were latent before.

Mitigation:
- Separate true migration regressions from pre-existing repo issues in the handoff.
- Keep fixes scoped to package-manager compatibility unless a blocker prevents basic Bun workflows.

## Verification Plan

Minimum required verification for implementation:

1. `bun install`
2. `bun run build`
3. `./sh-lint-and-format.sh`

Recommended focused checks if the main commands fail ambiguously:

1. `bun --filter chrome-extension run test`
2. `bun --filter onpiste-website run build`
3. `bun --filter @onpiste/mcp run inspector --help` or equivalent non-interactive sanity check

Verification standard:
- Do not claim Bun migration is complete unless the commands above are run fresh after the edits.

## Acceptance Criteria

- No root or workspace script still shells out to `pnpm` or `pnpx`.
- Root contributor docs no longer instruct users to use `pnpm`.
- `pnpm-workspace.yaml` and root `pnpm-lock.yaml` are removed.
- Root metadata identifies Bun as the package manager.
- Bun install and at least the primary repo build path execute successfully, or any remaining failure is proven unrelated baseline behavior.

## Rollout Notes

- This migration should be implemented as one focused toolchain change, not mixed with feature work.
- If Bun-only migration reveals multiple unrelated blockers, fix only the blockers required to restore the documented Bun workflow.
- Keep diffs scoped and reversible.
