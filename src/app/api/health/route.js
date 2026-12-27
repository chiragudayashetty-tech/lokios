import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      buildId: process.env.NEXT_PUBLIC_BUILD_ID || 'dev',
      service: 'Loki OS MCP Server (Next.js Endpoint)',
      timestamp: new Date().toISOString(),
      env: {
        supabase_configured: !!(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL),
        user_id_configured: !!process.env.LOKIOS_USER_ID,
        token_configured: !!process.env.LOKIOS_MCP_TOKEN,
        razorpay_configured: !!process.env.RAZORPAY_WEBHOOK_SECRET,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
