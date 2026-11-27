# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Onpiste is a Chrome extension that enables AI-powered web automation through a multi-agent system. A powerful alternative to ChatGPT Atlas, running LLM-based agents locally in the browser to execute complex web tasks.

## Essential Development Commands

**Package Manager**: Always use `pnpm` (required and configured in project)

### Common Operations

```bash
pnpm install                 # Install dependencies
pnpm dev                     # Start development with hot reload (DO NOT rebuild manually)
pnpm build                   # Production build
pnpm zip                     # Build and create extension zip for distribution
```

### Quality Checks

```bash
pnpm type-check              # TypeScript checks (all workspaces)
pnpm lint                    # Biome lint
pnpm lint:fix                # Auto-fix lint issues
pnpm format                  # Check formatting
pnpm format:fix              # Auto-fix formatting
pnpm check:fix               # Combined lint + format fix
```

### Testing

```bash
pnpm e2e                     # End-to-end tests (builds first)
pnpm -F chrome-extension test                    # Run Vitest unit tests
pnpm -F chrome-extension test -- -t "Sanitizer"  # Run specific test
```

### Workspace-Scoped Commands (Faster)

```bash
pnpm -F chrome-extension build                       # Build extension only
pnpm -F pages/side-panel dev                         # Dev watch side panel
pnpm -F packages/storage type-check                  # Check storage package
pnpm -F pages/side-panel lint -- src/components/    # Lint specific files
```

### Cleaning

```bash
pnpm clean                   # Clean all build artifacts and node_modules
pnpm clean:bundle            # Clean build outputs only
pnpm clean:turbo             # Clear Turbo cache
pnpm clean:install           # Clean and reinstall dependencies
```

### MCP Server

```bash
pnpm mcp:inspector           # Launch MCP inspector for debugging
```

## Architecture Overview

### Monorepo Structure

This is a **pnpm workspace** monorepo orchestrated by **Turbo**:

- **`chrome-extension/`** - Main Chrome extension (Manifest V3)
  - `src/background/` - Service worker with multi-agent system
  - `src/background/agent/` - AI agent implementations (Navigator, Planner, Summary)
  - `src/background/browser/` - Browser automation and DOM manipulation
  - `manifest.js` - Dynamic manifest generation

- **`pages/`** - UI pages
  - `side-panel/` - Main chat interface (React + TypeScript + Tailwind)
  - `options/` - Settings page (React + TypeScript)

- **`packages/`** - Shared libraries
  - `shared/` - Common utilities and types
  - `storage/` - Chrome storage abstraction
  - `ui/` - Shared React components
  - `i18n/` - Internationalization system
  - `mcp/` - Model Context Protocol server for browser automation
  - `schema-utils/` - Validation schemas
  - Others: `dev-utils/`, `zipper/`, `vite-config/`, `tailwind-config/`, `hmr/`, `tsconfig/`

- **`web/`** - Marketing/landing page
- **`e2e/`** - End-to-end tests
- **`dist/`** - Build output (load as unpacked extension)
- **`dist-zip/`** - Distribution zips

### Build System

- **Turbo** manages task dependencies and parallel execution
- **Vite** bundles each workspace independently
- **TypeScript** with strict configuration
- **Biome** for linting and formatting (120 char line width, 2 spaces, semicolons)
- Hot reload via Vite HMR in dev mode - **changes rebuild automatically**

## Multi-Agent System Architecture

### Agent Coordination Flow

The extension uses two specialized agents coordinated by an Executor:

1. **Navigator Agent** (`chrome-extension/src/background/agent/agents/navigator.ts`)
   - Executes low-level browser actions (click, type, scroll, navigate)
   - Analyzes DOM state and generates action sequences (up to 10 actions per step)
   - Built-in error detection and validation
   - Available actions: `go_to_url`, `click_element`, `input_text`, `scroll_to_text`, `cache_content`, `done`, etc.
   - Returns completion status: `{ done: boolean }`

2. **Planner Agent** (`chrome-extension/src/background/agent/agents/planner.ts`)
   - High-level strategic planning and task validation
   - Evaluates completion status and provides next objectives
   - Runs every 3 Navigator steps (configurable via `planningInterval`)
   - Returns: `{ done: boolean, next_goal?: string, final_answer?: string }`

3. **Summary Agent** (`chrome-extension/src/background/agent/agents/summary.ts`)
   - **Note**: Implemented but NOT used in task execution flow
   - Used only for standalone page summarization feature
   - Users can choose between Chrome Built-in AI or LLM

**Validation**: Integrated into Navigator and Planner, not a separate agent.

### Key Components

- **BaseAgent** (`agents/base.ts`): Abstract base class with LLM integration, structured output handling, and token tracking
- **Executor** (`executor.ts`): Orchestrates agent execution loop, manages state, emits events
- **AgentContext** (`types.ts`): Shared execution state (browser context, message history, results, options)
- **ActionRegistry** (`actions/schemas.ts`): Defines available actions with Zod schemas
- **MessageManager** (`messages/service.ts`): Manages conversation history with token-based truncation
- **EventManager** (`event/manager.ts`): Real-time execution events for UI updates
- **BrowserContext** (`browser/context.ts`): Browser automation API (tab management, DOM access, screenshots)

