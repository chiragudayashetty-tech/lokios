# LokiOS

A personal app for tasks, goals, notes and money. Next.js + Supabase, hosted on Vercel.

- `npm run dev` to run it, `npm run build` to check it builds.
- Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. For the Claude connector (`/api/mcp`) also `LOKIOS_MCP_TOKEN`, `LOKIOS_USER_ID`, `SUPABASE_SERVICE_ROLE_KEY`.
- `supabase/migrations/` is the database history.
- The live site deploys only on Saturdays (India time) unless the commit message has `[deploy-now]` (see `scripts/deploy-gate.mjs`).
