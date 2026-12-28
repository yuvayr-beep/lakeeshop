/**
 * cURL Request & Response Console Logger
 * Automatically logs copy-pasteable cURL commands and response data
 * for all network requests across all screens (active in both development and production).
 */

import { API_BASE_URL, isDevEnvironment, isDevelopment } from '../config/env';

export { isDevEnvironment, isDevelopment };

export const isCurlLoggingEnabled = (): boolean => {
  if (typeof window === 'undefined') return false;
  if ((window as any).__DISABLE_CURL_LOGGING__ === true) {
    return false;
  }
  return true;
};

// Get the current screen path for readable console attribution
export const getCurrentScreenPath = (): string => {
  if (typeof window === 'undefined') return '(server)';
  return (window.location.pathname || '/') + (window.location.search || '');
};

// Escape single quotes for bash/zsh shell string literal safety
const escapeSingleQuotes = (str: string): string => {
  if (typeof str !== 'string') return '';
  return str.replace(/'/g, "'\\''");
};

// Safe JSON serialization preventing circular references and handling BigInt
export const safeSerialize = (data: any, indent = 2): string => {
  if (data === undefined) return '';
  if (typeof data === 'string') return data;
  try {
    const seen = new WeakSet();
    return JSON.stringify(
      data,
      (key, value) => {
        if (typeof value === 'bigint') return value.toString();
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) {
            return '[Circular Reference]';
          }
          seen.add(value);
        }
        return value;
      },
      indent
    );
  } catch (err) {
    return String(data);
  }
};

export interface ResolvedUrls {
  directUrl: string;
  proxyUrl: string;
  cleanEndpoint: string;
}

// Resolves both direct backend URL and local proxy URL from any input URI/path
export const resolveUrls = (rawUri: string): ResolvedUrls => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4028';
  const cleanBaseBackend = (
    API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'https://v2.lakeetech.com'
  ).replace(/\/+$/, '');

  let directUrl = '';
  let proxyUrl = '';
  let cleanEndpoint = rawUri;

  if (rawUri.startsWith('http://') || rawUri.startsWith('https://')) {
    // If it's already an absolute URL
    if (rawUri.startsWith(cleanBaseBackend)) {
      directUrl = rawUri;
      const pathPart = rawUri.slice(cleanBaseBackend.length);
      proxyUrl = `${origin}/api/proxy${pathPart.startsWith('/') ? pathPart : `/${pathPart}`}`;
      cleanEndpoint = pathPart || '/';
    } else {
      directUrl = rawUri;
      proxyUrl = rawUri;
      cleanEndpoint = rawUri;
    }
  } else if (rawUri.startsWith('/api/proxy')) {
    const pathPart = rawUri.slice('/api/proxy'.length);
    directUrl = `${cleanBaseBackend}${pathPart.startsWith('/') ? pathPart : `/${pathPart}`}`;
    proxyUrl = `${origin}${rawUri}`;
    cleanEndpoint = pathPart || '/';
  } else {
    const pathPart = rawUri.startsWith('/') ? rawUri : `/${rawUri}`;
    directUrl = `${cleanBaseBackend}${pathPart}`;
    proxyUrl = `${origin}/api/proxy${pathPart}`;
    cleanEndpoint = pathPart;
  }

  return { directUrl, proxyUrl, cleanEndpoint };
};

