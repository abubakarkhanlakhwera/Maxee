# Maxee

**Live Meeting Intelligence for Windows** — a free, open-source AI assistant that lives in an ambient overlay bar at the top of your screen. Ask questions, get streaming answers, and keep context across a conversation, all without breaking your flow during interviews, sales calls, lectures, and study sessions.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows-0078D6.svg)](#)
[![Built with Tauri](https://img.shields.io/badge/Built%20with-Tauri-FFC131.svg)](https://tauri.app)

> 🌐 **Web demo:** https://im-ax-001.vercel.app

---

## What is Maxee?

Maxee is an always-on-top assistant that feels like a built-in OS utility rather than a separate app. It appears as a thin bar (~600×54 px) pinned to the top-center of your screen. Type a question, press Enter, and the bar expands into a popover where the AI response streams in real time. Press Escape and it collapses back to a thin bar.

It's designed for real-time assistance during live conversations, with first-class stealth, global keyboard shortcuts, and contextual "modes" tuned for different situations.

---

## Features

- **Collapsed-bar overlay** — An unobtrusive ~54px bar that expands to a ~600px popover on demand and collapses again when you're done.
- **Real-time streaming responses** — Answers stream in live from your chosen AI provider and model.
- **Keep Engaged (multi-turn) mode** — Toggle with `Ctrl+K` to preserve conversation history so follow-up questions stay in context. A thread badge shows the message count.
- **Global keyboard shortcuts** — Drive everything from the keyboard: toggle visibility, focus the input, move the bar, and more, without ever touching the mouse.
- **Comprehensive stealth mode** — Content protection hides Maxee from screen recordings and screen shares, invisible-cursor mode hides the OS cursor over the overlay, and optional taskbar/Alt-Tab hiding keeps it out of the task switcher.
- **Contextual modes & quick actions** — Extensible modes (e.g. interview, sales, lecture, study) provide tailored quick-action prompts. Modes are designed to be easily added.
- **Real-time system audio transcription** — Captures system audio via WASAPI loopback (Windows) and transcribes it live into the overlay's Transcript tab. No manual device setup required.
- **Cost tracking** — Real-time monitoring and logging of API usage and costs across your configured AI providers.
- **Per-user cloud sync** — Conversations, prompts, provider configs, and settings sync per user through Supabase with last-write-wins conflict resolution, while working offline against a local SQLite database.
- **Separate dashboard window** — A dedicated window for managing settings, history, and configuration.
- **Cross-platform foundation** — Desktop app built with Tauri, plus a web build for development and demos.

---

## Stealth & Privacy

Maxee is built so it stays invisible when you need it to:

- **Content protection** makes all Maxee windows appear as blank/transparent regions in screen recordings and shares (Zoom, Teams, Meet, OBS, etc.).
- **Invisible cursor** hides the OS cursor over the overlay so no interaction is visible on a shared screen.
- **App-icon stealth** keeps Maxee out of the taskbar and Alt-Tab switcher.
- **Quick hide** instantly vanishes every Maxee window with a single global shortcut.

> API keys are **device-local only** (stored in local SQLite) and are never synced to the cloud. You re-enter keys on each new device.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Enter` | Send the typed question / expand the popover |
| `Esc` | Collapse the bar / dismiss the popover |
| `Ctrl+K` | Toggle **Keep Engaged** (multi-turn) mode |
| `Ctrl+\` | Show / hide all Maxee windows instantly (quick hide) |
| `Ctrl+Shift+I` | Focus the overlay input field |
| `Ctrl+Shift+D` | Show / hide the dashboard window |
| `Ctrl+Arrow keys` | Nudge the overlay position |

> Shortcuts are configurable in **Settings → Shortcuts** (use `Cmd` in place of `Ctrl` on macOS builds).

---

## Tech Stack

**Frontend**
- React 19
- Next.js 16 (web app)
- Vite (desktop bundling)
- Tauri (desktop application framework)
- Tailwind CSS 4
- Radix UI

**Backend & Services**
- Supabase (auth, sync, storage)
- Local SQLite (offline-first storage)
- Python sidecar (audio capture / transcription)
- Node.js runtime

**Tooling**
- TypeScript 5.8
- ESLint
- Rust (Tauri core)

---

## Project Structure
