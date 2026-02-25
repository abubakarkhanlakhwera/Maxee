# Implementation Plan: Cluely Parity — Full Functional Overhaul

**Branch**: `002-cluely-parity` | **Date**: 2026-02-26 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/002-cluely-parity/spec.md`

## Summary

Transform IMAx from a fixed-window app into a Cluely-style ambient AI assistant with a collapsed-bar overlay, independent session window, global keyboard shortcuts, comprehensive stealth, per-user Supabase sync, and contextual modes (Interview, Sales, Student, General). The implementation prioritizes: (P0) fixing the overlay session window to actually appear on Windows, (P1) wiring existing WASAPI loopback audio to a Transcript tab, (P1) removing deprecated dashboard pages, and (P2) building the full collapsed-bar + mode + shortcut system. The WASAPI audio capture and core Tauri window infrastructure already exist — this plan focuses on fixing what's broken, wiring what's disconnected, and building what's missing.

## Technical Context

**Language/Version**: Rust 2021 edition, TypeScript 5.x, Python 3.11+  
**Primary Dependencies**: Tauri v2 (desktop shell), React 19 (UI), FastAPI 0.115+ (backend sidecar), wasapi 0.19 (WASAPI loopback), xcap 0.0.14 (screenshots), tauri-plugin-global-shortcut v2 (shortcuts)  
**Storage**: SQLite via aiosqlite 0.20+ (local-first), Supabase PostgreSQL (cloud sync)  
**Testing**: Manual testing + `npx tsc --noEmit` + `cargo build` + `uvicorn backend.main:app` verification  
**Target Platform**: Windows 10/11 22H2+ (primary), macOS secondary  
**Project Type**: Desktop application (Tauri + React + FastAPI sidecar)  
**Performance Goals**: <2s first AI response, <200ms shortcut toggle, <10s sync on login  
**Constraints**: Offline-capable, all windows content-protected, invisible to screen capture, single-user per session  
**Scale/Scope**: Single-user desktop app, ~50 source files modified, 3 Tauri windows (main bar, overlay session, dashboard)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Free & Open Source | ✅ PASS | No paywalls, no telemetry, no license gates |
| II. Cost & Usage Tracking | ✅ PASS | Cost tracking remains in backend. Removed dedicated page, but data pipeline unchanged |
| III. Offline-First Local Storage | ✅ PASS | SQLite primary, Supabase optional sync, localStorage for ephemeral UI state |
| IV. Collapsed-Bar Overlay & Multi-Window | ✅ PASS | Main bar (~600×54), overlay session (separate always-on-top window), dashboard (separate). Window-label routing in main.tsx |
| V. Multi-Provider Support | ✅ PASS | No provider changes. All existing providers remain |
| VI. Graceful Tauri Degradation | ✅ PASS | Dynamic `import()` for Tauri APIs, browser fallback in handleSessionToggle |
| VII. Simplicity & YAGNI | ✅ PASS | Flat modes table with JSON quick_actions. No new abstractions. Reuses existing speaker/ module |
| VIII. Supabase Auth & Gating | ✅ PASS | Auth required before features. overlay reads auth from shared localStorage |
| IX. Stealth & Content Protection | ✅ PASS | `content_protected(true)` on all windows, invisible cursor mode, app icon visibility toggle, instant hide shortcut |
| X. Global Shortcuts | ✅ PASS | `tauri-plugin-global-shortcut` v2, centralized Rust handler, user-configurable bindings |
| XI. Interview & Sales Optimization | ✅ PASS | 4 built-in modes (Interview, Sales, Student, General) + custom. Mode-specific quick actions and system prompts |
| XII. Per-User Data Isolation | ✅ PASS | All queries scoped by user_id, RLS on all Supabase tables, user access token for sync |
| XIII. Windows-First Debugging | ✅ PASS | Windows primary target. Layered diagnosis (Tauri/Rust → React/TS → FastAPI → Supabase). Build verification after every fix |

**Gate result**: ALL PASS. No violations requiring justification.

**Post-design re-check (Phase 1)**:

| Principle | Status | Notes |
|-----------|--------|-------|
| IV. Collapsed-Bar Overlay | ✅ PASS | Overlay session window now includes `always_on_top(true)`. Independent draggable window. |
| IX. Stealth | ✅ PASS | Overlay inherits `content_protected(true)`. Always-on-top doesn't leak to screen capture. |
| VII. Simplicity | ✅ PASS | Page removal simplifies dashboard. No new abstractions added. Audio wiring reuses existing hook. |

## Project Structure

### Documentation (this feature)

```text
specs/002-cluely-parity/
├── plan.md              # This file
├── research.md          # Phase 0 output (updated 2026-02-26)
├── data-model.md        # Phase 1 output (updated 2026-02-26)
├── quickstart.md        # Phase 1 output (updated 2026-02-26)
├── contracts/
│   ├── rust-commands.md # Tauri IPC command contracts (updated 2026-02-26)
│   └── frontend-events.md # Frontend event & routing contracts (updated 2026-02-26)
├── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
└── checklists/          # Phase 2 output
```

### Source Code (repository root)

```text
IMAx/
├── src-tauri/src/
│   ├── lib.rs           # MODIFY: overlay always_on_top, 300ms delay, command registration
│   ├── window.rs        # MODIFY: move_window support for overlay, position helpers
│   ├── shortcuts.rs     # CREATE: centralized shortcut handler (adapt from pluely reference)
│   ├── capture.rs       # EXISTS: screen capture (may need minor updates)
│   └── speaker/         # EXISTS: WASAPI loopback (no changes needed)
│       ├── mod.rs
│       ├── windows.rs
│       └── commands.rs
├── src-tauri/
│   ├── Cargo.toml       # VERIFY: all deps present (confirmed)
│   ├── tauri.conf.json  # MODIFY: main window → 600×54, decorations=false, transparent, alwaysOnTop
│   └── capabilities/
│       └── default.json # MODIFY: add window permissions, global-shortcut permission
├── src/
│   ├── main.tsx         # MODIFY: window-label routing (main/overlay/dashboard/capture-overlay)
│   ├── components/
│   │   ├── OverlayBar.tsx    # CREATE: collapsed bar component (~54px)
│   │   ├── ModeSelector.tsx  # EXISTS: mode selection dropdown
│   │   └── TranscriptPanel.tsx # CREATE: real-time transcription display
│   ├── hooks/
│   │   ├── useSystemAudio.ts # EXISTS: WASAPI audio hook (no changes)
│   │   ├── useWindow.ts      # MODIFY: wire to real Rust commands
│   │   └── useShortcuts.ts   # CREATE: shortcut config management
│   ├── pages/
│   │   ├── app/index.tsx     # MODIFY: add TranscriptPanel, system audio toggle
│   │   └── dashboard/        # MODIFY: remove deleted page links
│   ├── routes/
│   │   └── index.tsx         # MODIFY: remove /system-prompts, /cost-analytics, /audio routes
│   └── contexts/
│       └── session.context.tsx # EXISTS: session state management
├── backend/
│   ├── routers/
│   │   └── modes.py     # EXISTS: mode CRUD endpoints
│   ├── models/
│   │   └── modes.py     # EXISTS: mode Pydantic models
│   ├── services/
│   │   └── database_service.py # MODIFY: add modes table to schema, seed built-in modes
│   └── migrations/
│       └── 004_add_modes_table.sql # EXISTS: modes migration
└── pluely/src-tauri/src/  # READ-ONLY REFERENCE
    ├── shortcuts.rs       # 660 lines — reference for shortcut system
    ├── window.rs          # 225 lines — reference for window management
    └── capture.rs         # 310 lines — reference for screen capture
```

**Structure Decision**: Hybrid desktop application. Frontend (`src/`) renders different component trees per Tauri window label. Rust layer (`src-tauri/src/`) handles window management, shortcuts, audio capture, and screen capture. Python backend (`backend/`) runs as sidecar for AI completions, data persistence, and transcription. Pluely codebase is a read-only reference — patterns adapted, not copied.

## Complexity Tracking

> No constitution violations detected. No justifications needed.
