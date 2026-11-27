# Development Guide & Multi-Agent System Architecture

This file provides guidance to AI coding assistants (e.g., Claude Code, GitHub Copilot, Cursor) when working with this repository.

## Project Overview

Onpiste is an AI web automation Chrome extension that runs multi-agent systems locally in the browser. A powerful alternative to ChatGPT Atlas.

## Development Commands

**Package Manager**: Always use `pnpm` (required, configured in Cursor rules)

**Core Commands**:

- `pnpm install` - Install dependencies
- `pnpm dev` - Start development mode with hot reload
- `pnpm build` - Build production version
- `pnpm type-check` - Run TypeScript type checking
- `pnpm lint` - Run Biome lint with auto-fix

**Testing**:

- `pnpm e2e` - Run end-to-end tests (builds and zips first)
- `pnpm zip` - Create extension zip for distribution
- `pnpm -F chrome-extension test` - Run unit tests (Vitest) for core extension
  - Targeted example: `pnpm -F chrome-extension test -- -t "Sanitizer"`

### Workspace Tips

- Scope tasks to a single workspace to speed up runs:
  - `pnpm -F chrome-extension build`
  - `pnpm -F packages/ui lint`
- Prefer workspace-scoped commands over root-wide runs when possible.

Targeted examples (fast path):
- `pnpm -F pages/side-panel build` — build only the side panel
- `pnpm -F chrome-extension dev` — dev-watch background/service worker
- `pnpm -F packages/storage type-check` — TS checks for storage package
- `pnpm -F pages/side-panel lint -- src/components/ChatInput.tsx` — lint a file

**Cleaning**:

- `pnpm clean` - Clean all build artifacts and node_modules
- `pnpm clean:bundle` - Clean just build outputs
- `pnpm clean:turbo` - Clear Turbo state/cache
- `pnpm clean:node_modules` - Remove dependencies in current workspace
- `pnpm clean:install` - Clean node_modules and reinstall dependencies
- `pnpm update-version` - Update version across all packages

## Architecture

This is a **monorepo** using **Turbo** for build orchestration and **pnpm workspaces**.

### Workspace Structure

**Core Extension**:

- `chrome-extension/` - Main Chrome extension manifest and background scripts
  - `src/background/` - Background service worker with multi-agent system
  - `src/background/agent/` - AI agent implementations (Navigator, Planner, Validator)
  - `src/background/browser/` - Browser automation and DOM manipulation

**UI Pages** (`pages/`):

- `side-panel/` - Main chat interface (React + TypeScript + Tailwind)
- `options/` - Extension settings page (React + TypeScript)
- `content/` - Content script for page injection

**Shared Packages** (`packages/`):

- `shared/` - Common utilities and types
- `storage/` - Chrome extension storage abstraction
- `ui/` - Shared React components
- `schema-utils/` - Validation schemas
- `i18n/` - Internationalization
- Others: `dev-utils/`, `zipper/`, `vite-config/`, `tailwind-config/`, `hmr/`,
  `tsconfig/`

### Build System

- **Turbo** manages task dependencies and caching
- **Vite** bundles each workspace independently
- **TypeScript** with strict configuration across all packages
- **Biome** for code quality (linting and formatting)
- Each workspace has its own `vite.config.mts` and `tsconfig.json`

## Development Notes

- Extension loads as unpacked from `dist/` directory after build
- Hot reload works in development mode via Vite HMR
- Background scripts run as service workers (Manifest V3)
- Content scripts inject into web pages for DOM access
- Distribution zips are written to `dist-zip/`
- Build flags: set `__DEV__=true` for watch builds; 
- Do not edit generated outputs: `dist/**`, `build/**`, `packages/i18n/lib/**`

## Unit Tests

- Framework: Vitest
- Location/naming: `chrome-extension/src/**/__tests__` with `*.test.ts`
- Run: `pnpm -F chrome-extension test`
- Targeted example: `pnpm -F chrome-extension test -- -t "Sanitizer"`
- Prefer fast, deterministic tests; mock network/browser APIs

## Testing Extension

After building, load the extension:

1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `dist/` directory

## Internationalization (i18n)

### Key Naming Convention

Follow the structured naming pattern: `component_category_specificAction_state`

**Semantic Prefixes by Component:**

- `bg_` - Background service worker operations
- `exec_` - Executor/agent execution lifecycle
- `act_` - Agent actions and web automation
- `errors_` - Global error messages
- `options_` - Settings page components
- `chat_` - Chat interface elements
- `nav_` - Navigation elements
- `permissions_` - Permission-related messages

