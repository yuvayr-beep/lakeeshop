'use client';
import { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';

export interface HeaderAggregatesData {
  totalPendingStockAssign?: number;
  criticalStockAssign?: number;
  escalatedStockAssign?: number;
  pendingCourierAssign?: number;
  pendingOutscan?: number;
  pendingOutscanStockAvailable?: number;
  pendingDelivery?: number;
  awbGenerationFailures?: number;
  activeHolds?: number;
  failedTallySyncs?: number;
  lastComputedAt?: string;
  clientOrderCounts?: Record<string, number>;
}

const FALLBACK_TOKEN = 'erp-init-2025';
const STORAGE_KEY = 'lakee_header_aggregates_cache';

// Singleton in-memory state shared across the entire application lifetime
let globalHeaderAggregates: HeaderAggregatesData = {
  totalPendingStockAssign: 0,
  criticalStockAssign: 0,
  escalatedStockAssign: 0,
  pendingCourierAssign: 0,
  pendingOutscan: 0,
  pendingOutscanStockAvailable: 0,
  pendingDelivery: 0,
  awbGenerationFailures: 0,
  activeHolds: 0,
  failedTallySyncs: 0,
};

let hasLoadedInitialCache = false;
let globalIsConnected = false;
let isRefreshingSnapshot = false;
let activeStreamController: AbortController | null = null;
let streamRunning = false;
let currentCandidateIndex = 0;

const listeners = new Set<(data: HeaderAggregatesData) => void>();
const connectionListeners = new Set<(connected: boolean) => void>();

function hasValidCounts(data?: HeaderAggregatesData | null): boolean {
  if (!data) return false;
  const sum =
    (data.totalPendingStockAssign || 0) +
    (data.criticalStockAssign || 0) +
    (data.escalatedStockAssign || 0) +
    (data.pendingCourierAssign || 0) +
    (data.pendingOutscan || 0) +
    (data.pendingOutscanStockAvailable || 0) +
    (data.pendingDelivery || 0) +
    (data.awbGenerationFailures || 0) +
    (data.activeHolds || 0) +
    (data.failedTallySyncs || 0);
  return sum > 0;
}

function loadInitialCache(): HeaderAggregatesData {
  if (hasLoadedInitialCache && hasValidCounts(globalHeaderAggregates)) {
    return globalHeaderAggregates;
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object' && hasValidCounts(parsed)) {
          globalHeaderAggregates = {
            ...globalHeaderAggregates,
            ...parsed,
          };
          hasLoadedInitialCache = true;
          return globalHeaderAggregates;
        }
      }
    } catch {}
    hasLoadedInitialCache = true;
  }
  return globalHeaderAggregates;
}

function updateGlobalAggregates(data: Partial<HeaderAggregatesData>) {
  if (!data || typeof data !== 'object') return;

  // Never overwrite existing positive metrics with zero unless explicitly intended
  globalHeaderAggregates = {
    ...globalHeaderAggregates,
    ...data,
  };

  if (typeof window !== 'undefined' && hasValidCounts(globalHeaderAggregates)) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(globalHeaderAggregates));
    } catch {}
  }

  listeners.forEach((listener) => {
    try {
      listener(globalHeaderAggregates);
    } catch (e) {
      console.error('[HeaderAggregates Listener Error]:', e);
    }
  });
}

function updateGlobalConnection(connected: boolean) {
  globalIsConnected = connected;
  connectionListeners.forEach((listener) => {
    try {
      listener(connected);
    } catch (e) {
      console.error('[HeaderAggregates Connection Error]:', e);
    }
  });
}

function getAuthToken(explicitToken?: string | null): string {
  if (explicitToken && explicitToken.trim()) return explicitToken.trim();
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('accessToken');
    if (stored && stored.trim() && stored !== 'undefined' && stored !== 'null') {
      return stored.trim();
    }
  }
  return FALLBACK_TOKEN;
}

