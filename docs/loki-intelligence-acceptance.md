# Loki Intelligence acceptance status

This increment uses existing tasks, goals and profile settings. Today shows deterministic deadline and active-goal suggestions. Explicitly chosen tasks take precedence. Estimates use the existing task estimate or the median of up to 20 measured, similar completed tasks if at least three are available. Today shows comparison counts and confidence. Settings allows users to adjust ranking weights and buffer, disable duration inference or automatic ranking, and reset overrides. The capacity calculation requires an optional user-provided number of minutes and shows what fits, what exceeds capacity and where effort is unknown.

Sleep logging no longer awards or revokes XP through the app or connector. Journal and sleep records no longer qualify for new legacy badges. Existing badge definitions and historical records are retained.

| Check | Status |
| --- | --- |
| Deadline classification, priority conflicts, sparse duration evidence, user overrides, capacity and 30-day return | Nine combined tests passed, including incentive regression tests |
| Sleep write preserves XP | Passed with a fixture that rejects any XP operation |
| Next production build | Passed with placeholder Supabase settings |
| Targeted lint | Passed for changed engine, Today, settings component and sleep paths |
| Isolated Auth, RLS, cross-device and finance | Open. Disposable stack image provisioning did not complete during verification |
| Remaining Plans and Workspace | Explicit planning hierarchy, attachment authorization tests and complete editor acceptance remain open |
| Remaining intelligence | Calendar-derived scheduling, dependencies, postponement detection, recurring batching, business targets, idea assessment, reports and optional catch-up remain open |
| Human daily workflow timing | Open. Browser automation measures scripted entry and fixture responses |

No database migration is required by this increment. To roll back the UI and behavior, revert the implementation commit. Profile overrides are stored in the existing settings JSON and historical data was not rewritten.

## Follow-up verification

| Requirement | Result |
| --- | --- |
| Disk space | Workspace writes recovered. PostgreSQL container extraction still exhausted Docker's disk allocation. No user projects, volumes or databases were removed. |
| Workspace document RLS | Passed against isolated embedded PostgreSQL. Owner edits succeeded. Cross-user reads, updates and inserts were denied. Cross-owner parent links were rejected. Authentication claims were simulated. |
| Real Supabase Auth, cross-device synchronization and finance | Untested in this increment. Embedded PostgreSQL does not run the Supabase Auth, API or Realtime services. |
| Editable Plans | Annual, quarterly, monthly and weekly calendar periods now accept titles and notes in profile settings. Existing goals remain deadline-grouped. Explicit parent-child goals and cross-device conflict coverage remain open. |
| Workspace editor | Existing editor retained. Additional editor and attachment acceptance remains open. |
| Calendar suggestions | Deterministic fixtures passed for overlapping commitments, available gaps, buffer and overflow. Suggestions require an optional working window. No calendar events are written. Live calendar coverage remains untested. |
| Blockers, recurring batching, business targets, reports and behavioural profile | No new acceptance coverage. The existing ranking controls and duration evidence remain available. |
| Visual review | No fresh full desktop or mobile visual review was performed for this increment. |

The follow-up uses existing profile settings and requires no migration. Reverting the new commits removes the UI and scheduling behavior. Saved period notes remain in profile settings. The RLS test runs in a rollback transaction on a disposable database.
