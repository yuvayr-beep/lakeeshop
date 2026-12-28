import axiosInstance from '@/lib/axios';

export type StorageProviderType = 'LOCAL' | 'S3' | 'NGINX';

export interface MediaUploadResponse {
  id?: number;
  fileKey: string;
  originalFilename?: string;
  contentType?: string;
  fileSize?: number;
  providerType?: StorageProviderType | string;
  publicUrl?: string;
  url?: string;
}

export const MEDIA_SERVER_URL =
  process.env.NEXT_PUBLIC_MEDIA_URL ||
  (process.env.NEXT_PUBLIC_APP_ENV === 'production' || process.env.NODE_ENV === 'production'
    ? 'http://192.168.3.67:5017'
    : 'http://94.249.213.81:5017');

/**
 * Resolves the active base URL for media service calls.
 * On HTTPS pages (e.g. production https://newv2.lakee1508operation.com), returns '' (empty string)
 * so requests resolve as same-origin relative URLs (/media/...) and get routed via Next.js
 * proxy rewrites, completely preventing browser Mixed Content blocking.
 */
export function getMediaBaseUrl(): string {
  if (typeof window !== 'undefined') {
    if (window.location.protocol === 'https:') {
      const explicit = process.env.NEXT_PUBLIC_MEDIA_URL;
      if (explicit && explicit.startsWith('https://')) {
        return explicit.replace(/\/+$/, '');
      }
      return '';
    }
  }
  return MEDIA_SERVER_URL.replace(/\/+$/, '');
}

// cURL Logging Helpers for Media Uploads
export const logMediaUploadCurl = (
  file: File,
  provider: string,
  path?: string,
  targetUrl?: string
) => {
  if (typeof window === 'undefined') return;

  const token = localStorage.getItem('accessToken') || 'YOUR_ACCESS_TOKEN';
  const pathParam = path ? `&path=${encodeURIComponent(path.endsWith('/') ? path : `${path}/`)}` : '';
  const endpoint = `/media/upload?provider=${provider}${pathParam}`;
  const origin = window.location.origin;

  // 1. App Origin / Next.js Proxy cURL (Same-Origin HTTPS)
  const proxyUrl = origin + endpoint;
  const proxyCurl = [
    "curl -X 'POST' \\",
    "  '" + proxyUrl + "' \\",
    "  -H 'accept: */*' \\",
    "  -H 'Authorization: Bearer " + token + "' \\",
    "  -F 'file=@" + file.name + "'",
  ].join('\n');

  // 2. Direct Microservice cURL
  const directUrl = MEDIA_SERVER_URL + endpoint;
  const directCurl = [
    "curl -X 'POST' \\",
    "  '" + directUrl + "' \\",
    "  -H 'accept: */*' \\",
    "  -F 'file=@" + file.name + "'",
  ].join('\n');

  // 3. API Gateway / Production cURL
  const gatewayUrl = 'https://v2.lakeetech.com' + endpoint;
  const gatewayCurl = [
    "curl -X 'POST' \\",
    "  '" + gatewayUrl + "' \\",
    "  -H 'accept: */*' \\",
    "  -H 'Authorization: Bearer " + token + "' \\",
    "  -F 'file=@" + file.name + "'",
  ].join('\n');

  console.group('%c📷 [MEDIA UPLOAD] cURL Request ' + endpoint, 'color: #3b82f6; font-weight: bold; font-size: 12px;');
  console.log('%c📋 cURL Command (App Origin / Next.js Proxy):', 'color: #06b6d4; font-weight: bold;');
  console.log(proxyCurl);
  console.log('%c📋 cURL Command (Direct Microservice):', 'color: #10b981; font-weight: bold;');
  console.log(directCurl);
  console.log('%c📋 cURL Command (API Gateway):', 'color: #8b5cf6; font-weight: bold;');
  console.log(gatewayCurl);
  console.log('%c📁 Upload File Details:', 'color: #f59e0b; font-weight: bold;', {
    name: file.name,
    size: `${file.size} bytes (${(file.size / 1024).toFixed(2)} KB)`,
    type: file.type || 'unknown',
    provider,
    path: path || '(root)',
    targetUrl: targetUrl || proxyUrl,
  });
  console.groupEnd();
};

export const logMediaUploadResponse = (endpoint: string, status: number, data: any) => {
  if (typeof window === 'undefined') return;
  console.group('%c✅ [MEDIA UPLOAD] Response [' + status + '] ' + endpoint, 'color: #10b981; font-weight: bold; font-size: 12px;');
  console.log('%cStatus Code:', 'color: #10b981; font-weight: bold;', status);
  console.log('%cResponse Body / Data:', 'color: #0284c7; font-weight: bold;', data);
  console.groupEnd();
};