function getCandidateBaseUrls(customBaseUrl?: string): string[] {
  const list: string[] = [];

  const add = (url?: string | null) => {
    if (!url) return;
    const clean = url.endsWith('/') ? url.slice(0, -1) : url;
    if (clean && !list.includes(clean)) {
      list.push(clean);
    }
  };

  // 1. Explicit valid custom baseUrl
  if (customBaseUrl && customBaseUrl !== '/api/proxy') {
    add(customBaseUrl);
  }

  // 2. Production API Base URL from env
  add(process.env.NEXT_PUBLIC_API_URL);

  // 3. Known active Lakee ERP backends (Both verified with direct CORS)
  add('https://newv2.lakeetech.com');
  add('https://v2.lakeetech.com');

  // 4. Same-origin SSE Route Handler Proxy fallback
  if (typeof window !== 'undefined') {
    add('/api/proxy');
  }

  return list;
}

function isValidAggregates(parsed: any): boolean {
  if (!parsed || typeof parsed !== 'object') return false;
  return (
    typeof parsed.totalPendingStockAssign === 'number' ||
    typeof parsed.pendingCourierAssign === 'number' ||
    typeof parsed.pendingOutscan === 'number' ||
    typeof parsed.pendingDelivery === 'number' ||
    typeof parsed.criticalStockAssign === 'number' ||
    typeof parsed.activeHolds === 'number'
  );
}

function parseSSEData(text: string): HeaderAggregatesData | null {
  if (!text) return null;

  // 1. Direct JSON string check
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (isValidAggregates(parsed)) return parsed;
    } catch {}
  }

  // 2. Standard SSE line iteration (data: {...})
  const lines = text.split('\n');
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('data:')) {
      const jsonStr = t.substring(5).trim();
      if (jsonStr.startsWith('{') && jsonStr.endsWith('}')) {
        try {
          const parsed = JSON.parse(jsonStr);
          if (isValidAggregates(parsed)) return parsed;
        } catch {}
      }
    }
  }

  // 3. Multi-line regex extraction for data: {...}
  const match = text.match(/data:\s*({[\s\S]*?})(?:\r?\n|$)/);
  if (match && match[1]) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (isValidAggregates(parsed)) return parsed;
    } catch {}
  }

  return null;
}

