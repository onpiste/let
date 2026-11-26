# Cot 合并方案：一个 Web、一个扩展、一套 Chat UI

> 已确认：第三方 NOTICE 可接受；账号统一到 Cot；Web 只留页面壳、数据全走 Cot；
> 单域 + `/app`；Firefox 接受 DOM 级能力边界；扩展聊天基于 Cot 新的 chat UI。
> **本批次暂缓 `packages/chat-ui` 抽取**，先做扩展客户端与 Summary/Scraper
> 的桥；UI 统一放到后续批次。本文件不含排期与工作量。

## 一、最终形态

```
cot.example
  /  /pricing  /blogs  /docs  /integrations  /legal
  /login  /dashboard  /settings                     Next Worker（apps/web）
  /app  /app/chat  /app/inbox  /app/tasks  /app/settings
                                                     Cot 助手（同一个 Next 应用）
  /auth/*  /chat/*  /extension  /dev/*  /transcribe   API Worker（apps/server）
  /knowledge/*  /messengers/*  /account/*

Chrome / Firefox  ──►  https://cot.example          apps/extension
```

- **一个 Web 应用**：`apps/web` = Next.js 16 + OpenNext；营销、账号壳、Cot 助手
  在同一个应用里，不再有 `apps/site`。
- **一个公开域名**：cookie、SSO、CORS、Web Push 全部同源；扩展也连这个域名。
- **两个 Worker**：Next 处理页面与静态资源；`apps/server` 只做 API/WS。
  Cloudflare 按路径把 `/auth`、`/chat`、`/extension` 等分给 API Worker。
- **一套聊天 UI**：从 Cot 现有聊天抽成 `packages/chat-ui`，Web 的 `/app/chat`
  和扩展侧边栏共用；扩展的本地模式通过 transport 适配器复用同一套 UI。
- **扩展完整保留**：浏览器引擎、本地 Agent、Scraper、书签、i18n、options 都在；
  只删 scheduler、独立 MCP server、e2e、ai-command。

## 二、仓库结构

```
apps/
  server/       @cot/server     纯 API/WS Worker：auth、chat、BrowserHost、sandbox
  web/          @cot/web        Next.js 16 + OpenNext：营销 + 账号壳 + Cot 助手
  extension/    @cot/extension  onpiste 扩展：MV3、侧边栏、options、content scripts
  desktop/      @cot/desktop    现有 Electron 托盘
  mobile/       @cot/mobile     现有 SwiftUI
packages/
  shared/       @cot/shared     跨客户端契约：路由、RPC、设置、扩展协议
  chat-ui/      @cot/chat-ui    从 Cot 新聊天抽出的组件、hooks、transport 接口
  ui/           @cot/ui         营销页与扩展共用的品牌/Radix 组件
  tsconfig/     @cot/tsconfig
docs/
  architecture.md
  extension-migration.md        本文件
```

不再保留的 onpiste 顶层目录：`pages/*`、`chrome-extension/`、`web/`、
`e2e/`、`ai-command/`，以及 onpiste 的
`packages/{mcp,hmr,vite-config,tsconfig,zipper,schema-utils,dev-utils,shared}`。
代码不丢，分别进入 `apps/extension`、`apps/web`、`packages/*`。

### 2.1 包合并原则

只保留 4 个 workspace 包：`@cot/shared`、`@cot/chat-ui`、`@cot/ui`、
`@cot/tsconfig`。onpiste 里只被扩展使用的内容，全部并进
`apps/extension/src`，不再单独发包：

| onpiste                                                             | 去向                                                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `packages/storage`                                                  | `apps/extension/src/storage`（只留 storage/设置/书签；auth/tRPC/usage/gateway 删除） |
| `packages/i18n`                                                     | `apps/extension/src/i18n`（locales + `t`）                                           |
| `packages/logger`                                                   | `apps/extension/src/lib/log.ts`                                                      |
| `packages/shared`                                                   | `apps/extension/src/lib`、`src/hooks`                                                |
| `packages/mcp` 的常量/schema                                        | `apps/extension/src/bridge/protocol.ts`                                              |
| `packages/{hmr,vite-config,tsconfig,zipper,schema-utils,dev-utils}` | 删除，能力进 `apps/extension/scripts` 与 Cot 工具链                                  |

- `@cot/ui` 暂时保留：Web 营销页与扩展 options/外壳都用它；如果最终只剩 Web
  用，再并进 `apps/web`。
- `@cot/chat-ui` 必须独立：Web 和扩展共用同一套聊天 UI。
- 扩展内部导入改成 `@/storage`、`@/i18n`、`@/lib/log`，不再有
  `@onpiste/storage` / `@onpiste/logger` / `@onpiste/i18n`。

