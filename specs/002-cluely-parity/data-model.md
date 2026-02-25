# Data Model: Cluely Parity — Full Functional Overhaul

**Feature**: 002-cluely-parity | **Date**: 2026-02-24 (updated 2026-02-26)

## New Entities

### Mode

A named configuration combining a system prompt, quick actions, and UI labels for a specific use case (Interview, Sales, Student, General, or custom).

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | TEXT | PRIMARY KEY, UUID | Unique identifier |
| `user_id` | TEXT | NOT NULL, FK → users | Owner (Supabase UID) |
| `name` | TEXT | NOT NULL | Display name (e.g., "Interview", "Sales") |
| `description` | TEXT | NULLABLE | Short description of the mode's purpose |
| `system_prompt_id` | TEXT | NULLABLE, FK → system_prompts | Associated system prompt template |
| `quick_actions` | TEXT (JSON) | NOT NULL, DEFAULT '[]' | Ordered JSON array of quick action objects |
| `is_built_in` | INTEGER | NOT NULL, DEFAULT 0 | 1 for built-in modes (Interview/Sales/Student/General), 0 for custom |
| `is_active` | INTEGER | NOT NULL, DEFAULT 1 | Whether this mode appears in the selector |
| `sort_order` | INTEGER | NOT NULL, DEFAULT 0 | Display order in mode selector |
| `created_at` | TEXT | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Creation timestamp (ISO 8601) |
| `updated_at` | TEXT | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Last modification timestamp |

**Quick Action JSON schema** (clarified 2026-02-26: minimal `{ label, prompt }` pair; `id` and `icon` are optional UI hints):
```json
[
  {
    "label": "STAR my answer",
    "prompt": "Structure my previous response using the STAR method (Situation, Task, Action, Result). Use the conversation context to fill in details.",
    "id": "star-my-answer",
    "icon": "star"
  }
]
```

**Indexes**:
- `idx_modes_user_id` on `(user_id)`
- `idx_modes_user_active` on `(user_id, is_active)`

**Validation rules**:
- `name` must be 1-100 characters
- `quick_actions` must be valid JSON array with 0-10 items
- `is_built_in` modes cannot be deleted by users (soft-delete via `is_active = 0`)
- `system_prompt_id` must reference an existing system prompt owned by the same user, or NULL

**State transitions**: None — modes are static configuration entities with no lifecycle states.

**Sync**: Syncable to Supabase. Included in sync_queue on write. Pulled on login.

---

### ShortcutBinding (localStorage only — not in SQLite)

User-customizable keyboard shortcut bindings stored in frontend localStorage.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `action_id` | string | PRIMARY KEY | Action identifier (e.g., "toggle_window", "focus_input") |
| `key_combination` | string | NOT NULL | Shortcut string (e.g., "Ctrl+\\", "Cmd+Shift+I") |
| `enabled` | boolean | NOT NULL, DEFAULT true | Whether this shortcut is active |

**Storage**: `localStorage.setItem('imax_shortcut_bindings', JSON.stringify(bindings))`

**Rationale for localStorage**: Shortcuts are device-specific (different keyboards, OS), not synced across devices. Consistent with constitution III (ephemeral UI state in localStorage).

**Default bindings** (Windows/Linux):