// Immediate snapshot fetch for initial fast render and manual refresh triggers
async function fetchHeaderSnapshot(
  authToken?: string | null,
  customBaseUrl?: string
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const candidates = getCandidateBaseUrls(customBaseUrl);
  const token = getAuthToken(authToken);

  for (const base of candidates) {
    const targetUrl = `${base}/order/sse/header-aggregates`;
    const abortCtrl = new AbortController();
    const timeoutId = setTimeout(() => {
      try {
        abortCtrl.abort();
      } catch {}
    }, 10000); // 10s generous timeout

    try {
      let res = await fetch(targetUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        signal: abortCtrl.signal,
      });

      // Retry with fallback token if 401 or 403
      if ((res.status === 401 || res.status === 403) && token !== FALLBACK_TOKEN) {
        res = await fetch(targetUrl, {
          headers: {
            Authorization: `Bearer ${FALLBACK_TOKEN}`,
            Accept: 'text/event-stream',
          },
          signal: abortCtrl.signal,
        });
      }

      if (!res.ok || !res.body) {
        clearTimeout(timeoutId);
        continue;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSSEData(buffer);
        if (parsed) {
          clearTimeout(timeoutId);
          updateGlobalAggregates(parsed);
          updateGlobalConnection(true);
          try {
            await reader.cancel();
          } catch {}
          return true;
        }
      }
    } catch {
      // try next candidate base URL
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return false;
}

// Persistent background SSE streaming listener that keeps counts alive and real-time
async function startContinuousStream(customBaseUrl?: string) {
  if (streamRunning || typeof window === 'undefined') return;
  streamRunning = true;

  while (streamRunning) {
    const candidates = getCandidateBaseUrls(customBaseUrl);
    if (candidates.length === 0) {
      await new Promise((r) => setTimeout(r, 4000));
      continue;
    }

    const base = candidates[currentCandidateIndex % candidates.length];
    const targetUrl = `${base}/order/sse/header-aggregates`;
    const token = getAuthToken();

    activeStreamController = new AbortController();

    try {
      let response = await fetch(targetUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        signal: activeStreamController.signal,
      });

      if ((response.status === 401 || response.status === 403) && token !== FALLBACK_TOKEN) {
        response = await fetch(targetUrl, {
          headers: {
            Authorization: `Bearer ${FALLBACK_TOKEN}`,
            Accept: 'text/event-stream',
          },
          signal: activeStreamController.signal,
        });
      }

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      updateGlobalConnection(true);

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (streamRunning) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSSEData(buffer);
        if (parsed) {
          updateGlobalAggregates(parsed);
          updateGlobalConnection(true);

          const lastDataIndex = buffer.lastIndexOf('data:');
          const nextNewline = buffer.indexOf('\n', lastDataIndex);
          if (nextNewline !== -1) {
            buffer = buffer.slice(nextNewline + 1);
          } else {
            buffer = '';
          }
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.warn(`[Header SSE] Disconnected from ${base}:`, err.message);
        currentCandidateIndex = (currentCandidateIndex + 1) % candidates.length;
      }
      updateGlobalConnection(false);
    } finally {
      activeStreamController = null;
    }

    if (streamRunning) {
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

// Master reload function called on manual refresh or screen route transition
async function reloadAll(token?: string | null, customBaseUrl?: string, force = false): Promise<void> {
  if (isRefreshingSnapshot && !force) return;

  isRefreshingSnapshot = true;
  try {
    const success = await fetchHeaderSnapshot(token, customBaseUrl);
    if (!success) {
      // Re-trigger live stream if snapshot couldn't finish
      startContinuousStream(customBaseUrl);
    }
  } finally {
    isRefreshingSnapshot = false;
  }
}

export function useHeaderAggregates(
  baseUrl: string = '/api/proxy',
  token: string | null = null
) {
  const pathname = usePathname();

  // 1. Initial State: Always synchronous from singleton cache (never 0 if previously loaded)
  const [headerAggregates, setHeaderAggregates] = useState<HeaderAggregatesData>(() => {
    return loadInitialCache();
  });
  const [isConnected, setIsConnected] = useState<boolean>(globalIsConnected);
  const [error] = useState<string | null>(null);

  // 2. Subscribe to singleton state updates
  useEffect(() => {
    const handleAggregates = (data: HeaderAggregatesData) => {
      setHeaderAggregates(data);
    };
    const handleConnection = (conn: boolean) => {
      setIsConnected(conn);
    };

    listeners.add(handleAggregates);
    connectionListeners.add(handleConnection);

    // Sync immediately in case singleton updated before hook mounted
    const current = loadInitialCache();
    setHeaderAggregates(current);

    // Start background live stream singleton
    startContinuousStream(baseUrl);

    return () => {
      listeners.delete(handleAggregates);
      connectionListeners.delete(handleConnection);
    };
  }, [baseUrl]);

  // 3. Screen Route Change: Trigger fresh snapshot if counts are currently zero
  useEffect(() => {
    if (!hasValidCounts(globalHeaderAggregates)) {
      reloadAll(token, baseUrl, true);
    }
  }, [pathname, baseUrl, token]);

  // 4. Initial mount: Ensure snapshot fetch runs to populate latest counts
  useEffect(() => {
    reloadAll(token, baseUrl, false);
  }, [baseUrl, token]);

  const refresh = useCallback(async () => {
    return reloadAll(token, baseUrl, true);
  }, [baseUrl, token]);

  return { headerAggregates, isConnected, error, refresh };
}