export const logMediaUploadError = (endpoint: string, error: any) => {
  if (typeof window === 'undefined') return;
  const status = error?.response?.status || error?.status || 'ERR';
  const errData = error?.response?.data || error?.data || error?.message || error;
  console.group('%c❌ [MEDIA UPLOAD] Error [' + status + '] ' + endpoint, 'color: #ef4444; font-weight: bold; font-size: 12px;');
  console.log('%cStatus Code:', 'color: #ef4444; font-weight: bold;', status);
  console.log('%cError Details:', 'color: #ef4444; font-weight: bold;', errData);
  console.groupEnd();
};

/**
 * Normalizes any image identifier, relative path, fileKey, or localhost media URL into a fully
 * qualified, browser-renderable public media URL.
 *
 * It automatically fixes cases where microservices return "http://localhost:5017/media/view?key=..."
 * by rewriting the host to the reachable media server host.
 */
export function getMediaViewUrl(raw: any): string {
  if (!raw) return '';

  let str = '';
  if (typeof raw === 'string') {
    str = raw.trim();
  } else if (typeof raw === 'object') {
    str = (raw.url || raw.publicUrl || raw.fileKey || raw.key || raw.file_key || '').toString().trim();
  }

  if (!str) return '';

  // 1. If blob: or data: URI, return as-is
  if (str.startsWith('blob:') || str.startsWith('data:')) {
    return str;
  }

  const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const base = getMediaBaseUrl();

  // 2. If pointing to direct IP (94.249.213.81, 192.168.3.67, localhost, 127.0.0.1) on an HTTPS page, rewrite to same-origin /media/
  // to avoid Mixed-Content image blocking
  if (isHttpsPage && /^https?:\/\/(94\.249\.213\.81|192\.168\.3\.67|localhost|127\.0\.0\.1)(:\d+)?/i.test(str)) {
    return str.replace(/^https?:\/\/(94\.249\.213\.81|192\.168\.3\.67|localhost|127\.0\.0\.1)(:\d+)?/i, '');
  }

  if (isHttpsPage && MEDIA_SERVER_URL && str.startsWith(MEDIA_SERVER_URL)) {
    return str.replace(MEDIA_SERVER_URL, '');
  }

  // 3. If the URL points to localhost:5017 or 127.0.0.1:5017 on non-HTTPS page, rewrite to base or MEDIA_SERVER_URL
  if (/^https?:\/\/(localhost|127\.0\.0\.1):5017/i.test(str)) {
    return str.replace(/^https?:\/\/(localhost|127\.0\.0\.1):5017/i, base || MEDIA_SERVER_URL);
  }

  // 4. If it's already an absolute URL (e.g. HTTPS or external CDN)
  if (str.startsWith('http://') || str.startsWith('https://')) {
    return str;
  }

  // 5. If it begins with /media/ or media/
  if (str.startsWith('/media/')) {
    return isHttpsPage ? str : `${base || MEDIA_SERVER_URL}${str}`;
  }
  if (str.startsWith('media/')) {
    return isHttpsPage ? `/${str}` : `${base || MEDIA_SERVER_URL}/${str}`;
  }

  // 6. Otherwise treat as raw fileKey (e.g. "267b816f-fb27-4597-b7ae-c0770aed40a6.jpg")
  const cleanKey = str.replace(/^\/+/, '');
  if (isHttpsPage) {
    return `/media/view?key=${cleanKey}`;
  }
  return `${base || MEDIA_SERVER_URL}/media/view?key=${cleanKey}`;
}

/**
 * Upload a media file (Image, Video, Document, etc.) to lmedia service.
 * Supports target path, direct provider upload with automatic gateway fallback.
 */