**State-Based Suffixes:**

- `_start` - Action beginning (e.g., `act_goToUrl_start`)
- `_ok` - Successful completion (e.g., `act_goToUrl_ok`)
- `_fail` - Failure state (e.g., `exec_task_fail`)
- `_cancel` - Cancelled operation
- `_pause` - Paused state

**Error Categorization:**

- `_errors_` subcategory for component-specific errors
- Global `errors_` prefix for system-wide errors
- Descriptive error names (e.g., `act_errors_elementNotExist`)

**Command Structure:**

- `_cmd_` for command-related messages (e.g., `bg_cmd_newTask_noTask`)
- `_setup_` for configuration issues (e.g., `bg_setup_noApiKeys`)

### Usage

```typescript
import { t } from '@onpiste/i18n';

// Simple message
t('bg_errors_noTabId')

// With placeholders
t('act_click_ok', ['5', 'Submit Button'])
```

### Placeholders

Use Chrome i18n placeholder format with proper definitions:

```json
{
  "act_goToUrl_start": {
    "message": "Navigating to $URL$",
    "placeholders": {
      "url": {
        "content": "$1",
        "example": "https://example.com"
      }
    }
  }
}
```

**Guidelines:**

- Use descriptive, self-documenting key names
- Separate user-facing strings from internal/log strings
- Follow hierarchical naming for maintainability
- Add placeholders with examples for dynamic content
- Group related keys by component prefix

### Generation

- Do not edit generated files under `packages/i18n/lib/**`.
- The generator `packages/i18n/genenrate-i18n.mjs` runs via the `@onpiste/i18n`
  workspace `ready`/`build` scripts to (re)generate types and runtime helpers.
  Edit source locale JSON in `packages/i18n/locales/**` instead.

## Code Quality Standards

### Development Principles

- **Simple but Complete Solutions**: Write straightforward, well-documented code that fully addresses requirements
- **Modular Design**: Structure code into focused, single-responsibility modules and functions
- **Testability**: Design components to be easily testable with clear inputs/outputs and minimal dependencies
- **Type Safety**: Leverage TypeScript's type system for better code reliability and maintainability

### Code Organization

- Extract reusable logic into utility functions or shared packages
- Use dependency injection for better testability
- Keep functions small and focused on a single task
- Prefer composition over inheritance
- Write self-documenting code with clear naming

### Style & Naming

- Formatting via Biome (2 spaces, semicolons, single quotes,
  trailing commas, `printWidth: 120`)
- Biome rules include React/Hooks/Import/A11y + TypeScript
- Components: `PascalCase`; variables/functions: `camelCase`;
  workspace/package directories: `kebab-case`
- Enforced rule: consistent type imports
  (use `import type { ... } from '...'` for type-only imports)

### Quality Assurance

- Run `pnpm type-check` before committing to catch TypeScript errors
- Use `pnpm lint` to maintain code style consistency
- Write unit tests for business logic and utility functions
- Test UI components in isolation when possible

### Security Guidelines

- **Input Validation**: Always validate and sanitize user inputs, especially URLs, file paths, and form data
- **Credential Management**: Never log, commit, or expose API keys, tokens, or sensitive configuration
- **Content Security Policy**: Respect CSP restrictions and avoid `eval()` or dynamic code execution
- **Permission Principle**: Request minimal Chrome extension permissions required for functionality
- **Data Privacy**: Handle user data securely and avoid unnecessary data collection or storage
- **XSS Prevention**: Sanitize content before rendering, especially when injecting into web pages
- **URL Validation**: Validate and restrict navigation to prevent malicious redirects
- **Error Handling**: Avoid exposing sensitive information in error messages or logs
 - **Secrets/Config**: Use `.env.local` (git‑ignored) and prefix variables with `VITE_`.
   Example: `VITE_POSTHOG_API_KEY`. Vite in `chrome-extension/vite.config.mts` loads
   `VITE_*` from the parent directory.

## Important Reminders