| Action | Default Key | Description |
|--------|-------------|-------------|
| `toggle_window` | `Ctrl+\` | Show/hide all IMAx windows |
| `toggle_dashboard` | `Ctrl+Shift+D` | Show/hide dashboard window |
| `focus_input` | `Ctrl+Shift+I` | Focus overlay input field |
| `move_window_up` | `Ctrl+Up` | Move overlay up ~12px |
| `move_window_down` | `Ctrl+Down` | Move overlay down ~12px |
| `move_window_left` | `Ctrl+Left` | Move overlay left ~12px |
| `move_window_right` | `Ctrl+Right` | Move overlay right ~12px |
| `toggle_recording` | `Ctrl+Shift+R` | Start/stop audio recording |
| `screenshot` | `Ctrl+Shift+S` | Trigger screenshot capture |
| `toggle_system_audio` | `Ctrl+Shift+A` | Toggle system audio capture |
| `toggle_keep_engaged` | `Ctrl+K` | Toggle Keep Engaged mode |

**Default bindings** (macOS): Same actions with `Cmd` replacing `Ctrl`.

---

### ResponseSettings (localStorage only — not in SQLite)

User preferences for AI response behavior.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `response_length` | string | "short" \| "medium" \| "long" \| "auto" | Response verbosity |
| `language` | string | ISO language name | Response language (default: "English") |
| `auto_scroll` | boolean | DEFAULT true | Auto-scroll during streaming |

**Storage**: `localStorage.setItem('imax_response_settings', JSON.stringify(settings))`

**Effect**: Response length and language are prepended to the system prompt before each AI request:
- Short: "Keep your response concise: 2-4 sentences maximum."
- Medium: "Keep your response moderate: 1-2 paragraphs."
- Long: "Provide a comprehensive, detailed response. Be thorough."
- Auto: No length instruction added.
- Language: "Respond in {language}." (only added when not English)

---

## Modified Entities

### Conversation (existing)

| Field | Change | Details |
|-------|--------|---------|
| `mode` | **ADD column** | TEXT, DEFAULT 'general'. Records which mode was active when the conversation was created. Used for filtering conversations by mode in the dashboard. |

**Migration**: `ALTER TABLE conversations ADD COLUMN mode TEXT DEFAULT 'general';`

---

### SystemPrompt (existing)

| Field | Change | Details |
|-------|--------|---------|
| `mode` | **ADD column** | TEXT, DEFAULT 'general'. Tags prompts by intended mode for filtering. |

**Migration**: `ALTER TABLE system_prompts ADD COLUMN mode TEXT DEFAULT 'general';`

**Note**: The existing `system_prompts` table already has `id`, `user_id`, `name`, `content`, `is_default`, `created_at`, `updated_at`. The `mode` column enables the modes feature to pre-filter prompts by context.

---

## Overlay Window State (Rust-side, ephemeral)

These are not persisted entities but document the overlay window creation parameters critical for the P0 fix.

| Property | Value | Notes |
|----------|-------|-------|
| `label` | `"overlay"` | Window label for routing |
| `url` | `/` | Same origin as main, routes via `main.tsx` label check |
| `inner_size` | 560×620 | Default overlay dimensions |
| `min_inner_size` | 480×500 | Minimum resize constraints |
| `decorations` | `true` | Has title bar (draggable) |
| `resizable` | `true` | User can resize |
| `content_protected` | `true` | Invisible to screen capture |
| `always_on_top` | `true` | **MUST be set** (was missing — P0 fix) |
| `visible` | `false` | Starts hidden, shown after 300ms init delay |
| `close_handler` | Hide + re-show dashboard | Prevents window destruction |

**Position**: Defaults to centered below `main` bar on first open. User can drag to any position on any monitor. Position resets each session.

---

## Entity Relationship Summary

```text
Mode ──────┐
  │        │ system_prompt_id (FK, nullable)
  │        ▼
  │    SystemPrompt
  │
  │    quick_actions (JSON, embedded)
  │
  └──── user_id ────► Supabase Auth User

Conversation
  └──── mode (TEXT, denormalized label)

ShortcutBinding ──── localStorage (device-local)
ResponseSettings ──── localStorage (device-local)
```

## SQLite Migration

```sql
-- Migration: 004_add_modes_and_mode_columns.sql

-- New modes table
CREATE TABLE IF NOT EXISTS modes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    system_prompt_id TEXT,
    quick_actions TEXT NOT NULL DEFAULT '[]',
    is_built_in INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%f', 'now')),
    FOREIGN KEY (system_prompt_id) REFERENCES system_prompts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_modes_user_id ON modes(user_id);
CREATE INDEX IF NOT EXISTS idx_modes_user_active ON modes(user_id, is_active);

-- Add mode column to conversations
ALTER TABLE conversations ADD COLUMN mode TEXT DEFAULT 'general';