// Builds a fully copy-pasteable cURL command string
export const buildCurlCommand = (options: {
  method: string;
  url: string;
  headers?: Record<string, any>;
  data?: any;
  token?: string | null;
}): string => {
  const { method, url, headers = {}, data, token } = options;
  const upperMethod = (method || 'GET').toUpperCase();

  const lines: string[] = [`curl -X '${upperMethod}' \\`, `  '${url}' \\`];

  // Resolve headers to include
  const effectiveHeaders: Record<string, string> = {};

  // Check accept header
  const acceptHeader =
    headers['Accept'] ||
    headers['accept'] ||
    headers['ACCEPT'] ||
    'application/json, text/plain, */*';
  effectiveHeaders['accept'] = acceptHeader;

  // Authorization token
  const existingAuth =
    headers['Authorization'] || headers['authorization'] || headers['AUTHORIZATION'];
  if (existingAuth) {
    effectiveHeaders['Authorization'] = existingAuth;
  } else if (token) {
    effectiveHeaders['Authorization'] = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
  } else if (typeof window !== 'undefined') {
    const savedToken = localStorage.getItem('accessToken');
    if (savedToken) {
      effectiveHeaders['Authorization'] = `Bearer ${savedToken}`;
    }
  }

  // Copy custom headers (excluding axios internals or pseudo-headers)
  Object.entries(headers).forEach(([k, v]) => {
    const lowerKey = k.toLowerCase();
    if (
      !v ||
      typeof v === 'object' ||
      lowerKey === 'common' ||
      lowerKey === 'delete' ||
      lowerKey === 'get' ||
      lowerKey === 'head' ||
      lowerKey === 'post' ||
      lowerKey === 'put' ||
      lowerKey === 'patch' ||
      lowerKey === 'authorization' ||
      lowerKey === 'accept'
    ) {
      return;
    }
    effectiveHeaders[k] = String(v);
  });

  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;

  // For FormData, curl automatically generates the multipart boundary with -F
  if (isFormData) {
    delete effectiveHeaders['Content-Type'];
    delete effectiveHeaders['content-type'];
  } else if (
    data !== undefined &&
    data !== null &&
    upperMethod !== 'GET' &&
    upperMethod !== 'HEAD'
  ) {
    if (!effectiveHeaders['Content-Type'] && !effectiveHeaders['content-type']) {
      effectiveHeaders['Content-Type'] = 'application/json';
    }
  }

  // Append -H header lines
  Object.entries(effectiveHeaders).forEach(([headerKey, headerVal]) => {
    lines.push(`  -H '${headerKey}: ${escapeSingleQuotes(headerVal)}' \\`);
  });

  // Append payload
  if (isFormData) {
    const formLines: string[] = [];
    (data as FormData).forEach((val, key) => {
      if (typeof File !== 'undefined' && val instanceof File) {
        formLines.push(`  -F '${key}=@${val.name}' \\`);
      } else if (typeof Blob !== 'undefined' && val instanceof Blob) {
        formLines.push(`  -F '${key}=@blob' \\`);
      } else {
        formLines.push(`  -F '${key}=${escapeSingleQuotes(String(val))}' \\`);
      }
    });

    if (formLines.length > 0) {
      // Remove trailing slash from the last form line
      formLines[formLines.length - 1] = formLines[formLines.length - 1].replace(/ \\$/, '');
      lines.push(...formLines);
    } else {
      // Clean up previous line trailing slash if no form entries
      lines[lines.length - 1] = lines[lines.length - 1].replace(/ \\$/, '');
    }
  } else if (
    data !== undefined &&
    data !== null &&
    upperMethod !== 'GET' &&
    upperMethod !== 'HEAD'
  ) {
    const serialized = typeof data === 'string' ? data : safeSerialize(data, 2);
    lines.push(`  -d '${escapeSingleQuotes(serialized)}'`);
  } else {
    // Remove trailing backslash from the last header or url line
    lines[lines.length - 1] = lines[lines.length - 1].replace(/ \\$/, '');
  }

  return lines.join('\n');
};

/**
 * Log an outgoing Axios Request as cURL
 */