## 三、Web：一个 Next 应用

### 3.1 为什么 Next 基座

营销页、博客、文档、SEO/metadata/sitemap、账号壳已经在 Next 里；Cot 助手是纯
客户端 React，可以搬进 Next 的 client components。用 Vite 做基座要把 15.5k 行
Next 页面重写，还会丢掉 SSR/SEO/文档管线，不划算。

### 3.2 路由

| 路径                                                                | 归属       | 内容                                    |
| ------------------------------------------------------------------- | ---------- | --------------------------------------- |
| `/`、`/pricing`、`/blogs/**`、`/docs/**`、`/integrations`、`/legal` | Next       | onpiste 页面模板，换 Cot 品牌与内容     |
| `/login`                                                            | Next       | 跳 Cot `/auth/login?return_to=/app`     |
| `/dashboard`、`/settings`                                           | Next       | 页面壳；数据从 Cot `/account/overview`  |
| `/app`、`/app/chat`、`/app/inbox/**`、`/app/tasks`、`/app/settings` | Next       | Cot 助手页面，使用 `@cot/chat-ui`       |
| `/auth/*`                                                           | API Worker | 登录、回调、token、me、extension ticket |
| `/chat/*`                                                           | API Worker | Assistant/Chat WebSocket 与 RPC         |
| `/extension`                                                        | API Worker | 扩展 BrowserHost WebSocket              |
| `/account/*`                                                        | API Worker | 账号与用量概览                          |
| `/dev/*`、`/transcribe`、`/knowledge/*`、`/messengers/*`            | API Worker | 现有 Cot 接口                           |

- 助手从根路径搬到 `/app`，把 `/` 让给营销站；旧 `/inbox/12`、`/tasks`、
  `/settings` 用 301。
- 更新 `@cot/shared` 的 `inboxPath` 为 `/app/inbox`，同步 Web Push 与
  service worker 的点击链接。
- `/sw.js` 仍在 Next 的 `public/`，推送 scope 不变。
- 单域 + `/app` 是确定方案；`api.` 子域只作为故障退路，不默认使用。

### 3.3 页面壳，数据全走 Cot

- 删除 onpiste 的 `src/server/**`（tRPC）、`drizzle/`、`src/server/db`、
  NextAuth、D1、Stripe、seed/migrate 脚本；Web 不再有自己的用户库和订单库。
- `/dashboard`：服务端读取同源 session，请求 API Worker 的
  `GET /account/overview`，展示账号与用量；没有数据就空态。
- `/settings`：账号壳，主要链接到 `/app/settings`；需要展示的字段从
  `/auth/me` / `/account/overview` 取。
- `/login`：只做跳转和回调落地；不在 Next 里存 token。
- `/pricing`：静态页，CTA 到 `/app` 或部署文档；不做 Stripe。
- `/blogs`、`/docs`、`/integrations`、`/legal`：内容页，保留 Next 的
  MDX/content 管线；数据是仓库内容，不是用户数据。
- `src/app/api/**` 除站点自身需要的静态/健康检查外全部删除；不再保留
  onpiste 的反馈、下载、auth API。
- 原则：**不删路由**；只换品牌、文案、数据源；旧 URL 301。

### 3.4 唯一账号体系（Cot Account）

**全产品只有一套账号、一套 userId、一套会话语义。**

- **身份**：Google `sub` → `google:<id>`。Assistant、Chat、BrowserHost、邮箱、
  Telegram、push 都用同一个名字；不新增第二套 user 表或 userId。
- **Web**：`/login` → `/auth/login` → Google → `cot_session` cookie；Next 通过
  `/auth/me` 取用户；`/dashboard`、`/settings` 用 `/account/overview`。
  NextAuth、D1 用户表、站点 token、tRPC 用户 API 全部删除。
- **扩展 Cot 模式**：`identity.launchWebAuthFlow` + PKCE → `/auth/token` →
  bearer 存 `chrome.storage.local` 的 `cot.session`；聊天、ticket、`/auth/me`
  共用这一个 token。没有第二套 onpiste token / refresh / tRPC。
- **扩展本地模式**：**没有账号**。不登录、不注册、不同步；只用本地 Provider
  Key。登录 Cot 后使用 Cot 模式；两种模式不共享账号状态。
- **桌面/iOS**：仍用现有 Cot 原生登录，同一个 `google:<id>`，不改。
- **退出**：Web 清 cookie；扩展清 `cot.session`；各端独立会话，不做跨设备强制
  下线（要做再加 token 版本/撤销，不在本次范围）。