- Always use `pnpm` package manager (required for this project)
- Node.js version: follow `.nvmrc` and `package.json` engines
- Use `nvm use` to match `.nvmrc` before installing
- `engine-strict=true` is enabled in `.npmrc`; non-matching engines fail install
- Turbo manages task dependencies and caching across workspaces
- Extension builds to `dist/` directory which is loaded as unpacked extension
- Zipped distributions are written to `dist-zip/`
- Only supports Chrome/Edge 
- Keep diffs minimal and scoped; avoid mass refactors or reformatting unrelated files
- Do not modify generated artifacts (`dist/**`, `build/**`, `packages/i18n/lib/**`)
  or workspace/global configs (`turbo.json`, `pnpm.lockb`, `tsconfig*`)
  without approval
 - Prefer workspace-scoped checks:
   `pnpm -F <workspace> type-check`, `pnpm -F <workspace> lint`,
   and build if applicable
- Vite aliases: pages use `@src` for page `src/`; the extension uses
  `@root`, `@src`, `@assets` (see `chrome-extension/vite.config.mts`). Use
  `packages/vite-config`'s `withPageConfig` for page workspaces.
 - Only use scripts defined in `package.json`; do not invent new commands
 - Change policy: ask first for new deps, file renames/moves/deletes, or
   global/workspace config changes; allowed without asking: read/list files,
   workspace‑scoped lint/format/type-check/build, and small focused patches
 - Reuse existing building blocks: `packages/ui` components and
   `packages/tailwind-config` tokens instead of re-implementing

# Multi-Agent System Architecture

## Overview

Onpiste's browser automation is powered by a multi-agent AI system running in the Chrome extension's service worker. The system uses specialized agents that collaborate to execute complex web browsing tasks through LLM-driven decision-making.

## Core Architecture

### Agent Types

The system consists of two primary agents working in coordination:

#### 1. Navigator Agent

**Location**: `chrome-extension/src/background/agent/agents/navigator.ts`

**Purpose**: Executes low-level actions on web pages (clicking, typing, scrolling, navigation).

**Key Capabilities**:
- Analyzes DOM state and available interactive elements
- Generates action sequences (up to `maxActionsPerStep`, default: 10)
- Executes actions through the ActionRegistry
- Tracks success/failure and manages error recovery

**Available Actions** (via ActionRegistry):
- **Navigation**: `go_to_url`, `search_google`, `go_back`
- **Element Interaction**: `click_element`, `input_text`, `send_keys`, `select_dropdown_option`, `get_dropdown_options`
- **Scrolling**: `scroll_to_top`, `scroll_to_bottom`, `scroll_to_percent`, `scroll_to_text`
- **Tab Management**: `open_tab`, `switch_tab`, `close_tab`
- **Data Operations**: `cache_content`, `done`

**Output Schema**:
```typescript
{
  done: boolean;  // Task completion indicator
}
```

#### 2. Planner Agent

**Location**: `chrome-extension/src/background/agent/agents/planner.ts`

**Purpose**: High-level strategic planning and task completion validation.

**Key Capabilities**:
- Evaluates task progress and completion status
- Makes strategic decisions about next steps
- Provides final answers when tasks are complete
- Handles non-web tasks (returns immediate completion for tasks like "tell me a joke")

**Output Schema**:
```typescript
{
  done: boolean;             // Task completion flag
  next_goal?: string;        // Next high-level objective
  final_answer?: string;     // Result summary when done
}
```

**Execution Frequency**: Runs every `planningInterval` steps (default: every 3 Navigator steps).

### Validation and Error Handling

While there is no separate Validator agent, validation is integrated throughout the system:

**Navigator's Built-in Validation**:
- Automatic error detection and retry logic (up to 3 consecutive failures)
- Browser state change detection
- Element availability verification
- Page load completion checks

**Planner's Continuous Validation**:
- Task progress evaluation
- Completion verification
- Strategic error recovery
- Adaptive replanning based on results

This integrated approach provides robust validation without the overhead of a separate agent.

#### 3. Summary Agent

**Location**: `chrome-extension/src/background/agent/agents/summary.ts`

**Purpose**: Generates concise task summaries after execution.

**Key Capabilities**:
- Analyzes execution history and results
- Creates user-friendly summaries
- Extracts key information from action results

**Note**: The Summary Agent is implemented but **not actively used in the main task execution flow**. It serves as a standalone feature for page summarization. Users can choose between Chrome Built-in AI or a configured LLM model for summary generation. See `packages/storage/lib/services/summaryService.ts` for details.

### Base Agent Architecture

All agents inherit from `BaseAgent<T, M>`:

**Location**: `chrome-extension/src/background/agent/agents/base.ts`

