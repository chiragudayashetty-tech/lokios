# LokiOS release certificate

**Verdict: hold for release.** The branch is available for code and fixture review. The live integration gates below remain open.

| Requirement | Status and evidence |
| --- | --- |
| Goal progress hierarchy | Implemented in Plans and Workspace. Each eligible task and milestone counts once for each ancestor. Cancelled and failed work is excluded. A fixture covers an annual-to-descendant rollup. |
| Ideas inbox | Partial. Captured ideas are visible in Tasks Inbox. Assessment explains possible active-goal title matches and known manual capacity, flags unknown effort, and opens an editable task draft. Opportunity value and urgency comparisons remain unimplemented. |
| Behavioural profile | Partial. Inspectable category and difficulty duration cohorts show evidence, confidence and last observation. Cohort corrections override recorded medians, while explicit task estimates take precedence. Other behavioural dimensions are incomplete. |
| Weekly and monthly reports | Partial. Includes task counts, measured estimation errors, completed goals and milestones, and manually recorded monthly business targets. Broader blocker and work-pattern reporting remains open. |
| Calendar scheduling | Fetches commitments overlapping the current month, including events starting before its first day. Suggestions pause on load errors. Live calendar and Google sync remain untested. |
| Workspace and Storage | Embedded PostgreSQL verified owner upload/read policy and cross-user denial on the attachment metadata table. This does not exercise files, signed downloads, Storage service authorization or live document sync. |
| Finance | Previous browser fixture verified separate personal and business writes. Live finance and existing-data reconciliation remain untested. |
| Inactivity and incentives | Seven- and 30-day deterministic tests preserve an overdue task without mutation. Shared XP award tests cover negative awards and sleep, weight and journal sources. Check-ins remain optional. Full authenticated inactivity recovery and a complete legacy wellness audit remain open. |
| Performance and visual review | The build and browser fixture checks are recorded below. Five primary pages are included in the screenshot set. Full interactive states across legacy routes and human workflow timing remain open. |

## Isolation and migration

The Supabase connector exposed the existing LokiOS and Beyond Tatva projects. Neither is a verified disposable test project. No database writes were made through the connector. Docker previously failed during image extraction. Embedded PostgreSQL verifies SQL policies, constraints and relationship guards with simulated claims. It cannot verify Supabase Auth, Realtime, Storage binary transfers or signed URLs. Those require an isolated Supabase project or a disposable runtime with sufficient disk.

This increment adds no migration. It relies on the branch migrations for Workspace documents, private attachment policies, XP guards, parent relationships and postponement counters. Apply them only in an isolated test environment before release. Revert this increment to restore prior application behavior. For a database rollback, restore previous XP function definitions, remove the parent triggers before their function, and retain or export documents, attachments, parent links and postponement counts before removing any schema. Dropping tables or buckets is data-destructive and is unnecessary to roll back the application.

## Final verification results

- The production build passed with fixture Supabase configuration. Targeted lint and 19 regression tests passed. The consolidated repository lint suite was not rerun.
- Browser fixture checks passed at 360, 390 and 430 pixels and desktop. All five primary pages rendered without horizontal overflow. Tests confirmed repository calendar records reached the scheduler and a one-hour fixture event reduced a two-hour window to 48 minutes after buffer. No personal calendar data was queried.
- Desktop fixture checks completed a task, saved one Quick Add task and one expense to each finance table, and recovered the offline Workspace draft. Four optional check-ins saved at all four widths. Automated elapsed time was 2.5–3.2 seconds on mobile and 8.9 seconds on desktop. No human timing or production-network benchmark was performed.
- Simulated 7- and 30-day browser returns kept overdue work visible and check-in collapsed. The test observed no habit or XP writes. It did not simulate an expired real Auth session.
- Screenshots: `/workspace/scratch/lokios-release` contains Today, Plans, Workspace, Finance and Progress at all four sizes, plus editor and check-in screenshots. Desktop and mobile overview files summarize the primary routes.