- **删除的旧账号代码**：`authSyncService`、`extensionAuthStore`、`trpcClient`、
  `usageLimitsService`、`usageSyncService`、`extensionConfigSyncService`、
  `gatewayService`、`feedbackService`；`externally_connectable` 一并删除。
- **数据**：Web/扩展 Cot 模式的数据都在 Cot DO；本地模式的数据只在
  `chrome.storage`，不产生云端账号。
- **CORS**：API Worker 对 `chrome-extension://`、`moz-extension://` 在
  `/auth/token`、`/auth/extension-ticket`、`/dev/logs` 上放行；WebSocket 不需要。

### 3.5 构建、部署、开发

- `apps/web`：Next.js 16 + OpenNext；`next.config` 里
  `transpilePackages: ["@cot/shared", "@cot/chat-ui", "@cot/ui"]`；
  Tailwind 合并 `apps/web/src`、`packages/chat-ui/src`、`packages/ui/src`。
- `apps/server`：普通 Worker；删除 `assets` 与 `run_worker_first`；只保留
  API/WS 路由。部署顺序 server → web。
- 一个域名两个 Worker：
  - API Worker routes：`cot.example/auth/*`、`/chat/*`、`/extension`、
    `/account/*`、`/dev/*`、`/transcribe`、`/knowledge/*`、`/messengers/*`；
  - Next Worker route：`cot.example/*`；
  - Cloudflare 按最具体路径匹配；staging 验证 WS upgrade、cookie、301。
- 本地开发：Next dev + `wrangler dev`；HTTP `/auth`、`/account` 用 Next
  rewrites 代理，WebSocket 用 `NEXT_PUBLIC_COT_WS_ORIGIN` 直连；扩展 dev 连
  本地 API。
- 根脚本：`dev` 同时起 Next 与 wrangler；`build` 先 server 再 web；
  `deploy` 先 server 后 web；`@cot/server` 从 web 依赖中移除。
- CI：web Next build、server deploy/smoke、extension Chrome/Firefox build、
  manifest 校验。

### 3.6 依赖

- React 统一 19.2.x；Next 16；`@cot/shared` 走 transpile。
- Cot 新聊天用 `ai@7`；onpiste `packages/ui` 的 AI elements 用 `ai@6`。
  Web 不引入 AI elements（助手页用 `@cot/chat-ui`），AI elements 只给扩展；
  否则拆包或升级。
- 删除 `next-auth`、`@auth/drizzle-adapter`、D1/Drizzle、Stripe、tRPC、
  react-query、better-sqlite3 等只服务旧后端的依赖。
- 删除 `apps/web` 的 Vite/Cloudflare Vite 插件；onpiste 的 pnpm/turbo 配置
  不再进入 Cot。

## 四、共享 Chat UI（后续批次，本批次暂缓）

### 4.1 包结构

```
packages/chat-ui/
  src/components/    MessageList、Composer、ActionBar、ToolChip、Approval、
                     Markdown、Attachments、TableCard、PageContextChip、
                     SavedPromptList、History、VoiceBar、EmptyState …
  src/hooks/         useChatController、useFollowScroll、useSendQueue …
  src/transport/     ChatTransport 接口 + CotTransport + LocalTransport
  src/platform/      storage / notify / log / openLink 适配接口
  src/provider/      ChatUiProvider：t、platform、transport 注入
  src/styles/        聊天样式（从 apps/web 迁入）
```

- 组件只依赖 React、`@cot/shared`、`streamdown` 等浏览器可用的包，不 import
  Next；这样 Next 和扩展都能用。
- Web 的 `/app/chat` 和扩展侧边栏只是外壳：提供布局、高度、标题栏、
  transport 和 platform 实现；Summary/Scraper/Bookmarks 的入口和结果组件
  也在 chat-ui 里，不另起一套页面。
- 文案通过 `ChatUiProvider` 注入 `t`：Web 用英文默认值，扩展用本地 11 种语言。

### 4.2 Transport：一套 UI 接两种大脑

```ts
type ChatController = {
  messages: UIMessage[];
  status: "idle" | "streaming" | "submitted";
  send(text: string, attachments?: Attachment[]): Promise<void>;
  stop(): void;
  regenerate(): void;
  edit(messageId: string, text: string): Promise<void>;
  approve(id: string, approved: boolean): void;
};
```

- **CotTransport**：`useAgent` + `useAgentChat`，走 `/chat`；Web 用同源
  cookie，扩展用 ticket。审批、工具卡片、流式回复直接用 Cot 协议。
- **LocalTransport**：包装现有 `chrome.runtime.Port` 与 `AgentEvent`，把
  onpiste 的 `Message` / 任务状态映射成 `UIMessage` parts；发送走
  `new_task` / `follow_up_task`，停止走 `cancel_task`。本地 Agent 不改，
  只换展示层。
