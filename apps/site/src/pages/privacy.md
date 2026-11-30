---
layout: ../layouts/legal.astro
title: Privacy
description: What this Cot deployment stores about you, where, and who can see it.
updated: November 30, 2026
---

<!-- If you run your own Cot, review this page for your situation (and your
     jurisdiction) before you publish it. -->

This Cot assistant runs on its operator's own Cloudflare account. This page
says what it keeps and why.

## What is stored

- **Your Google profile**: name, email and picture, from signing in with
  Google. They identify you and decide which assistant you reach.
- **What you tell your assistant**: chats, the facts it remembers, reminders
  and scheduled tasks, skills, settings, and files you attach.
- **Email sent to your assistant's address**, if you use the inbox.
- **API keys you add** for other models or services. They stay on the server;
  the app only ever shows their last four characters.

Each person's data lives in a separate Durable Object in the operator's
Cloudflare account. It is not sold or shared, and it is not used to train
models.

## Who processes it

- **Cloudflare** hosts the app and runs Workers AI.
- **The model provider you choose** (for example OpenAI or Anthropic)
  receives your messages when you pick it in Settings.
- **Google** handles sign-in.
- **Connectors you add** (MCP servers, Telegram) receive what you send them.

## The browser extension

The Chrome extension sends a page's text to your assistant only when you ask
about that page, turn on auto-summary, or approve Cot using your browser.

## Your choices

You can delete chats and reminders in the app, and ask your assistant to
forget anything it remembers. To remove everything, ask the operator of this
deployment to delete your assistant.

## Analytics

This site's public pages may use Google Tag Manager when the operator turns
it on. The app itself does not track you.