**Generic Parameters**:
- `T`: Zod schema for model output validation
- `M`: Type of the result field in AgentOutput

**Key Features**:
- LLM provider abstraction
- Structured output with automatic fallback JSON extraction
- Token usage tracking across providers
- Signal-based abort control
- Error handling and recovery

**LLM Integration**:
```typescript
interface BaseAgentOptions {
  chatLLM: BaseChatModel;     // LangChain chat model
  context: AgentContext;       // Shared execution context
  prompt: BasePrompt;          // Agent-specific prompt
  provider?: string;           // Provider identifier
}
```

### Agent Context

**Location**: `chrome-extension/src/background/agent/types.ts`

Shared state container accessed by all agents:

```typescript
class AgentContext {
  controller: AbortController;              // Cancellation control
  taskId: string;                           // Unique task identifier
  browserContext: BrowserContext;           // Browser state and automation
  messageManager: MessageManager;           // Message history management
  eventManager: EventManager;               // Event pub/sub system
  options: AgentOptions;                    // Execution configuration

  // Execution state
  paused: boolean;
  stopped: boolean;
  nSteps: number;                           // Current step number
  consecutiveFailures: number;              // Failure tracking

  // Results and history
  actionResults: ActionResult[];            // Latest Navigator results
  history: AgentStepHistory;                // Complete execution history
  finalAnswer: string | null;               // Task completion result
  lastTokenUsage?: TokenUsage;              // Most recent LLM call metrics
  structuredCache: Map<string, CachedContent>;  // Cached data (max 50 entries)
}
```

**Default Options**:
```typescript
const DEFAULT_AGENT_OPTIONS = {
  maxSteps: 100,                    // Maximum execution steps
  maxActionsPerStep: 10,            // Actions per Navigator step
  maxFailures: 3,                   // Consecutive failures before abort
  retryDelay: 10,                   // Retry delay in ms
  maxInputTokens: 128000,           // Token limit for context
  maxErrorLength: 400,              // Error message truncation
  useVision: false,                 // Screenshot analysis for Navigator
  useVisionForPlanner: true,        // Screenshot analysis for Planner
  includeAttributes: [...],         // DOM attributes to extract
  planningInterval: 3,              // Steps between Planner invocations
};
```

### Executor Orchestration

**Location**: `chrome-extension/src/background/agent/executor.ts`

The Executor coordinates agent execution:

**Responsibilities**:
1. Initialize agents with their LLMs and prompts
2. Manage execution loop
3. Coordinate between Navigator and Planner
4. Track token usage and metrics
5. Handle pause/resume/stop controls
6. Emit execution events for UI updates

**Execution Flow**:
```
1. User submits task
2. Initialize Executor with task, browserContext, and LLM
3. Create AgentContext, MessageManager, EventManager
4. Initialize Navigator and Planner agents
5. Start execution loop:
   a. Navigator executes actions with built-in validation
   b. Record action results
   c. Every planningInterval steps: invoke Planner
   d. Planner evaluates progress and confirms completion
   e. If not done, continue Navigator steps
   f. If done or maxSteps reached, exit loop
6. Return final answer and metrics
```

**Key Methods**:
- `execute()`: Main execution loop
- `addFollowUpTask(task)`: Queue additional task
- `subscribeExecutionEvents(callback)`: Subscribe to real-time events
- `clearExecutionEvents()`: Cleanup event listeners

## Message Management

**Location**: `chrome-extension/src/background/agent/messages/service.ts`

The MessageManager handles conversation history:

**Features**:
- Message history with token-based truncation
- System, user, assistant, and tool message types
- DOM state injection for Navigator
- Task context formatting
- Memory management to stay under `maxInputTokens`

**Message Flow**:
1. Initialize with system prompt and initial task
2. Add browser state before each Navigator step
3. Add Navigator action results as tool messages
4. Add Planner output when invoked
5. Truncate old messages if approaching token limit

## Event System

**Location**: `chrome-extension/src/background/agent/event/manager.ts`

Provides real-time execution updates for the UI:

**Event Types**:
```typescript
enum EventType {
  EXECUTION = 'execution',  // Task execution events
}

enum Actors {
  SYSTEM = 'system',
  USER = 'user',
  PLANNER = 'planner',
  NAVIGATOR = 'navigator',
  SUMMARY = 'summary',
}

enum ExecutionState {
  // Task-level
  TASK_START = 'task_start',
  TASK_COMPLETED = 'task_completed',
  TASK_FAILED = 'task_failed',

  // Step-level
  STEP_START = 'step_start',
  STEP_COMPLETED = 'step_completed',

  // Action-level
  ACTION_START = 'action_start',
  ACTION_COMPLETED = 'action_completed',
}
```