- 扩展侧边栏顶部切换 Cot/Local；两种模式渲染同一个 `ChatView`，只是 transport
  不同。切换时清空消息视图、重连对应通道。

### 4.3 迁移方式

1. 先把 `apps/web` 现有聊天组件、样式、hooks 抽到 `packages/chat-ui`，Web
   改为引用；确保 Web 聊天不回归。
2. 再把扩展侧边栏的聊天区域替换成 `@cot/chat-ui`；onpiste 旧的
   `MessageList/ChatInput/...` 删除，但本地 Agent、任务执行、Scraper、
   Bookmarks、i18n 的业务代码保留。
3. 本地模式的 `LocalTransport` 先支持发送/流式/停止/错误；审批和工具卡片
   按本地 Agent 的事件映射，映射不了的显示原始步骤。
4. Summary、Scraper、Bookmarks 不再自己维护消息列表：通过 `ChatController`
   发送文本 / `data-table` part，由 chat-ui 的 `MessageList`、`TableCard`、
   `SavedPromptList` 渲染。

## 五、扩展：完整保留 + 双模式

### 5.1 保留与删除

- 保留：`background/browser/**`、`background/agent/**`、`task/**`、
  `services/**`、`background/mcp/**` 的 browser handlers、`public/**`、
  侧边栏外壳、options、storage、ui、i18n、logger。
- 删除：`background/scheduler/**` 与 Scheduler UI；`packages/mcp` 的独立
  stdio server 与 `bin`；`packages/hmr`、`vite-config`、`tsconfig`、
  `zipper`、`schema-utils`、`dev-utils`；`e2e/`、`ai-command/`。
- 替换：侧边栏聊天、Scraper、Summary、Bookmark 的展示层 → `@cot/chat-ui`；
  旧的 `MessageList/ChatInput/ScraperMode/ScraperResult/BookmarkList` 删除，
  背后的业务服务保留。
- 合并：`packages/storage`、`packages/i18n`、`packages/logger`、
  `packages/shared` 进 `apps/extension/src`，不再单独发包。
- 账号清理：删除 onpiste 的 `authSyncService`、`extensionAuthStore`、
  `trpcClient`、`usage/gateway/feedback`；只保留 Cot PKCE + `cot.session`；
  本地模式不登录。

### 5.2 双模式

|        | Cot 模式                      | 本地模式                        |
| ------ | ----------------------------- | ------------------------------- |
| 大脑   | Cot Assistant / Chat          | onpiste Agent                   |
| 账号   | 同一个 Cot 账号               | 无独立账号；未登录=BYO Key      |
| 历史   | 服务端                        | `chrome.storage`                |
| 模型   | Cot 设置                      | 本地 Provider                   |
| 浏览器 | 通过 `BrowserHost` 提供给 Cot | 扩展自己用                      |
| UI     | `@cot/chat-ui` + CotTransport | `@cot/chat-ui` + LocalTransport |

- Cot 模式不启动本地 Agent、不读本地 Key；本地模式不连 Cot。
- 模式选择存 `chrome.storage.local`；切换时清空消息视图、重连对应通道。

### 5.3 Cot 桥

- `wss://cot.example/extension?ticket=…`，首帧 `hello {driver, capabilities}`。
- 命令 `{type:"command", id, method, params}` → 现有 browser handlers →
  `{type:"result", id, ok, ...}`。
- 工具：`browserTabs/Open/Snapshot/Read/Click/Type/Scroll/Key/Screenshot/
Extract/Scrape`。
- 读工具免批；写工具 `needsApproval`；Telegram/定时任务只给只读。
- 页面上下文只发标题/URL/正文摘要。

### 5.4 Summary / Scraper / Bookmarks：全部用 @cot/chat-ui 重做

> 本批次先用独立的侧边栏卡片：Summary 走 `/extension/summarize`，Scraper 走
> `/extension` 的 `scrape`；等 chat-ui 抽取后再搬进聊天消息/工具卡片。

不再保留 onpiste 的 `ScraperMode`、`ScraperResult`、summary 展示层、
`BookmarkList`；业务逻辑保留，展示统一用 Cot 的聊天 UI。侧边栏不再有独立的
Scraper 页面：所有操作从聊天输入区发起，结果作为消息/工具卡片留在对话里。

**Summary**

- 输入区 `ActionBar` 增加 “Summarize page”“Ask about page”。
- 扩展提取正文（标题/URL/正文/分块），通过 `ChatController` 发送；Cot 模式走
  `/chat` 流式，本地模式走 `longContentService`，但输出映射成 `UIMessage`，
  由同一个 `MessageList` 渲染。