-- Add mode column to system_prompts
ALTER TABLE system_prompts ADD COLUMN mode TEXT DEFAULT 'general';
```

## Supabase Migration

```sql
-- Migration: 004_add_modes_table.sql (Supabase)

CREATE TABLE IF NOT EXISTS modes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    system_prompt_id UUID REFERENCES system_prompts(id) ON DELETE SET NULL,
    quick_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_built_in BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE modes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own modes"
    ON modes FOR SELECT
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create their own modes"
    ON modes FOR INSERT
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update their own modes"
    ON modes FOR UPDATE
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete their own modes"
    ON modes FOR DELETE
    USING ((SELECT auth.uid()) = user_id);

-- Add mode column to conversations
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS mode TEXT DEFAULT 'general';

-- Add mode column to system_prompts
ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS mode TEXT DEFAULT 'general';

-- Index
CREATE INDEX IF NOT EXISTS idx_modes_user_id ON modes(user_id);
```

## Built-In Mode Seed Data

```sql
-- Seeded on first launch per user (in database_service.py ensure_schema)
-- user_id is populated at runtime from authenticated user

INSERT OR IGNORE INTO modes (id, user_id, name, description, quick_actions, is_built_in, sort_order) VALUES
('mode-interview', ?, 'Interview', 'Real-time interview coaching with STAR method guidance',
 '[{"id":"what-should-i-say","label":"What should I say?","prompt":"Based on the conversation context, suggest what I should say next. Be concise and natural.","icon":"message-circle"},{"id":"star-my-answer","label":"STAR my answer","prompt":"Structure my previous response using the STAR method (Situation, Task, Action, Result).","icon":"star"},{"id":"follow-up","label":"Follow-up questions","prompt":"Generate 3 likely follow-up questions the interviewer might ask based on this conversation.","icon":"help-circle"},{"id":"recap","label":"Recap","prompt":"Summarize the key points discussed so far in this interview.","icon":"list"}]',
 1, 0),

('mode-sales', ?, 'Sales', 'Sales call assistance with objection handling and positioning',
 '[{"id":"handle-objection","label":"Handle objection","prompt":"The prospect raised an objection. Provide counter-arguments and reframing suggestions based on the conversation.","icon":"shield"},{"id":"competitive-positioning","label":"Competitive positioning","prompt":"Provide competitive positioning points relevant to this sales conversation.","icon":"target"},{"id":"pricing-guidance","label":"Pricing guidance","prompt":"Suggest pricing discussion strategies based on the conversation context.","icon":"dollar-sign"},{"id":"meeting-recap","label":"Meeting recap","prompt":"Generate a structured meeting recap with action items from this sales conversation.","icon":"clipboard"}]',
 1, 1),

('mode-student', ?, 'Student', 'Study companion for lectures, concepts, and active recall',
 '[{"id":"explain-concept","label":"Explain this concept","prompt":"Explain the concept being discussed in simple terms with analogies. Use the conversation context.","icon":"lightbulb"},{"id":"give-examples","label":"Give me examples","prompt":"Provide 3 concrete examples that illustrate the concept being discussed.","icon":"book-open"},{"id":"quiz-me","label":"Quiz me","prompt":"Generate 3 quiz questions based on the material discussed so far. Include answers.","icon":"help-circle"},{"id":"summarize","label":"Summarize so far","prompt":"Create study notes summarizing the key concepts covered in this session.","icon":"file-text"}]',
 1, 2),

('mode-general', ?, 'General', 'General-purpose AI assistant',
 '[{"id":"assist","label":"Assist","prompt":"Help me with the following based on our conversation context.","icon":"sparkles"},{"id":"what-should-i-say","label":"What should I say?","prompt":"Suggest what I should say next based on the conversation.","icon":"message-circle"},{"id":"follow-up","label":"Follow-up questions","prompt":"Generate relevant follow-up questions.","icon":"help-circle"},{"id":"recap","label":"Recap","prompt":"Summarize the conversation so far.","icon":"list"}]',
 1, 3);
```