**Event Structure**:
```typescript
class AgentEvent {
  actor: Actors;              // Which agent/system component
  state: ExecutionState;      // Current execution state
  data: {
    taskId: string;
    step: number;
    maxSteps: number;
    details: string;          // Human-readable message
  };
}
```

**Usage**:
```typescript
// Subscribe to events
executor.subscribeExecutionEvents((event: AgentEvent) => {
  console.log(`${event.actor} - ${event.state}: ${event.data.details}`);
});

// Emit custom event
await context.emitEvent(
  Actors.NAVIGATOR,
  ExecutionState.ACTION_START,
  'Clicking submit button'
);
```

## Prompt Engineering

**Location**: `chrome-extension/src/background/agent/prompts/`

Each agent has a dedicated prompt class that defines its behavior and output format:

- **Navigator Prompt** (`prompts/navigator.ts`): Defines action execution guidelines, DOM state formatting, and JSON output schema
- **Planner Prompt** (`prompts/planner.ts`): Defines strategic planning instructions, task completion criteria, and decision-making guidelines
- **Summary Prompt** (`prompts/summary.ts`): Defines summary generation format and guidelines

Prompt templates are located in `prompts/templates/` and include shared instructions and agent-specific templates. See the source code for detailed prompt content.

## Action System

**Location**: `chrome-extension/src/background/agent/actions/`

### Action Builder

**File**: `actions/builder.ts`

The ActionBuilder creates action instances with browser context:

```typescript
class ActionBuilder {
  constructor(context: AgentContext);

  buildDefaultActions(): Record<string, Action>;
  // Returns all available Navigator actions
}
```

### Action Registry

**File**: `actions/schemas.ts`

Each action has:
- Zod schema for parameter validation
- Execution function with browser automation
- Success/failure handling
- Result formatting

**Action Interface**:
```typescript
interface Action {
  name: string;
  schema: z.ZodObject;
  execute(params: z.infer<schema>): Promise<ActionResult>;
}
```

## Error Handling

**Location**: `chrome-extension/src/background/agent/agents/errors.ts`

Custom error classes for different failure scenarios:

```typescript
class ChatModelAuthError extends Error {}        // API key issues
class ChatModelForbiddenError extends Error {}   // Permission errors
class ChatModelBadRequestError extends Error {}  // Invalid requests
class RequestCancelledError extends Error {}     // User cancellation
class ResponseParseError extends Error {}        // JSON parsing failures
class MaxFailuresReachedError extends Error {}   // Too many consecutive failures
class ExtensionConflictError extends Error {}    // Browser extension conflicts
```

**Error Recovery**:
1. **JSON Parse Errors**: Automatic fallback extraction with XML tag stripping
2. **Consecutive Failures**: Track up to `maxFailures` (default: 3) before aborting
3. **Critical Errors**: Auth/Forbidden errors immediately propagate to user
4. **Aborted Requests**: Clean abort without retry
5. **Validation Errors**: Zod schema validation with detailed error messages

## LLM Integration

### Structured Output

The system uses LangChain's `withStructuredOutput` for type-safe responses:

```typescript
const structuredLlm = chatLLM.withStructuredOutput(zodSchema, {
  includeRaw: true,
  name: 'agent_output'
});

const response = await structuredLlm.invoke(messages, {
  signal: abortSignal
});
```

**Fallback Strategy**:
1. Try structured output with JSON schema
2. On parse error, extract JSON from text using regex
3. Strip XML tags if present (some models wrap JSON)
4. Validate with Zod schema
5. Throw ResponseParseError if all attempts fail

### Provider-Specific Handling

**Special Cases**:
- **OpenAI O-series** (o1, o3): Reasoning models, handle accordingly
- **DeepSeek Reasoner**: No structured output support
- **Llama/Ollama**: Manual JSON extraction required
- **Models with `<think>` tags**: Strip before parsing

**Token Usage Extraction**:
```typescript
// Supports multiple provider formats:
// - OpenAI: response.usage.{prompt_tokens, completion_tokens}
// - Anthropic: response.usage_metadata.{input_tokens, output_tokens}
// - Google: response.response_metadata.tokenUsage.{promptTokens, completionTokens}
// - Groq/XAI: response.usage.{prompt_tokens, completion_tokens}
```

