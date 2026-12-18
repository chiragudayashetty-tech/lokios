# LokiOS 2.0 implementation status

This branch is work in progress and is not ready for production review or deployment.

## Implemented

- Stop automatic habit failure backfill and startup XP cleanup/backfill. Protocol page visits no longer rewrite XP history. Shared app/MCP awards reject negative amounts; interrupted focus and overdue task completion have no penalty. Sleep awards use positive components. A database function migration additionally rejects negative awards and preserves existing negative rows; it has not been applied.
- Rest bookings no longer require earned days or a booking horizon. The pre-existing active hiatus remains in effect.
- Five primary navigation destinations, a compact Today view with up to three chosen priorities and essentials, quick capture, a simplified Progress view, and a Plans view that uses existing goals and task associations. The old Today view remains at `/today/classic`.
- Workspace pages use Tiptap (MIT-licensed packages) and a new owner-scoped table. The initial editor supports formatted text, lists, checklists, quotes and code, autosave, optimistic version checks, a local unsaved draft, nested page creation, search, and recoverable archive. Existing task and idea views remain canonical.
- The supplied artwork is used on Today and Progress. Mobile and desktop fixture screenshots are in `tests/artifacts/`.

## Remaining before release

- Plans does not yet implement the requested flexible annual-to-weekly hierarchy, targets, document associations or complete archive/recovery flows. It currently exposes existing goal editing and task-based counts.
- Workspace lacks revision history, full hierarchy navigation/reorder, favorites, tables, attachments/images, links/backlinks, Markdown import/export, and conflict resolution beyond preserving the draft and reporting a conflict. Its SQL and RLS have not been exercised against a real isolated Postgres/Supabase instance.
- Quick capture does not parse natural language or provide an offline queue for every record type. Today does not yet expose calendar items, rescheduling or an evening summary. Mobile swipe gestures and full accessibility, offline, keyboard and finance regression checks remain.
- The incentive audit is incomplete: verify direct SQL/RPC, connector, cron, fallback and every undo path with realistic existing history, concurrent actions and cross-device sync. SQL migration prerequisites must be checked against the target schema.
- Browser smoke tests use a local in-memory fixture, a test session and a simulated post-hiatus date. They do not establish authentication, persistence, RLS or network behavior against Supabase.

## Migrations and rollback

`20261218_workspace_documents.sql` creates a new RLS-protected table; `20261218_non_punitive_xp.sql` replaces XP functions without rewriting ledger rows. Neither was applied here. Review prerequisites and test on a disposable database first. Reverting application code restores the old UI but does not undo user actions. Reverting the XP function migration requires restoring the previous function definitions; dropping the workspace table would destroy newly created documents, so export them first and do not drop it as a routine rollback.
