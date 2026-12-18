# LokiOS 2.0: initial implementation slice

This branch starts the incentive-system work. It is not the complete redesign and is not ready for production.

- Stop automatic habit failure backfill and automatic XP cleanup/backfill on load; protocol page visits no longer rewrite XP history.
- Reject negative XP awards through the shared app/MCP award function, while retaining explicit revocation for undo. Completion of overdue tasks pays the normal award; interrupted focus has no penalty. Sleep awards use positive components only.
- Rest bookings no longer require earned days or a booking horizon. The existing active hiatus remains in effect. Existing records are not migrated by this branch.
- Original handoff art is stored in `public/lokios-v2/` for the later visual implementation.

No database migration is included or applied. Rollback is to revert the branch changes; this does not reverse any actions users may have performed while running the branch.

Still required: audit direct SQL/RPC, cron, connector and fallback writes end to end; verify historical ledger preservation and idempotence with an isolated database; finish rest and game UI; implement Today, navigation, capture, Plans and the persistent Workspace editor; integrate finance and progress; run the handoff's browser, offline, accessibility and security checks. Do not merge or deploy until those are completed and reviewed.