- 超长内容在客户端分块/截断，提示作为消息 metadata 展示。

**Scraper**

- 输入区 `ActionBar` 增加 “Scrape table”；选中最佳表格后可切换、分页、去重。
- 扩展执行现有提取引擎；结果以 `data-table` part 进入聊天，由 `TableCard`
  渲染：列名、行数、预览、分页信息、导出 CSV/XLSX、复制、继续抓下一页。
- 大表只把预览/前 N 行给模型；完整数据留在扩展侧，导出按钮直接生成文件。
- Cot 模式可把表作为上下文让助手做表头/列整理；本地模式用
  `directLLMService`。
- 分页点击走审批；无人值守 turn 不提供。

**Bookmarks**

- 用 chat-ui 的 `SavedPromptList`/`EmptyState` 重写，不再用 onpiste 的
  `BookmarkList`；数据仍用 `favoritesStorage`（本地），后续可迁 Cot DO。

**i18n**

- 字符串仍放 `apps/extension/src/i18n`；chat-ui 通过 `ChatUiProvider` 注入
  `t`，Web 默认英文，扩展用 11 种语言。

### 5.5 Browser Driver：Chrome + Firefox

统一接口，Cos 模式与本地模式都走它：

```ts
interface BrowserDriver {
  capabilities: {
    screenshot: boolean;
    trustedInput: boolean;
    iframes: boolean;
  };
  tabs(): Promise<TabInfo[]>;
  open(url: string): Promise<void>;
  snapshot(): Promise<Snapshot>;
  click(ref: string): Promise<void>;
  type(ref: string, text: string): Promise<void>;
  scroll(delta: number): Promise<void>;
  screenshot(): Promise<string>;
  extract(): Promise<PageText>;
  scrape(): Promise<TableInfo[]>;
}
```

- **ChromeDriver**：包装现有 `BrowserContext`/`Page` 和 `chrome.debugger`，
  本地 Agent 与 Cot 桥都调用它；行为保持现状。
- **FirefoxDriver**：`browser.scripting` + content script 实现同一接口；
  `background.scripts` 事件页、`sidebar_action`、xpi；没有可信输入、跨域
  iframe、网络层；截图用 `tabs.captureVisibleTab`。
- 本地 Agent 的 action builder 改调 `BrowserDriver`，不再直接依赖
  `Page` 的 CDP 方法；Firefox 下能力不足的 action 返回明确错误并在 UI 隐藏。
- 登录回调用 `identity.getRedirectURL()`（Firefox 与 Chrome 域名不同），
  服务端把两种回调都加入允许列表。

## 六、服务端改动

1. `packages/shared/src/extension.ts`：路由、ticket、命令/结果、capabilities、
   工具清单；`logs.ts` 的 `LOG_SOURCES` 加 `"extension"`。
2. `apps/server/src/agents/browser/host.ts`：`BrowserHost extends Agent`，
   socket、命令分发、活动状态、ticket jti 防重放。
3. `http/router.ts`：`/auth/extension-ticket`、`/extension` WS、
   `/chat` 接受 ticket；站点 SSO 的 `return_to`（只允许本站源）；
   `GET /account/overview`（用户 + 用量）。
4. `tools/browser.ts`：`browserTools(host, approvalMode, capabilities)`；
   `ChatServices.turn()` 返回连接状态。
5. `NEEDS_APPROVAL` 加写类工具；无人值守剔除。
6. `wrangler.jsonc`：BrowserHost binding + migration；API 路由；删除
   `assets`/`run_worker_first`；跑 `bun run types`。
7. CORS：`/auth/token`、`/auth/extension-ticket`、`/dev/logs` 允许扩展来源。
8. `@cot/shared` 的 `inboxPath` 改 `/app/inbox`，同步更新 Web Push 与
   service worker 的点击链接。
9. `/account/overview` 的数据来自 Assistant 的用量/设置；不引入新的数据库。

## 七、品牌与许可

- `@onpiste/*` → `@cot/*`；`@workspace/ui` → `@cot/ui`。
- 清掉 `onpiste.work`、`externally_connectable`、PostHog key、存储 key、
  图标、截图、社媒、博客文案、价格、客户 logo。
- 根目录只放 Cot MIT；删 onpiste LICENSE。
- 第三方 NOTICE 已确认可接受：新增 `THIRD_PARTY_NOTICES.md`，列出
  Nanobrowser（Apache-2.0）、browser-use（MIT）、xlab/scraper 来源等；
  保留原声明，不改写为 Cot 自有。**不需要重写** browser DOM、buildDomTree、
  scraper。
