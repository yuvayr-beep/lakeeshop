import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes execution timeout for SSE stream

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await props.params;
  const slugPath = (slug || []).join('/');
  const search = request.nextUrl.search || '';

  const targetBase =
    process.env.API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV === 'production'
      ? 'https://newv2.lakeetech.com'
      : 'https://v2.lakeetech.com');

  const cleanBase = targetBase.endsWith('/') ? targetBase.slice(0, -1) : targetBase;
  const targetUrl = `${cleanBase}/order/sse/${slugPath}${search}`;
  const authHeader = request.headers.get('authorization') || 'Bearer erp-init-2025';

  try {
    let upstreamRes = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        Accept: 'text/event-stream',
      },
      cache: 'no-store',
    });

    // Fallback retry with public token if upstream returned 401/403
    if ((upstreamRes.status === 401 || upstreamRes.status === 403) && authHeader !== 'Bearer erp-init-2025') {
      upstreamRes = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          Authorization: 'Bearer erp-init-2025',
          Accept: 'text/event-stream',
        },
        cache: 'no-store',
      });
    }

    if (!upstreamRes.ok || !upstreamRes.body) {
      return new NextResponse(upstreamRes.statusText || 'Upstream Error', {
        status: upstreamRes.status,
      });
    }

    return new Response(upstreamRes.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error: any) {
    console.error('[SSE Proxy Route Error]:', error);
    return new NextResponse(error.message, { status: 502 });
  }
}
