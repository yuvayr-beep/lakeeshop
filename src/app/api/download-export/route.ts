import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes execution timeout for large file downloads

export async function GET(request: NextRequest) {
  const urlParam = request.nextUrl.searchParams.get('url');
  if (!urlParam) {
    return new NextResponse('Missing url parameter', { status: 400 });
  }

  try {
    const targetUrl = decodeURIComponent(urlParam);
    const parsed = new URL(targetUrl);

    // Security check: only allow downloads from lakeeshop / lakeetech domains or IP
    const allowedHosts = [
      'download.lakeeshop.com',
      'lakeeshop.com',
      'v2.lakeetech.com',
      'newv2.lakeetech.com',
      '94.249.213.81',
      '192.168.3.67',
    ];
    const isAllowed = allowedHosts.some(
      (host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)
    );

    if (!isAllowed) {
      return new NextResponse('Unauthorized download host', { status: 403 });
    }

    const res = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        Accept: '*/*',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return new NextResponse(`Upstream download failed with status ${res.status}`, {
        status: res.status,
      });
    }

    const contentType =
      res.headers.get('content-type') ||
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const contentDisposition =
      res.headers.get('content-disposition') ||
      `attachment; filename="${parsed.pathname.split('/').pop() || 'product_export.xlsx'}"`;

    const arrayBuffer = await res.arrayBuffer();

    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': contentDisposition,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error: any) {
    console.error('Download export proxy error:', error);
    return new NextResponse(`Download proxy error: ${error.message}`, { status: 500 });
  }
}