- 发布前 `grep -ri onpiste` 检查源码、locale、manifest、构建产物。

## 八、构建与配置

- 只用 Cot 工具链：bun、oxfmt、oxlint、knip、tsconfig、vitest、CI；
  不再有 pnpm/turbo/biome/lefthook。
- `apps/web`：Next/OpenNext；删除 Vite/Cloudflare 插件；保留
  `public/sw.js`；移除旧站点后端依赖。
- `apps/server`：独立 Worker；Wrangler 部署；无静态资源。
- `apps/extension`：一个 `vite.config.ts` + `scripts/build.ts`，生成
  Chrome/Firefox manifest 与产物；storage/i18n/logger 是 `src` 内部模块，不是
  workspace 包；只依赖 `@cot/shared`、`@cot/chat-ui`、`@cot/ui`。
- Env：API Worker 一套（Google、SESSION_SECRET、EXTENSION_REDIRECT_URIS）；
  Web 一套（站点 URL、可选 NEXT_PUBLIC_COT_WS_ORIGIN）；扩展只留
  `VITE_COT_ORIGIN` 默认值。
- CI：Cot 全量检查 + web build + server deploy/smoke + extension builds。

## 九、实施顺序（无排期）

### A. 清点与冻结

- 扩展目录去留、依赖、品牌字符串、第三方来源清单。
- 确认 NOTICE、账号、页面壳、单域 + `/app`、Firefox 边界。
- onpiste 打基线 tag；Cot 开迁移分支。

### B. Chat UI 抽取（暂缓）

- 把 `apps/web` 的聊天组件、hooks、样式抽到 `packages/chat-ui`；
  Web 改为引用，验收 Web 聊天不回归。
- 定义 `ChatController`、`ChatTransport`、platform 接口。

### C. Web 合并

- 把 `apps/web` 切成 Next 应用；迁入 onpiste 的营销页、内容、public、
  Tailwind；品牌替换。
- `/app` 路由、页面壳、登录跳转、`/account/overview`。
- 删除 D1/tRPC/NextAuth/Stripe 与旧 API。

### D. API 拆分与同域路由

- `apps/server` 去掉静态资源；配置 API 路径路由。
- 验证：页面、`/auth`、`/chat` WS、`/extension`、cookie、Web Push。
- Next 登录 `return_to`、`/app/*` 未登录跳转。

### E. 扩展迁移

- 建 `apps/extension`；把 `packages/storage/i18n/logger/shared` 合并进 `src`；
  收拢三个 Vite 工程；Chrome manifest 先行。
- 删除 onpiste 的 `authSyncService`、`extensionAuthStore`、`trpcClient`、
  usage/gateway/feedback；接 Cot PKCE + `cot.session`；本地模式不登录。
- 改包名/API_URL/storage key/文案/图标；删 scheduler UI。
- 侧边栏聊天换成 `@cot/chat-ui`；实现 LocalTransport；本地模式回归。

### F. Cot 桥与模式

- shared 契约、BrowserHost、ticket、路由、工具、审批。
- 扩展 bridge：连接、命令分发、能力上报。
- CotTransport、模式切换、历史、审批卡片、当前页上下文。

### G. 功能与 Firefox

- Summary/Scraper/Bookmarks 的 UI 全部换成 chat-ui 的
  `ActionBar/TableCard/SavedPromptList`；删除旧展示组件；两种 transport
  渲染同一套。
- 业务逻辑保留：本地用 `longContentService`/`directLLMService`，Cot 走
  `/chat`；i18n 品牌 key 替换。
- BrowserDriver 抽象；Chrome 包装现有引擎；Firefox DOM driver；
  manifest、event page、sidebar、回调、xpi。
- 本地 Agent 改走 BrowserDriver；Firefox 不支持的能力隐藏/报错。

### H. 清理与验收

- 拆超长文件、清 `any`、过 `bun run check`。
- 构建产物 grep 品牌；manifest 权限最小化；CSP 检查。
- 文档：根 AGENTS、`apps/extension/AGENTS.md`、`apps/web/README.md`、
  `packages/chat-ui/README.md`、`docs/architecture.md`、ADR 更新
  “一个 Web + 两个 Worker + 共享 Chat UI”。

## 十、验收清单

**Web（一个应用）**

- [ ] `/`、`/pricing`、`/blogs`、`/docs`、`/integrations`、`/legal`、
      `/login`、`/dashboard`、`/settings` 全部可用。
