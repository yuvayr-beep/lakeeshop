/**
 * Application Environment Configuration
 * Centralized resolution of Backend API URLs and Execution Environments
 */

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'https://newv2.lakeetech.com'
    : 'https://v2.lakeetech.com');

export const PROXY_BASE_URL = '/api/proxy';

/**
 * Evaluates whether the application is running in the development environment alone.
 * Strict checks ensure it returns true exclusively during local dev or dev-designated builds.
 */
export const isDevEnvironment = (): boolean => {
  // 1. Explicit production override (e.g. build:prod or production environment)
  if (process.env.NEXT_PUBLIC_APP_ENV === 'production') {
    return false;
  }

  // 2. Explicit development flag
  if (process.env.NEXT_PUBLIC_APP_ENV === 'development') {
    return true;
  }

  // 3. Next.js standard dev server mode (npm run dev / next dev)
  if (process.env.NODE_ENV === 'development') {
    return true;
  }

  // 4. Client-side browser checks
  if (typeof window !== 'undefined') {
    // Manual kill-switch in browser console if desired: window.__DISABLE_CURL_LOGGING__ = true
    if ((window as any).__DISABLE_CURL_LOGGING__ === true) {
      return false;
    }

    const host = (window.location.hostname || '').toLowerCase();

    // Known production hosts - strictly disabled
    if (host === 'newv2.lakeetech.com' || host === 'lakeetech.com') {
      return false;
    }

    // Local / development hosts
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.includes('dev') ||
      host.includes('v2.lakee1508operation.com') ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      host.endsWith('.local')
    ) {
      return true;
    }
  }

  // 5. Target API points to development backend (v2 vs newv2)
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || API_BASE_URL || '';
  if (apiUrl.includes('v2.lakeetech.com') && !apiUrl.includes('newv2.lakeetech.com')) {
    return true;
  }

  return false;
};

export const isDevelopment = isDevEnvironment;

export const isProduction = !isDevEnvironment();
