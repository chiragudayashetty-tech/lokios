// Loki OS connector for Claude (remote MCP, streamable HTTP, stateless).
// Add it in Claude as a custom connector: https://<your-domain>/api/mcp/<LOKIOS_MCP_TOKEN>
// (or send the token as "Authorization: Bearer <token>" to /api/mcp).
// Needs LOKIOS_MCP_TOKEN, LOKIOS_USER_ID and SUPABASE_SERVICE_ROLE_KEY on the server.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { asOwner, keyMatches, missingConfig } from '@/lib/mcp/session'
import { registerTools } from '@/lib/mcp/tools'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
}

const INSTRUCTIONS = `You are connected to Loki OS, the owner's app for goals, notes and money. Plans and tasks live in Google Calendar, not here.
Write tools (add_note, log_expense, log_business_expense) change real data: use them only when the owner asks, and say what changed.
Dates are YYYY-MM-DD in the owner's local time.
Business spending goes to log_business_expense, personal spending to log_expense.`

/** Handles one MCP request; `key` comes from the URL path or the Authorization header. */
export async function handleMcp(request, key) {
  const missing = missingConfig()
  if (missing.length) return Response.json({ error: `Loki OS connector is not configured. Set: ${missing.join(', ')}` }, { status: 503, headers: CORS })
  const bearer = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!keyMatches(key || bearer)) return new Response('Unauthorized', { status: 401, headers: { ...CORS, 'WWW-Authenticate': 'Bearer' } })

  const server = new McpServer({ name: 'lokios', version: '2.0.0' }, { instructions: INSTRUCTIONS })
  registerTools(server, asOwner)
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  await server.connect(transport)
  try {
    const res = await transport.handleRequest(request)
    const headers = new Headers(res.headers)
    for (const [k, v] of Object.entries(CORS)) headers.set(k, v)
    return new Response(res.body, { status: res.status, headers })
  } catch (e) {
    return Response.json({ error: e.message || 'Internal error' }, { status: 500, headers: CORS })
  }
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS })
export const POST = (request) => handleMcp(request, null)
export const GET = (request) => handleMcp(request, null)
export const DELETE = (request) => handleMcp(request, null)