export const logAxiosRequest = (config: any) => {
  if (!isCurlLoggingEnabled()) return;

  try {
    const upperMethod = (config.method || 'GET').toUpperCase();
    const token =
      config.headers?.Authorization ||
      (typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null);

    // Resolve URI with query params
    const rawUri =
      typeof (config as any).getUri === 'function' ? (config as any).getUri() : config.url || '';

    const { directUrl, proxyUrl, cleanEndpoint } = resolveUrls(rawUri);
    const screen = getCurrentScreenPath();

    // Extract headers object
    const plainHeaders: Record<string, string> = {};
    if (config.headers) {
      const headerObj =
        typeof config.headers.toJSON === 'function' ? config.headers.toJSON() : config.headers;
      Object.entries(headerObj).forEach(([k, v]) => {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          plainHeaders[k] = String(v);
        }
      });
    }

    const swaggerCurl = buildCurlCommand({
      method: upperMethod,
      url: directUrl,
      headers: plainHeaders,
      data: config.data,
      token: token ? String(token) : undefined,
    });

    const proxyCurl = buildCurlCommand({
      method: upperMethod,
      url: proxyUrl,
      headers: plainHeaders,
      data: config.data,
      token: token ? String(token) : undefined,
    });

    // Save metadata on config for response/error correlation
    config._curlMeta = {
      startTime: Date.now(),
      method: upperMethod,
      cleanEndpoint,
      directUrl,
      proxyUrl,
      swaggerCurl,
      proxyCurl,
      screen,
    };

    console.groupCollapsed(
      `%c🌐 [API Request] [${upperMethod}] ${cleanEndpoint}  %c📍 ${screen}`,
      'color: #2563eb; font-weight: bold; font-size: 12px; background: #eff6ff; padding: 2px 6px; border-radius: 4px;',
      'color: #7c3aed; font-size: 11px; font-weight: 600; padding-left: 6px;'
    );
    console.log(
      '%c📋 cURL Command (Direct Backend / Swagger):',
      'color: #059669; font-weight: bold;'
    );
    console.log(swaggerCurl);
    console.log('%c🔗 Local Proxy cURL:', 'color: #4f46e5; font-weight: bold;');
    console.log(proxyCurl);

    if (config.params && Object.keys(config.params).length > 0) {
      console.log('%c🔍 Query Parameters:', 'color: #8b5cf6; font-weight: bold;', config.params);
    }
    if (config.data !== undefined && config.data !== null) {
      console.log('%c📦 Request Body Payload:', 'color: #f59e0b; font-weight: bold;', config.data);
    }
    console.log('%c📄 Request Headers:', 'color: #64748b; font-weight: bold;', plainHeaders);
    console.groupEnd();
  } catch (err) {
    console.warn('[cURL Logger] Failed to log request:', err);
  }
};

// Helper to automatically parse NDJSON or JSON strings for structured console display
const formatResponseData = (data: any): any => {
  if (typeof data !== 'string') return data;
  const trimmed = data.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return data;
  try {
    return JSON.parse(trimmed);
  } catch {
    // If standard JSON parse fails, check if response is newline-delimited JSON (NDJSON)
    if (trimmed.includes('\n')) {
      const lines = trimmed
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const parsedRecords: any[] = [];
      for (const line of lines) {
        try {
          parsedRecords.push(JSON.parse(line));
        } catch {
          return data;
        }
      }
      if (parsedRecords.length > 0) return parsedRecords;
    }
    return data;
  }
};

/**
 * Log an incoming Axios Response
 */
