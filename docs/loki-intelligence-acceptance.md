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

## Three-milestone follow-up

| Requirement | Acceptance |
| --- | --- |
| Goal hierarchy | Partial. Goals can be assigned and detached from parents. Embedded PostgreSQL verified valid moves, rejection of cycles and rejection of parents from another user. Plans groups deadlines by calendar periods and provides period notes. Goal cards link to parents. A full tree view and progress rollups across descendants remain open. |
| Workspace | Partial. Added page moves and search over rendered text instead of editor JSON keys. Existing favorite, archive, restore, draft recovery and attachment controls remain available. Real Storage and conflict recovery across devices remain unverified. |
| Adaptive scheduling | Partial. Suggestions fit inside a user-defined work window and around available calendar events. Live calendar coverage and full-day workload validation remain open. |
| Blockers and recurring tasks | Partial. Delaying a task through the existing Tomorrow action counts actual date changes without deducting XP. Today can surface and dismiss a repeated delay, and suggests groups of recurring tasks by category. Blocker responses, scheduled batching and opportunity assessment remain open. |
| Beyond Tatva targets | Partial. Finance accepts one manually sourced target per month with a gap, required pace and optional workload estimate. Automatic metric ingestion and multiple targets per month remain open. |
| Reports and learned profile | Partial. Progress shows seven-day and monthly task completion and estimation accuracy. Settings shows inferred task durations, source, evidence count, confidence and latest measurement. Business, progress, blocker and pattern reports remain open. |
| Build and deterministic tests | Production build and 13 regression tests passed. |
| Live Auth, Realtime, Storage and finance | Untested. The Docker volume uses a storage driver that exhausted disk during image extraction. The isolated embedded PostgreSQL tests cover policy and SQL behavior with simulated authentication claims. They cannot establish Supabase Auth, Realtime or Storage behavior. |

The two additive migrations add parent validation and a postponement counter. No production migration was applied. To roll back application behavior, revert the implementation commits. If the SQL is later applied, remove the hierarchy triggers before removing their function. Export newly entered links and counts before considering removal of either column. Existing data was not rewritten by these migrations.

The latest fixture browser run passed at 360, 390 and 430 pixels and on desktop. It verified four check-in saves, one saved task capture per viewport and Workspace draft recovery after disconnect. Desktop also completed a task, collected the resulting achievement when shown and saved separate personal and business expenses. Automated workflow elapsed time was 2.3–2.7 seconds on mobile and 8.3 seconds on desktop. This excludes human decisions and any live network latency. I visually reviewed screenshots of the five primary routes at 390 pixels and desktop. A complete legacy-route and interactive-state review remains open.
