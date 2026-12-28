import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const LAPIX_BASE_URL = 'https://lapix.lakeetech.com';
const LAPIX_BASIC_AUTH = 'Basic YWRtaW46YWRtaW4xMjM=';
const ZILLION_TOKEN_URL = 'https://zrsapi.zillionrewards.in/vendor-orders/api/v1/vendor/token';

function isAllowedLapixPath(pathSegments: string[]): boolean {
  if (!pathSegments || pathSegments.length === 0) return false;
  const joined = pathSegments.join('/');
  if (joined === 'templates' || /^templates\/\d+$/.test(joined)) return true;
  if (joined === 'logs' || joined === 'logs/download') return true;
  if (/^execute\/bulk\/\d+$/.test(joined)) return true;
  return false;
}

async function fetchZillionVendorToken(): Promise<string> {
  const res = await fetch(ZILLION_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      emailId: 'user@lakeetech.com',
      secret: 'Pass@1234',
    }),
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Zillion token generation failed (HTTP ${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (!data?.token) {
    throw new Error('Zillion token generation failed: missing token in response.');
  }
  return String(data.token);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path } = await context.params;
    if (!isAllowedLapixPath(path)) {
      return NextResponse.json({ message: 'Forbidden LAPIX path' }, { status: 403 });
    }

    const upstreamUrl = new URL(`${LAPIX_BASE_URL}/${path.join('/')}`);
    request.nextUrl.searchParams.forEach((value, key) => {
      upstreamUrl.searchParams.set(key, value);
    });

    const upstreamRes = await fetch(upstreamUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: '*/*',
        Authorization: LAPIX_BASIC_AUTH,
      },
      cache: 'no-store',
    });

    const isDownload = path.join('/') === 'logs/download';
    if (isDownload) {
      if (!upstreamRes.ok) {
        const text = await upstreamRes.text().catch(() => 'Download failed');
        return new NextResponse(text, { status: upstreamRes.status });
      }
      const buffer = await upstreamRes.arrayBuffer();
      const contentType = upstreamRes.headers.get('content-type') || 'text/csv; charset=utf-8';
      const contentDisposition =
        upstreamRes.headers.get('content-disposition') ||
        `attachment; filename="lapix_logs_${Date.now()}.csv"`;

      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': contentDisposition,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      });
    }

    const rawText = await upstreamRes.text();
    let parsedBody: any = null;
    try {
      parsedBody = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsedBody = { raw: rawText };
    }

    return NextResponse.json(parsedBody, { status: upstreamRes.status });
  } catch (err: any) {
    console.error('[LAPIX GET Proxy Error]:', err);
    return NextResponse.json(
      { message: err?.message || 'LAPIX upstream request failed' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path } = await context.params;
    if (!isAllowedLapixPath(path) || !/^execute\/bulk\/\d+$/.test(path.join('/'))) {
      return NextResponse.json({ message: 'Forbidden LAPIX endpoint' }, { status: 403 });
    }

    const templateId = path[2];
    const incomingForm = await request.formData();
    const fileEntry = incomingForm.get('file');

    if (!fileEntry || !(fileEntry instanceof File)) {
      return NextResponse.json({ message: 'Excel file is required.' }, { status: 400 });
    }

    const forwardForm = new FormData();
    forwardForm.append('file', fileEntry, fileEntry.name);

    // Templates 18 and 19 require a Zillion vendor JWT injected via variables
    if (templateId === '18' || templateId === '19') {
      const zillionToken = await fetchZillionVendorToken();
      forwardForm.append('variables', JSON.stringify({ token: zillionToken }));
    }

    const upstreamRes = await fetch(`${LAPIX_BASE_URL}/execute/bulk/${templateId}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: LAPIX_BASIC_AUTH,
      },
      body: forwardForm,
    });

    const rawText = await upstreamRes.text();
    let parsedBody: any = null;
    try {
      parsedBody = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsedBody = { message: rawText || 'Invalid upstream response' };
    }

    return NextResponse.json(parsedBody, { status: upstreamRes.status });
  } catch (err: any) {
    console.error('[LAPIX POST Proxy Error]:', err);
    return NextResponse.json(
      { message: err?.message || 'Failed to execute LAPIX bulk upload' },
      { status: 500 }
    );
  }
}