export const logAxiosResponse = (response: any) => {
  if (!isCurlLoggingEnabled()) return;

  try {
    const meta = response.config?._curlMeta;
    const duration = meta?.startTime ? Date.now() - meta.startTime : 0;
    const status = response.status || 200;
    const statusText = response.statusText ? ` ${response.statusText}` : '';
    const upperMethod = meta?.method || (response.config?.method || 'GET').toUpperCase();
    const endpoint = meta?.cleanEndpoint || response.config?.url || '';
    const screen = meta?.screen || getCurrentScreenPath();
    const formattedData = formatResponseData(response.data);

    const isSuccess = status >= 200 && status < 300;
    const statusColor = isSuccess ? '#059669' : '#d97706';
    const statusBg = isSuccess ? '#ecfdf5' : '#fffbeb';

    console.groupCollapsed(
      `%c${isSuccess ? '✅' : '⚠️'} [API Response ${status}${statusText}] (${duration}ms) [${upperMethod}] ${endpoint}  %c📍 ${screen}`,
      `color: ${statusColor}; font-weight: bold; font-size: 12px; background: ${statusBg}; padding: 2px 6px; border-radius: 4px;`,
      'color: #7c3aed; font-size: 11px; font-weight: 600; padding-left: 6px;'
    );
    console.log(
      '%cStatus Code:',
      `color: ${statusColor}; font-weight: bold;`,
      `${status}${statusText}`
    );
    console.log('%cDuration:', 'color: #64748b; font-weight: bold;', `${duration}ms`);
    if (meta?.directUrl) {
      console.log('%cDirect Backend URL:', 'color: #2563eb; font-weight: bold;', meta.directUrl);
    }
    if (meta?.proxyUrl) {
      console.log('%cLocal Proxy URL:', 'color: #4f46e5; font-weight: bold;', meta.proxyUrl);
    }
    console.log('%c📦 Response Data:', 'color: #0284c7; font-weight: bold;', formattedData);
    console.groupEnd();
  } catch (err) {
    console.warn('[cURL Logger] Failed to log response:', err);
  }
};

/**
 * Log an incoming Axios Error
 */
export const logAxiosError = (error: any) => {
  if (!isCurlLoggingEnabled()) return;

  try {
    const config = error?.config || {};
    const meta = config?._curlMeta;
    const duration = meta?.startTime ? Date.now() - meta.startTime : 0;
    const status = error?.response?.status || 'NETWORK_ERROR';
    const statusText = error?.response?.statusText ? ` ${error.response.statusText}` : '';
    const upperMethod = meta?.method || (config?.method || 'GET').toUpperCase();
    const endpoint = meta?.cleanEndpoint || config?.url || '';
    const screen = meta?.screen || getCurrentScreenPath();
    const errorData = error?.response?.data || error?.message || error;

    console.groupCollapsed(
      `%c❌ [API Error ${status}${statusText}] (${duration}ms) [${upperMethod}] ${endpoint}  %c📍 ${screen}`,
      'color: #dc2626; font-weight: bold; font-size: 12px; background: #fef2f2; padding: 2px 6px; border-radius: 4px;',
      'color: #7c3aed; font-size: 11px; font-weight: 600; padding-left: 6px;'
    );
    console.log('%cStatus Code:', 'color: #dc2626; font-weight: bold;', `${status}${statusText}`);
    console.log('%cDuration:', 'color: #64748b; font-weight: bold;', `${duration}ms`);
    if (meta?.directUrl) {
      console.log('%cDirect Backend URL:', 'color: #2563eb; font-weight: bold;', meta.directUrl);
    }
    if (meta?.proxyUrl) {
      console.log('%cLocal Proxy URL:', 'color: #4f46e5; font-weight: bold;', meta.proxyUrl);
    }
    if (meta?.swaggerCurl) {
      console.log('%c📋 Failed cURL Command (to reproduce):', 'color: #dc2626; font-weight: bold;');
      console.log(meta.swaggerCurl);
    }
    console.log(
      '%c⚠️ Error Details / Response Data:',
      'color: #dc2626; font-weight: bold;',
      errorData
    );
    console.groupEnd();
  } catch (err) {
    console.warn('[cURL Logger] Failed to log error:', err);
  }
};

/**
 * Global fetch interceptor for non-Axios API calls (e.g. streaming, ndjson, or direct fetch)
 * Active in both development and production environments.
 */
