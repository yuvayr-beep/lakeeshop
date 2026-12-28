import { toast } from 'sonner';

export interface ServiceInfo {
  key: string;
  label: string;
}

export interface UnavailableServiceEntry {
  key: string;
  label: string;
  message: string;
  updatedAt: number;
}

const SERVICE_PREFIXES: Array<{ prefix: string; info: ServiceInfo }> = [
  { prefix: '/reports/', info: { key: 'reports', label: 'Reports Service' } },
  { prefix: '/auth/', info: { key: 'auth', label: 'Authentication Service' } },
  { prefix: '/users/', info: { key: 'users', label: 'Users Service' } },
  { prefix: '/order/', info: { key: 'order', label: 'Order Service' } },
  { prefix: '/prod/', info: { key: 'prod', label: 'Product Service' } },
  { prefix: '/stock/', info: { key: 'stock', label: 'Stock Service' } },
  { prefix: '/vendor/', info: { key: 'vendor', label: 'Supplier Service' } },
  { prefix: '/client/', info: { key: 'client', label: 'Client Service' } },
  { prefix: '/courier/', info: { key: 'courier', label: 'Courier Service' } },
  { prefix: '/finance/', info: { key: 'finance', label: 'Finance Service' } },
  { prefix: '/billing/', info: { key: 'finance', label: 'Finance Service' } },
  { prefix: '/media/', info: { key: 'media', label: 'Media Service' } },
];

const AUTH_LIFECYCLE_PATHS = [
  '/auth/signin',
  '/auth/login',
  '/auth/verify-otp',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/logout',
];

const TOAST_COOLDOWN_MS = 30_000;
const lastToastByService = new Map<string, number>();
const unavailableServicesMap = new Map<string, UnavailableServiceEntry>();
const listeners = new Set<() => void>();

function emitHealthChange(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getUnavailableServices(): UnavailableServiceEntry[] {
  return Array.from(unavailableServicesMap.values());
}

export function subscribeUnavailableServices(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissUnavailableService(serviceKey: string): void {
  if (unavailableServicesMap.delete(serviceKey)) {
    emitHealthChange();
  }
}

function normalizeEndpointPath(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let cleaned = rawUrl.trim();
  const proxyIdx = cleaned.indexOf('/api/proxy');
  if (proxyIdx !== -1) {
    cleaned = cleaned.slice(proxyIdx + '/api/proxy'.length);
  } else if (/^https?:\/\//i.test(cleaned)) {
    try {
      cleaned = new URL(cleaned).pathname;
    } catch {
      // Keep original path string
    }
  }
  const queryIdx = cleaned.indexOf('?');
  if (queryIdx !== -1) {
    cleaned = cleaned.slice(0, queryIdx);
  }
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

export function getServiceInfoFromUrl(rawUrl?: string): ServiceInfo {
  const path = normalizeEndpointPath(rawUrl).toLowerCase();
  for (const entry of SERVICE_PREFIXES) {
    if (path.startsWith(entry.prefix)) {
      return entry.info;
    }
  }
  return { key: 'backend', label: 'Backend Service' };
}

export function isAuthLifecycleUrl(rawUrl?: string): boolean {
  const path = normalizeEndpointPath(rawUrl).toLowerCase();
  return AUTH_LIFECYCLE_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * Checks whether a JWT access token is present and has not expired client-side
 * (with a 15-second clock-skew buffer).
 */
export function isJwtAccessTokenActive(token?: string | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length < 2) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload?.exp !== 'number') return false;
    return Date.now() < payload.exp * 1000 - 15_000;
  } catch {
    return false;
  }
}

export interface RefreshedTokenPayload {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  tokenType?: string;
}

/**
 * Extracts auth tokens safely from either a flat `/auth/signin` or `/auth/refresh` response
 * or a `{ success, data: { ... } }` envelope. Returns null if `accessToken` is missing.
 */
export function extractRefreshedTokens(rawData: unknown): RefreshedTokenPayload | null {
  if (!rawData || typeof rawData !== 'object') return null;
  const root = rawData as Record<string, unknown>;
  const source =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const accessToken =
    typeof source.accessToken === 'string' && source.accessToken.trim() !== ''
      ? source.accessToken.trim()
      : null;

  if (!accessToken) return null;

  return {
    accessToken,
    refreshToken:
      typeof source.refreshToken === 'string' && source.refreshToken.trim() !== ''
        ? source.refreshToken.trim()
        : undefined,
    expiresIn: typeof source.expiresIn === 'number' ? source.expiresIn : undefined,
    tokenType:
      typeof source.tokenType === 'string' && source.tokenType.trim() !== ''
        ? source.tokenType.trim()
        : undefined,
  };
}

/**
 * Annotates an Axios error from a temporarily unavailable/stopped microservice,
 * records it for UI banners, and shows a throttled warning toast without logging out.
 */
export function annotateServiceUnavailableError(
  error: any,
  rawUrl?: string,
  customNote?: string
): void {
  const service = getServiceInfoFromUrl(rawUrl);
  const message = `${service.label} is currently not available. ${
    customNote || 'Please try again in a moment.'
  }`;

  if (error && typeof error === 'object') {
    error.isServiceUnavailable = true;
    error.serviceKey = service.key;
    error.serviceName = service.label;
    error.message = message;
  }

  unavailableServicesMap.set(service.key, {
    key: service.key,
    label: service.label,
    message,
    updatedAt: Date.now(),
  });
  emitHealthChange();

  if (typeof window !== 'undefined') {
    const now = Date.now();
    const lastShown = lastToastByService.get(service.key) ?? 0;
    if (now - lastShown >= TOAST_COOLDOWN_MS) {
      lastToastByService.set(service.key, now);
      toast.warning(message, {
        id: `svc-unavailable-${service.key}`,
        duration: 5000,
      });
    }
  }
}

export function markServiceRecovered(rawUrl?: string): void {
  const service = getServiceInfoFromUrl(rawUrl);
  lastToastByService.delete(service.key);
  if (unavailableServicesMap.delete(service.key)) {
    emitHealthChange();
  }
}
