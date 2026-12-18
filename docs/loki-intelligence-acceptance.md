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