### Execution Flow

```
User Task → Executor.execute() → Initialize Context/Agents →
Loop:
  - Navigator executes actions with built-in validation
  - Record results in context.actionResults
  - Every 3 steps: Planner evaluates progress
  - Check completion or max steps
→ Return final answer + metrics
```

### Configuration Defaults

- `maxSteps: 100` - Maximum execution steps
- `maxActionsPerStep: 10` - Actions per Navigator step
- `maxFailures: 3` - Consecutive failures before abort
- `maxInputTokens: 128000` - Token limit for context
- `planningInterval: 3` - Steps between Planner invocations
- `useVision: false` - Screenshot analysis for Navigator
- `useVisionForPlanner: true` - Screenshot analysis for Planner

**Note**: Validation is integrated into Navigator and Planner, not a separate agent.

## Important Development Guidelines

### Hot Reload System

**CRITICAL**: Do NOT manually run `pnpm build` during development. The project uses hot reload:
- `pnpm dev` starts watch mode
- Changes rebuild automatically
- Extension reloads when dist files change
- Only build manually for production or testing the full build

### Code Quality Standards

- **Formatting**: Enforced via Biome (2 spaces, semicolons, 100 char line width)
- **Type Safety**: Use TypeScript with strict mode
- **Import Style**: Use `import type { ... }` for type-only imports (enforced by Biome)
- **Naming Conventions**:
  - Components: `PascalCase`
  - Variables/functions: `camelCase`
  - Directories: `kebab-case`
  - Constants: `UPPER_SNAKE_CASE`

### File Operations

- **NEVER edit generated files**: `dist/**`, `build/**`, `packages/i18n/lib/**`
- **Prefer editing over creating**: Always modify existing files instead of creating new ones
- **Use workspace aliases**: `@onpiste/storage`, `@onpiste/i18n`, etc.
- **Vite path aliases**:
  - Pages: `@src` for page `src/`
  - Extension: `@root`, `@src`, `@assets` (see `chrome-extension/vite.config.mts`)

### Testing

- **Framework**: Vitest with unit tests in `chrome-extension/src/**/__tests__/*.test.ts`
- **Run targeted tests**: `pnpm -F chrome-extension test -- -t "test name"`
- **Mock externals**: Mock network/browser APIs for deterministic tests
- **Extension testing**: Load `dist/` as unpacked extension at `chrome://extensions/`

### Security Requirements

- **Validate all inputs**: URLs, file paths, form data
- **Never commit secrets**: Use `.env.local` (git-ignored) with `VITE_*` prefix
- **CSP compliance**: Avoid `eval()` and dynamic code execution
- **Minimal permissions**: Request only required Chrome APIs
- **Sanitize content**: Especially before injecting into web pages

## Internationalization (i18n)

### Key Naming Convention

Follow structured pattern: `component_category_specificAction_state`

**Semantic Prefixes**:
- `bg_` - Background service worker
- `exec_` - Executor/agent execution
- `act_` - Agent actions
- `errors_` - Global errors
- `options_` - Settings page
- `chat_` - Chat interface

**State Suffixes**:
- `_start`, `_ok`, `_fail`, `_cancel`, `_pause`

**Usage**:
```typescript
import { t } from '@onpiste/i18n';
t('bg_errors_noTabId')
t('act_goToUrl_start', ['https://example.com'])
```

**IMPORTANT**: Do NOT edit `packages/i18n/lib/**` - these are generated. Edit source JSON in `packages/i18n/locales/**` instead.

## MCP Integration

The `packages/mcp/` workspace provides a Model Context Protocol server for browser automation:
- Executable: `onpiste-mcp-server`
- Inspect: `pnpm mcp:inspector`
- Allows external AI tools to control the browser extension

## Common Pitfalls

1. **Forgetting hot reload**: Don't run `pnpm build` during development - use `pnpm dev` and let it watch
2. **Editing generated files**: Never modify `dist/`, `packages/i18n/lib/`, etc.
3. **Global configs**: Don't change `turbo.json`, `pnpm-workspace.yaml`, `tsconfig*` without approval
4. **Missing type imports**: Use `import type { }` for type-only imports (Biome will enforce)
5. **Scope commands**: Use `-F <workspace>` for faster builds/checks when possible
6. **Node version**: Use `nvm use` to match `.nvmrc` before install (engine-strict enabled)

## Workspace-Specific Notes

- **Chrome minimum version**: 138 (set in `manifest.js`)
- **Target browsers**: Chrome/Edge only (no Firefox support currently)
- **Build flags**: `__DEV__=true` for watch builds
- **Distribution**: Zips written to `dist-zip/`

## Change Policy

**Ask first for**:
- Adding new dependencies
- Renaming/moving/deleting files
- Changing global or workspace configs
- Mass refactors or reformatting unrelated files

**Allowed without asking**:
- Reading/listing files
- Workspace-scoped lint/format/type-check/build
- Small focused patches to implement features
- Bug fixes within existing files

## Reference Documentation

For detailed multi-agent system architecture, agent types, execution flow, action registry, prompt engineering, and debugging strategies, see `AGENTS.md`.
