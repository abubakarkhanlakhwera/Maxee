# IMAx-001 Development Guidelines

Auto-generated from all feature plans. Last updated: 2026-02-23

## Active Technologies
- Python 3.11+ (backend), TypeScript 5.8.3 (frontend), Rust (Tauri shell) + FastAPI 0.115.x, React 19.1, Tauri v2, Supabase Python SDK 2.12.x, aiosqlite 0.20.x, httpx 0.28.x, tiktoken 0.8.x, cryptography 44.x (001-offline-db-sync)
- SQLite via aiosqlite (local primary), Supabase PostgreSQL (cloud sync target) (001-offline-db-sync)
- TypeScript 5.8.3 (frontend), Rust 1.x (Tauri shell), Python 3.x (backend) + Tauri v2, React 19.1, FastAPI 0.115.6, Radix UI (11 packages), Zustand 5.0.3, aiosqlite 0.20.0, supabase-py 2.12.0 (002-cluely-parity)
- SQLite (local, 12 tables) + Supabase PostgreSQL (cloud, 10 tables with RLS) (002-cluely-parity)
- Rust 2021 edition, TypeScript 5.x, Python 3.11+ + Tauri v2 (desktop shell), React 19 (UI), FastAPI 0.115+ (backend sidecar), wasapi 0.19 (WASAPI loopback), xcap 0.0.14 (screenshots), tauri-plugin-global-shortcut v2 (shortcuts) (002-cluely-parity)
- SQLite via aiosqlite 0.20+ (local-first), Supabase PostgreSQL (cloud sync) (002-cluely-parity)

- Python 3.11+ (backend), TypeScript 5.8 (frontend) + FastAPI 0.115.6, aiosqlite (NEW), supabase-py 2.12.0, React 19, Tauri v2, shadcn/ui (001-offline-db-sync)

## Project Structure

```text
src/
tests/
```

## Commands

cd src; pytest; ruff check .

## Code Style

Python 3.11+ (backend), TypeScript 5.8 (frontend): Follow standard conventions

## Recent Changes
- 002-cluely-parity: Added Rust 2021 edition, TypeScript 5.x, Python 3.11+ + Tauri v2 (desktop shell), React 19 (UI), FastAPI 0.115+ (backend sidecar), wasapi 0.19 (WASAPI loopback), xcap 0.0.14 (screenshots), tauri-plugin-global-shortcut v2 (shortcuts)
- 002-cluely-parity: Added TypeScript 5.8.3 (frontend), Rust 1.x (Tauri shell), Python 3.x (backend) + Tauri v2, React 19.1, FastAPI 0.115.6, Radix UI (11 packages), Zustand 5.0.3, aiosqlite 0.20.0, supabase-py 2.12.0
- 001-offline-db-sync: Added Python 3.11+ (backend), TypeScript 5.8.3 (frontend), Rust (Tauri shell) + FastAPI 0.115.x, React 19.1, Tauri v2, Supabase Python SDK 2.12.x, aiosqlite 0.20.x, httpx 0.28.x, tiktoken 0.8.x, cryptography 44.x


<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