export async function uploadMediaFile(
  file: File,
  provider: StorageProviderType = 'LOCAL',
  path?: string
): Promise<MediaUploadResponse> {
  const rawType = file.type || '';
  const cleanType = rawType.split(';')[0].trim() || 'application/octet-stream';
  const cleanFile = file.type !== cleanType 
    ? new File([file], file.name, { type: cleanType }) 
    : file;

  const formData = new FormData();
  formData.append('file', cleanFile);

  const directMediaServerUrl = MEDIA_SERVER_URL;
  const pathParam = path ? `&path=${encodeURIComponent(path.endsWith('/') ? path : `${path}/`)}` : '';
  const endpoint = `/media/upload?provider=${provider}${pathParam}`;

  // Log cURL request before sending
  logMediaUploadCurl(cleanFile, provider, path);

  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  // 1. First Attempt: Same-Origin Next.js Proxy Route (/media/upload)
  // Essential on HTTPS servers to prevent browser Mixed-Content blocking
  try {
    const proxyHeaders: Record<string, string> = { Accept: '*/*' };
    if (token) proxyHeaders['Authorization'] = `Bearer ${token}`;

    const proxyResponse = await fetch(endpoint, {
      method: 'POST',
      headers: proxyHeaders,
      body: formData,
    });

    if (proxyResponse.ok) {
      const data = await proxyResponse.json();
      const fileKey = data.fileKey || (data.data && data.data.fileKey) || '';
      const publicUrl = getMediaViewUrl(fileKey || data.publicUrl || data.url);

      const result: MediaUploadResponse = {
        id: data.id,
        fileKey,
        originalFilename: data.originalFilename || file.name,
        contentType: data.contentType || cleanType,
        fileSize: data.fileSize || file.size,
        providerType: data.providerType || provider,
        publicUrl,
        url: publicUrl,
      };

      logMediaUploadResponse(endpoint, proxyResponse.status, result);
      return result;
    } else {
      console.warn(`[MEDIA UPLOAD] Same-origin proxy returned HTTP ${proxyResponse.status}, trying direct microservice...`);
    }
  } catch (proxyErr) {
    console.warn('[MEDIA UPLOAD] Same-origin proxy upload failed, trying direct microservice:', proxyErr);
  }

  // 2. Second Attempt: Direct Microservice Upload
  // (Only if not blocked by HTTPS Mixed-Content restrictions)
  const isDirectHttps = directMediaServerUrl.startsWith('https://');
  if (!isHttps || isDirectHttps) {
    try {
      const directResponse = await fetch(`${directMediaServerUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Accept: '*/*',
        },
        body: formData,
      });

      if (directResponse.ok) {
        const data = await directResponse.json();
        const fileKey = data.fileKey || (data.data && data.data.fileKey) || '';
        const publicUrl = getMediaViewUrl(fileKey || data.publicUrl || data.url);

        const result: MediaUploadResponse = {
          id: data.id,
          fileKey,
          originalFilename: data.originalFilename || file.name,
          contentType: data.contentType || cleanType,
          fileSize: data.fileSize || file.size,
          providerType: data.providerType || provider,
          publicUrl,
          url: publicUrl,
        };

        logMediaUploadResponse(`${directMediaServerUrl}${endpoint}`, directResponse.status, result);
        return result;
      } else {
        console.warn(`[MEDIA UPLOAD] Direct microservice returned HTTP ${directResponse.status}, falling back to API Gateway...`);
      }
    } catch (directErr) {
      console.warn('[MEDIA UPLOAD] Direct microservice upload failed:', directErr);
    }
  }

  // 3. Third Attempt: API Gateway fallback via axiosInstance
  try {
    const gatewayRes = await axiosInstance.post('/media/upload', formData, {
      params: { 
        provider,
        ...(path ? { path: path.endsWith('/') ? path : `${path}/` } : {})
      },
      headers: {
        Accept: 'application/json, */*',
      },
    });

    const gData = gatewayRes.data?.data || gatewayRes.data || {};
    const gFileKey = gData.fileKey || '';
    const publicUrl = getMediaViewUrl(gFileKey || gData.publicUrl || gData.url);

    const result: MediaUploadResponse = {
      id: gData.id,
      fileKey: gFileKey,
      originalFilename: gData.originalFilename || file.name,
      contentType: gData.contentType || cleanType,
      fileSize: gData.fileSize || file.size,
      providerType: gData.providerType || provider,
      publicUrl,
      url: publicUrl,
    };

    logMediaUploadResponse('/media/upload (API Gateway)', gatewayRes.status, result);
    return result;
  } catch (gatewayErr: any) {
    logMediaUploadError(endpoint, gatewayErr);
    throw gatewayErr;
  }
}

/**
 * Streams server file and directory keys line-by-line via NDJSON.
 */
export async function listMediaStream(
  provider: StorageProviderType = 'LOCAL',
  path?: string
): Promise<string[]> {
  const queryParams = new URLSearchParams({ provider });
  if (path && path.trim()) {
    queryParams.set('path', path.trim());
  }

  const endpoint = `/media/list-stream?${queryParams.toString()}`;
  const directMediaServerUrl = MEDIA_SERVER_URL;
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isDirectHttps = directMediaServerUrl.startsWith('https://');
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  let text = '';

  // 1. Same-Origin Proxy First: Essential on HTTPS to prevent browser Mixed Content blocking
  if (isHttps) {
    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(endpoint, { headers });
      if (res.ok) {
        text = await res.text();
      } else {
        console.warn(`[listMediaStream] Same-origin proxy returned HTTP ${res.status}`);
      }
    } catch (proxyErr) {
      console.warn('[listMediaStream] Same-origin proxy list-stream failed:', proxyErr);
    }
  }

  // 2. Direct Microservice: Only if not HTTPS or direct endpoint is explicitly HTTPS
  if (!text && (!isHttps || isDirectHttps)) {
    try {
      const res = await fetch(`${directMediaServerUrl}${endpoint}`);
      if (res.ok) {
        text = await res.text();
      } else {
        console.warn(`[listMediaStream] Direct microservice returned HTTP ${res.status}`);
      }
    } catch (directErr) {
      console.warn('[listMediaStream] Direct microservice list-stream failed:', directErr);
    }
  }

  // 3. Fallback: via axiosInstance / Next.js proxy
  if (!text) {
    try {
      const res = await axiosInstance.get(endpoint, {
        responseType: 'text',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      text = res.data;
    } catch (axiosErr) {
      console.warn('[listMediaStream] Axios gateway fallback failed:', axiosErr);
    }
  }

  if (!text) return [];

  const lines = text.split('\n');
  const seen = new Set<string>();
  const items: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let val = trimmed;
    try {
      val = JSON.parse(trimmed);
    } catch {
      val = trimmed.replace(/^"|"$/g, '');
    }
    if (val && !seen.has(val)) {
      seen.add(val);
      items.push(val);
    }
  }

  return items;
}

/**
 * Delete a regular file on the server.
 */
export async function deleteMediaFile(fileKey: string): Promise<boolean> {
  const cleanKey = fileKey.replace(/^\/+/, '');
  const endpoint = `/media/${encodeURIComponent(cleanKey)}`;
  const directMediaServerUrl = MEDIA_SERVER_URL;
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isDirectHttps = directMediaServerUrl.startsWith('https://');
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  // 1. Same-Origin Proxy First on HTTPS
  if (isHttps) {
    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(endpoint, { method: 'DELETE', headers });
      if (res.ok) return true;
    } catch (proxyErr) {
      console.warn('[deleteMediaFile] Same-origin proxy delete failed:', proxyErr);
    }
  }

  // 2. Direct Microservice (only if not on HTTPS or direct is HTTPS)
  if (!isHttps || isDirectHttps) {
    try {
      const res = await fetch(`${directMediaServerUrl}${endpoint}`, {
        method: 'DELETE',
      });
      if (res.ok) return true;
    } catch (err) {
      console.warn('[deleteMediaFile] Direct delete failed:', err);
    }
  }

  // 3. Fallback via axiosInstance
  try {
    await axiosInstance.delete(endpoint);
    return true;
  } catch (err) {
    console.error('Failed to delete file via gateway:', err);
    throw err;
  }
}

/**
 * Gets direct download URL for a file.
 */
export function getMediaDownloadUrl(fileKey: string): string {
  const cleanKey = fileKey.replace(/^\/+/, '');
  const base = getMediaBaseUrl();
  return `${base}/media/${encodeURIComponent(cleanKey)}/download`;
}

/**
 * Gets batch download ZIP URL for multiple files.
 */
export function getBatchDownloadZipUrl(keys: string[]): string {
  const query = keys.map((k) => `keys=${encodeURIComponent(k.replace(/^\/+/, ''))}`).join('&');
  const base = getMediaBaseUrl();
  return `${base}/media/batch-download?${query}`;
}

/**
 * Gets Excel audit export URL.
 */
export function getMediaExportExcelUrl(
  provider: StorageProviderType = 'LOCAL',
  path?: string
): string {
  const queryParams = new URLSearchParams({ provider });
  if (path) queryParams.set('path', path);
  const base = getMediaBaseUrl();
  return `${base}/media/export/excel?${queryParams.toString()}`;
}

export interface MediaMetadataRecord {
  id: number;
  fileKey: string;
  originalFilename: string;
  contentType: string;
  fileSize: number;
  providerType: StorageProviderType | string;
  publicUrl: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SyncProductImagesResult {
  totalFilesScanned: number;
  deletedOldFilesCount: number;
  matchedImagesCount: number;
  productsCount: number;
  updatedCatalogCount: number;
  mapping: Array<{
    productCode: string;
    images: Array<{ url: string; alt?: string; priority?: number }>;
  }>;
}

/**
 * Fetches all media metadata from lmedia to map fileKey <-> originalFilename.
 */
export async function fetchAllMediaMetadata(): Promise<Record<string, MediaMetadataRecord>> {
  const directMediaServerUrl = MEDIA_SERVER_URL;
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isDirectHttps = directMediaServerUrl.startsWith('https://');
  const endpoint = '/media/metadata-all';
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  let metaList: MediaMetadataRecord[] = [];

  // 1. Same-Origin Proxy First: Essential on HTTPS to prevent browser Mixed Content blocking
  if (isHttps) {
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(endpoint, { headers });
      if (res.ok) {
        metaList = await res.json();
      } else {
        console.warn(`[fetchAllMediaMetadata] Same-origin proxy returned HTTP ${res.status}`);
      }
    } catch (proxyErr) {
      console.warn('[fetchAllMediaMetadata] Same-origin proxy failed:', proxyErr);
    }
  }

  // 2. Direct Microservice: Only if not HTTPS or direct endpoint is explicitly HTTPS
  if (metaList.length === 0 && (!isHttps || isDirectHttps)) {
    try {
      const res = await fetch(`${directMediaServerUrl}${endpoint}`, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        metaList = await res.json();
      }
    } catch (err) {
      console.warn('[fetchAllMediaMetadata] Direct fetch failed:', err);
    }
  }

  // 3. Fallback via axiosInstance
  if (metaList.length === 0) {
    try {
      const gRes = await axiosInstance.get(endpoint);
      metaList = gRes.data?.data || gRes.data || [];
    } catch (gErr) {
      console.warn('[fetchAllMediaMetadata] Fallback via axiosInstance failed:', gErr);
    }
  }

  const map: Record<string, MediaMetadataRecord> = {};
  if (Array.isArray(metaList)) {
    for (const m of metaList) {
      if (m && m.fileKey) {
        map[m.fileKey] = m;
        const base = m.fileKey.split('/').pop();
        if (base) map[base] = m;
      }
    }
  }
  return map;
}

/**
 * ⚡ Syncs product images:
 * 1. Calls POST /media/sync-product-images to clean duplicates from storage and group images by SKU.
 * 2. Calls POST /prod/products/bulk-sync-images to update the catalog database with the new mapping.
 */
export async function syncProductImagesAndCatalog(): Promise<SyncProductImagesResult> {
  const directMediaServerUrl = MEDIA_SERVER_URL;
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isDirectHttps = directMediaServerUrl.startsWith('https://');
  const endpoint = '/media/sync-product-images';
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  // Step 1: Clean duplicates from storage and generate group mapping
  let mediaData: any = null;

  // 1. Same-Origin Proxy First on HTTPS
  if (isHttps) {
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
      });
      if (res.ok) {
        mediaData = await res.json();
      } else {
        console.warn(`[syncProductImages] Same-origin proxy returned HTTP ${res.status}`);
      }
    } catch (proxyErr) {
      console.warn('[syncProductImages] Same-origin proxy failed:', proxyErr);
    }
  }

  // 2. Direct Microservice (if not HTTPS or direct is HTTPS)
  if (!mediaData && (!isHttps || isDirectHttps)) {
    try {
      const mediaRes = await fetch(`${directMediaServerUrl}${endpoint}`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      if (mediaRes.ok) {
        mediaData = await mediaRes.json();
      }
    } catch (err) {
      console.warn('[syncProductImages] Direct sync failed:', err);
    }
  }

  // 3. Fallback via axiosInstance
  if (!mediaData) {
    try {
      const gRes = await axiosInstance.post(endpoint);
      mediaData = gRes.data?.data || gRes.data;
    } catch (axiosErr) {
      console.error('[syncProductImages] Fallback via axiosInstance failed:', axiosErr);
    }
  }

  if (!mediaData) {
    throw new Error('No response received from media sync service.');
  }

  const mapping = mediaData.mapping || [];
  let updatedCatalogCount = 0;

  // Step 2: Push mapping to lprod catalog
  if (mapping.length > 0) {
    try {
      const prodRes = await axiosInstance.post('/prod/products/bulk-sync-images', mapping);
      const prodData = prodRes.data?.data || prodRes.data || {};
      updatedCatalogCount = prodData.updatedCount ?? mapping.length;
    } catch (prodErr: any) {
      console.warn('lprod bulk-sync-images warning:', prodErr);
      updatedCatalogCount = mapping.length;
    }
  }

  return {
    totalFilesScanned: mediaData.totalFilesScanned || 0,
    deletedOldFilesCount: mediaData.deletedOldFilesCount || 0,
    matchedImagesCount: mediaData.matchedImagesCount || 0,
    productsCount: mediaData.productsCount || 0,
    updatedCatalogCount,
    mapping,
  };
}
