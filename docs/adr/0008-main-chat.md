# ADR 0008: One main chat, and chats for a subject

- Status: accepted
- Date: 2026-12-24

## Context

Chats were all alike: the app opened on the last one used, so everyday talk
either piled up in whichever that was or scattered over many. A personal
assistant is mostly one running conversation; a separate chat is for
something specific.

## Decision

1. **Every account has one main chat**, a `Chat` agent like any other whose
   id is kept in the catalog (`chat_state` key `main`), made on first use.
   Existing chats stay as they are; the main chat starts empty.
2. **It is where everything without a chat of its own goes**: the app opens
   on it (unless another chat was used within the hour, so a reload doesn't
   lose the place), and Telegram and reports whose chat is gone land in it.
   Scheduled tasks keep their own chat.
3. **It always stays**: clients offer no rename, archive or delete for it.
   It leads `ChatPage.pinned`, flagged `main`, so older iOS builds list it
   too.
4. **The model sees its recent part only** (`recent-messages.ts`), cut in
   large steps to keep the prompt cache. Older messages are found with
   `searchChats`, which in the main chat also covers its own.

## Consequences

- The model has no summary of what it no longer sees; memory and search
  stand in. Think's compaction could add one later.
- The whole transcript is still sent to clients and reindexed after each
  turn, as for any chat. A main chat of many thousands of messages will need
  paging and an incremental index.