- [ ] `/app`、`/app/chat`、`/app/inbox`、`/app/tasks`、`/app/settings` 可用。
- [ ] 聊天流、历史、审批、附件、收件箱、任务、设置不回归。
- [ ] 登录/退出同源生效；旧 URL 301；SEO/sitemap 正确。
- [ ] 全站只有一个 Cot 账号；没有 NextAuth/D1/站点 token/tRPC 用户表。
- [ ] 无 D1/NextAuth/Stripe 运行时依赖；dashboard/settings 数据来自 Cot。

**Chat UI**

- [ ] Web 与扩展侧边栏使用同一套 `@cot/chat-ui` 组件。
- [ ] Cot 模式：流式、工具卡片、审批、历史、停止/重试。
- [ ] 本地模式：流式、停止、错误、任务步骤；不与 Cot 模式串数据。
- [ ] Summary 是聊天消息；Scraper 用 `TableCard`；Bookmarks 用
      `SavedPromptList`；没有旧 `ScraperMode`/`BookmarkList`。

**服务端**

- [ ] API 路径由 `apps/server` 处理；页面由 Next 处理；WS upgrade 正常。
- [ ] `/extension` 连接、browser 工具、审批、无人值守剔除正常。
- [ ] `/account/overview`、CORS、ticket、Web Push 链接正常。

**扩展（Chrome）**

- [ ] 本地模式：Agent、模型 Key、历史、Scraper、书签、i18n 全部可用；
      没有登录/注册入口，不产生账号。
- [ ] Cot 模式：与 Web 同一个 Cot 账号；登录、聊天流、历史、审批、当前页
      上下文可用。
- [ ] 扩展存储里只有 `cot.session` 一套 token；没有 onpiste token/tRPC。
- [ ] Scraper：识别/切换/分页/去重/CSV/XLSX，结果在聊天内。
- [ ] 长文：总结/问答，超长提示。
- [ ] 书签：增删改排序、点击填入。
- [ ] debugger 权限、连接/断开、错误态正常。

**扩展（Firefox）**

- [ ] xpi 安装；event page；sidebar。
- [ ] 登录回调、聊天、总结、Scraper、书签可用。
- [ ] 不支持的能力隐藏；普通站点点击/输入可用。
- [ ] 明确提示“不等价于 Chrome 的强自动化”。

**工程**

- [ ] `bun run check` 全绿；web/server/extension 三个构建通过。
- [ ] 只有 4 个 workspace 包（`shared/chat-ui/ui/tsconfig`）；扩展内没有
      `@onpiste/*` 子包。
- [ ] 代码里搜索不到 `authSyncService`、`extensionAuthStore`、`trpcClient`、
      `externally_connectable`、`usageSyncService`。
- [ ] 无 onpiste package/license 文件；`THIRD_PARTY_NOTICES.md` 完整。
- [ ] manifest 权限最小化；CSP 无远程代码。

## 十一、风险与边界

1. **Chat UI 抽取是本次最大的跨模块改动**：Web 和扩展都要改，必须先抽包再替换；
   否则会出现两套聊天 UI。
2. **账号残留**：扩展里可能还有 onpiste 的 auth/tRPC/usage/gateway 初始化；
   必须彻底删除，避免两套 token 并存。账号只有一个：Cot `google:<id>`。
3. **LocalTransport 的映射**：onpiste 的 `AgentEvent/Message` 与 Cot 的
   `UIMessage` 不是一一对应；工具步骤、审批、错误要定义映射规则，映射不了的
   显示原始步骤。
4. **Web 合并**：Cot 助手从 Vite 迁入 Next，路由、client components、CSS、
   service worker、Web Push 链接都要动；不是搬文件。
5. **Scraper 的结果数据流**：`TableCard` 只把预览给模型，完整表留在扩展；
   翻页、导出、继续抓取要设计命令/事件，避免把整张表塞进上下文。
6. **Summary/Scraper 的本地映射**：本地 Agent 的输出要映射成 `UIMessage`
   的 `data-table`/文本 part；映射规则要先定，否则 UI 会出现两种消息形状。
7. **两个 Worker 同域**：API 路径与 Next 页面的优先级、WebSocket upgrade、
   cookie 需要 staging 验证；单域 + `/app` 已定，`api.` 只作故障退路。
8. **Firefox 本地模式**：本地 Agent 必须改走 `BrowserDriver`；DOM driver 能力
   有限，复杂站点成功率低。这是 API 限制，不是实现问题。
9. **许可**：`THIRD_PARTY_NOTICES.md` 要逐项核对来源和版本；不要漏
   Nanobrowser/browser-use/xlab。
10. **Cot 代码规范**：onpiste 有大量 300+ 行文件和 `any`；不能长期目录豁免，
    验收前拆分/清理。
