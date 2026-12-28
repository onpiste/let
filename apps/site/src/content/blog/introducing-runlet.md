---
title: "Introducing Runlet: an AI assistant you own"
description: "Runlet is an open-source personal assistant that remembers you, runs your reminders, sorts your email and uses your browser, deployed to your own Cloudflare account in an afternoon."
date: 2026-11-30
keywords:
  - personal AI assistant
  - self-hosted AI assistant
  - open source AI assistant
  - Cloudflare Workers
  - AI browser extension
---

Most AI assistants live on someone else's servers, remember you only as long
as their product team allows, and stop at the edge of their app. Runlet is the
other way round: an assistant you deploy yourself, that keeps what you tell
it, and that meets you where you already are.

## What Runlet does

- **It remembers.** Tell it your partner's birthday or how you like your
  reports, and it keeps the fact. Mention "that trip we planned" and it finds
  the old chat.
- **It acts on time.** "Remind me in ten minutes to stretch" or "every
  morning at eight, tell me the weather" become tasks it runs on its own,
  with a notification on your phone or desktop.
- **It reads your mail.** Forward email to your assistant's address and it
  sorts each one with a one-line summary. Ask it to reply and you approve
  the draft before anything is sent.
- **It sits next to your browser.** The Chrome extension puts Runlet in the side
  panel: summarize the page, ask about it, run your own prompts on it, or let
  Runlet click and type for you, with your approval.
- **It is everywhere you are.** The same assistant and history on the web,
  iPhone, Telegram and Chrome.

## Why "yours" matters

Runlet runs entirely on Cloudflare: one Worker and a Durable Object per person.
Your chats, memories and keys stay in that account. It works with no extra
keys on Workers AI, or with your own OpenAI, Anthropic, Google or DeepSeek
key. A family or a small team can share one deployment, and each person still
gets a separate assistant.

## Try it

[Sign in](/auth/login) if this deployment has invited you, or fork the
source and have your own running by tonight.