## DOM and Browser Integration

### Browser Context

**Location**: `chrome-extension/src/background/browser/context.ts`

Provides browser automation and state access:
- Current tab management
- DOM element extraction
- Screenshot capture
- Navigation control
- Element interaction (click, type, scroll)

### DOM Views

**Location**: `chrome-extension/src/background/browser/dom/views/`

Converts DOM into LLM-friendly representations:
- Extract interactive elements with indices
- Filter by attribute whitelist
- Simplify element descriptions
- Generate accessibility tree views

### Element Selection

The system assigns unique indices to interactive elements:

```
[0] Button "Submit"
[1] Input field "Email"
[2] Link "Forgot password?"
...
```

Agents reference elements by index in action parameters.

## Development Workflow

### Adding a New Action

1. Define action schema in `actions/schemas.ts`
2. Implement action logic in `actions/builder.ts`
3. Register action in `NavigatorActionRegistry`
4. Update Navigator prompt template to include new action description
5. Add unit tests in `__tests__/` directory

### Modifying Agent Behavior

1. **Change prompts**: Edit files in `prompts/` directory
2. **Adjust planning logic**: Modify `PlannerAgent` class
3. **Update action execution**: Change `NavigatorAgent` class
4. **Configure options**: Update `DEFAULT_AGENT_OPTIONS` in `types.ts`

### Debugging

**Enable Debug Logging**:
```typescript
import { createLogger } from '@onpiste/logger';
const logger = createLogger('MyComponent');

logger.debug('Debug message', { data });
logger.info('Info message');
logger.error('Error message', error);
```

**Access Execution Context**:
- Check `context.actionResults` for latest Navigator outputs
- Review `context.history` for complete execution history
- Inspect `context.messageManager.messages` for conversation history
- Monitor `context.consecutiveFailures` for error tracking

## Common Pitfalls

### 1. Infinite Loops

**Problem**: Agent repeats same actions without progress.

**Solutions**:
- Reduce `maxSteps` to limit execution time
- Improve Navigator prompt with failure recovery instructions
- Add action result memory to prevent retries
- Enhance Planner logic to detect loops

### 2. JSON Parse Errors

**Problem**: LLM returns invalid JSON or wraps JSON in text.

**Solutions**:
- System automatically attempts fallback extraction
- Check model's structured output support
- Review prompt clarity for output format
- Consider switching to provider with better JSON support

### 3. Token Limit Exceeded

**Problem**: Context grows beyond `maxInputTokens`.

**Solutions**:
- Increase `maxInputTokens` (default: 128K)
- Implement more aggressive message truncation
- Reduce `includeAttributes` to shrink DOM representations
- Disable vision if not needed

### 4. Element Not Found

**Problem**: Actions fail because elements aren't visible or indexed.

**Solutions**:
- Add scroll actions before interaction
- Wait for page load completion
- Expand attribute whitelist to capture more elements
- Improve element selection logic in DOM views

## Further Reading

- [Chrome Extension Manifest V3 Docs](https://developer.chrome.com/docs/extensions/mv3/)
- [LangChain.js Documentation](https://js.langchain.com/)

## Summary

The multi-agent system is designed for:
- **Modularity**: Each agent has a single, well-defined responsibility
- **Extensibility**: Easy to add new actions, agents, or LLM providers
- **Observability**: Rich event system and logging for debugging
- **Type Safety**: Full TypeScript with Zod validation
- **LLM Agnostic**: Works with various LLM providers
- **Integrated Validation**: Built-in error handling and verification without separate validation agent

Key files to understand:
1. `executor.ts` - Main orchestration loop (2-agent coordination)
2. `agents/navigator.ts` - Action execution with built-in validation
3. `agents/planner.ts` - Strategic planning with completion verification
4. `agents/base.ts` - Shared agent infrastructure
5. `types.ts` - Core data structures

**Current Architecture**: 2 active agents (Navigator + Planner) with integrated validation, plus optional Summary agent for standalone page summarization.

For questions or issues, see the project [README](./README.md) or open an issue on GitHub.


## Code-Review actions

- everytime after you finish task , please run ./sh-lint-and-format.sh  to lint and format code
- avoid using dynamic import like: "await import("some-packages")", import them in the top as other esm module
- checking where is just re-exported but not used in the new code, then finding usages to switch to direct imports