11. **三端一致**：根 AGENTS 要求 web/iOS 对齐；扩展的浏览器独有能力需在
    `apps/mobile/README.md` 和提交说明里注明例外。
12. **不再有计费**：本次只留页面壳、数据走 Cot；如果以后要 Stripe，再单独立项，
    不要把 D1/NextAuth 带回来。

## 十二、明确不做

- onpiste scheduler、定时任务 UI。
- `packages/mcp` 独立 MCP server 与 stdio 入口。
- `e2e/`、`ai-command/`。
- onpiste 品牌、域名、图标、文案、翻译署名、Apache license 文件。
- onpiste 的 D1/tRPC/NextAuth/Stripe 后端；Web 只留页面壳。
- 第二个 Web 应用、第二套用户表、第二套聊天 UI。
- Chrome Web Store 上架（本次自用/解压安装）。

## 十三、建议的开工顺序

本批次跳过 **B（Chat UI 抽取）**，优先做扩展侧：`apps/extension` 的
Summary/Scraper 桥、Bookmarks、Firefox；之后再回到 **C（Web 合并）** /
**D（API 拆分/同域路由）**，最后做 **F（Cot 模式 UI）** 和 **B（共享 Chat UI）**。
每一步都以“现有 Web 不回归、扩展本地模式不回归”为前提。

## 十四、当前进度

已落地的第一块（服务端 + 最小扩展客户端）：

- `packages/shared/src/extension.ts`：`EXTENSION_ROUTE`、ticket、命令/结果、
  capabilities、`PageText`/`ScrapeTable`、工具名清单；
  `AUTH_ROUTES.extensionTicket`。
- `apps/server/src/auth/extension.ts`：ticket 签发/校验、扩展来源 CORS；
  `auth/native.ts` 允许 Chrome 扩展 PKCE 回调，`/auth/token` 支持 CORS。
- `apps/server/src/agents/browser/host.ts`：`BrowserHost` DO，socket、hello、
  命令分发、超时、状态、ticket 单次消费；`tabs/read/scrape`。
- `apps/server/src/http/router.ts`：`/auth/extension-ticket`、`/extension`；
  ticket 在升级前消费，重放直接 401。`/extension/summarize` 用用户的
  Cot 模型生成 Markdown 摘要（`Assistant.summarizePage`）。
- 工具：`browserTabs`、`browserRead`、`browserScrape`，只在扩展在线时进入
  本回合工具集；`browserScrape` 还要求 driver 声明 `scrape` 能力。
- `apps/extension/`：Chrome/Firefox MV3 最小客户端。options 页填 Cot origin，
  PKCE 登录；background 负责 ticket、socket、hello、tabs/read/scrape、
  心跳、重连、`alarms` 唤醒；options 里的 Bookmarks 走本地
  `chrome.storage.local`，通过 background 的 message API 增删查。
  浏览器 API 走 `webextension-polyfill`；`build` 出 Chrome，
  `build:firefox` 出 `dist-firefox`（`background.scripts` + `options_ui`）。
- `apps/extension/src/sidepanel/`：React 侧边栏，Summary/Scraper 两张结果卡。
  Summary 调 `/extension/summarize` 并用 Markdown 渲染；Scraper 已迁移 onpiste
  ScraperMode 的选表/分页：`cot.tables` 列表、表格下拉选择、`cot.nextPage`
  下一页、`cot.loadMore` 滚动加载、累计行数、预览、下载 CSV。Chrome 用
  `side_panel`，Firefox 用 `sidebar_action`。
- `wrangler.jsonc` + `env.d.ts`：`BROWSER_HOST` binding、migration v7、
  `/extension`、`/extension/*` 进入 `run_worker_first`。

本地已验证：ticket 端点 200、合法 ticket 能升级 WebSocket、同一 ticket
二次连接 401、伪造 ticket 401、`browserTabs` 命令往返（扩展回传标签页，
HTTP 侧拿到结果）、Chrome 扩展回调被接受、`/auth/token` CORS；
`bun run format/lint/typecheck/knip/test` 全绿，扩展 `vite build` 通过。

校验命令：

```bash
bun run check
bun run --filter @cot/extension build
```

下一步（按 B→H，chat-ui 暂缓）：

1. 在真实 Chrome/Firefox profile 里验收登录、选表、下一页/滚动加载、bookmarks。
2. 补 XLSX 导出、站点自定义分页选择器；Firefox xpi 打包。
3. 把侧边栏两张卡并入 `packages/chat-ui`（等抽取后进行），改成聊天消息/工具卡片。
4. 再把 onpiste 的完整扩展能力（本地模式、Scraper AI 表头、i18n）迁入。