export const installGlobalFetchLogger = () => {
  if (!isCurlLoggingEnabled()) return;
  if ((window as any).__lakeeFetchLoggerInstalled) return;
  (window as any).__lakeeFetchLoggerInstalled = true;

  const originalFetch = window.fetch;

  window.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    // 1. Resolve URL string
    let url = '';
    if (typeof input === 'string') {
      url = input;
    } else if (input instanceof URL) {
      url = input.toString();
    } else if (input && typeof input === 'object' && 'url' in input) {
      url = (input as Request).url;
    }

    // 2. Filter out internal Next.js assets, HMR, hot-updates, favicon, and static assets
    const lowerUrl = url.toLowerCase();
    const isInternalOrStatic =
      !url ||
      url.includes('/_next/') ||
      url.includes('__next') ||
      url.includes('webpack-hmr') ||
      url.includes('.hot-update.') ||
      url.includes('/favicon.ico') ||
      lowerUrl.endsWith('.png') ||
      lowerUrl.endsWith('.jpg') ||
      lowerUrl.endsWith('.jpeg') ||
      lowerUrl.endsWith('.svg') ||
      lowerUrl.endsWith('.webp') ||
      lowerUrl.endsWith('.woff') ||
      lowerUrl.endsWith('.woff2') ||
      lowerUrl.endsWith('.css') ||
      lowerUrl.endsWith('.js') ||
      (init as any)?._skipCurlLog === true;

    if (isInternalOrStatic) {
      return originalFetch.apply(this, [input, init]);
    }

    const startTime = Date.now();
    const upperMethod = (
      init?.method ||
      (input && typeof input === 'object' && 'method' in input
        ? (input as Request).method
        : 'GET') ||
      'GET'
    ).toUpperCase();
    const { directUrl, proxyUrl, cleanEndpoint } = resolveUrls(url);
    const screen = getCurrentScreenPath();

    // Extract headers
    const plainHeaders: Record<string, string> = {};
    if (init?.headers) {
      if (init.headers instanceof Headers) {
        init.headers.forEach((val, key) => {
          plainHeaders[key] = val;
        });
      } else if (Array.isArray(init.headers)) {
        init.headers.forEach(([key, val]) => {
          plainHeaders[key] = val;
        });
      } else {
        Object.entries(init.headers).forEach(([k, v]) => {
          if (v) plainHeaders[k] = String(v);
        });
      }
    }

    const token =
      plainHeaders['Authorization'] ||
      plainHeaders['authorization'] ||
      localStorage.getItem('accessToken');

    const swaggerCurl = buildCurlCommand({
      method: upperMethod,
      url: directUrl,
      headers: plainHeaders,
      data: init?.body,
      token: token ? String(token) : undefined,
    });

    const proxyCurl = buildCurlCommand({
      method: upperMethod,
      url: proxyUrl,
      headers: plainHeaders,
      data: init?.body,
      token: token ? String(token) : undefined,
    });

    console.groupCollapsed(
      `%c🌐 [Fetch Request] [${upperMethod}] ${cleanEndpoint}  %c📍 ${screen}`,
      'color: #0284c7; font-weight: bold; font-size: 12px; background: #f0f9ff; padding: 2px 6px; border-radius: 4px;',
      'color: #7c3aed; font-size: 11px; font-weight: 600; padding-left: 6px;'
    );
    console.log(
      '%c📋 cURL Command (Direct Backend / Swagger):',
      'color: #059669; font-weight: bold;'
    );
    console.log(swaggerCurl);
    console.log('%c🔗 Local Proxy cURL:', 'color: #4f46e5; font-weight: bold;');
    console.log(proxyCurl);
    if (init?.body) {
      console.log('%c📦 Request Body:', 'color: #f59e0b; font-weight: bold;', init.body);
    }
    console.log('%c📄 Request Headers:', 'color: #64748b; font-weight: bold;', plainHeaders);
    console.groupEnd();

    try {
      const response = await originalFetch.apply(this, [input, init]);
      const duration = Date.now() - startTime;
      const status = response.status;
      const statusText = response.statusText ? ` ${response.statusText}` : '';
      const isSuccess = response.ok;
      const statusColor = isSuccess ? '#059669' : '#d97706';
      const statusBg = isSuccess ? '#ecfdf5' : '#fffbeb';

      // Clone response to inspect body without consuming the original stream
      try {
        const cloned = response.clone();
        const contentType = cloned.headers.get('content-type') || '';

        let responseBody: any = '[Streaming/Raw Body]';
        if (contentType.includes('application/json')) {
          responseBody = await cloned.json();
        } else if (contentType.includes('text/') || contentType.includes('ndjson')) {
          const text = await cloned.text();
          responseBody = text.length > 2000 ? `${text.slice(0, 2000)}... [truncated]` : text;
        }

        console.groupCollapsed(
          `%c${isSuccess ? '✅' : '⚠️'} [Fetch Response ${status}${statusText}] (${duration}ms) [${upperMethod}] ${cleanEndpoint}  %c📍 ${screen}`,
          `color: ${statusColor}; font-weight: bold; font-size: 12px; background: ${statusBg}; padding: 2px 6px; border-radius: 4px;`,
          'color: #7c3aed; font-size: 11px; font-weight: 600; padding-left: 6px;'
        );
        console.log(
          '%cStatus Code:',
          `color: ${statusColor}; font-weight: bold;`,
          `${status}${statusText}`
        );
        console.log('%cDuration:', 'color: #64748b; font-weight: bold;', `${duration}ms`);
        console.log('%cDirect Backend URL:', 'color: #2563eb; font-weight: bold;', directUrl);
        console.log('%cLocal Proxy URL:', 'color: #4f46e5; font-weight: bold;', proxyUrl);
        console.log('%c📦 Response Data:', 'color: #0284c7; font-weight: bold;', responseBody);
        console.groupEnd();
      } catch {
        // In case cloning or body reading fails (e.g. streaming lock)
        console.groupCollapsed(
          `%c${isSuccess ? '✅' : '⚠️'} [Fetch Response ${status}${statusText}] (${duration}ms) [${upperMethod}] ${cleanEndpoint}  %c📍 ${screen}`,
          `color: ${statusColor}; font-weight: bold; font-size: 12px; background: ${statusBg}; padding: 2px 6px; border-radius: 4px;`,
          'color: #7c3aed; font-size: 11px; font-weight: 600; padding-left: 6px;'
        );
        console.log(
          '%cStatus Code:',
          `color: ${statusColor}; font-weight: bold;`,
          `${status}${statusText}`
        );
        console.log('%cDuration:', 'color: #64748b; font-weight: bold;', `${duration}ms`);
        console.groupEnd();
      }

      return response;
    } catch (fetchErr: any) {
      const duration = Date.now() - startTime;
      console.groupCollapsed(
        `%c❌ [Fetch Error] (${duration}ms) [${upperMethod}] ${cleanEndpoint}  %c📍 ${screen}`,
        'color: #dc2626; font-weight: bold; font-size: 12px; background: #fef2f2; padding: 2px 6px; border-radius: 4px;',
        'color: #7c3aed; font-size: 11px; font-weight: 600; padding-left: 6px;'
      );
      console.log('%cDuration:', 'color: #64748b; font-weight: bold;', `${duration}ms`);
      console.log('%cDirect Backend URL:', 'color: #2563eb; font-weight: bold;', directUrl);
      console.log('%cLocal Proxy URL:', 'color: #4f46e5; font-weight: bold;', proxyUrl);
      console.log('%c📋 Failed cURL Command (to reproduce):', 'color: #dc2626; font-weight: bold;');
      console.log(swaggerCurl);
      console.log('%c⚠️ Error Details:', 'color: #dc2626; font-weight: bold;', fetchErr);
      console.groupEnd();

      throw fetchErr;
    }
  };
};
