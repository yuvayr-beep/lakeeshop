'use client';

import { useCallback, useEffect, useState } from 'react';
import { MenuModule, filterMenuModulesForUser, getLoggedInUserId } from '@/constants/menuData';
import { permissionService } from '@/services/permission.service';
import { useAppSelector } from '@/redux/hooks';

interface NavCacheState {
  cacheKey: string | null;
  modules: MenuModule[];
  roleIds: number[];
  loading: boolean;
  error: string | null;
}

let sharedState: NavCacheState = {
  cacheKey: null,
  modules: [],
  roleIds: [],
  loading: false,
  error: null,
};

let inflightPromise: Promise<void> | null = null;
let inflightKey: string | null = null;
let lastLoadContext: { key: string; userId: number | null; token: string } | null = null;
const listeners = new Set<() => void>();

const emitChange = () => {
  listeners.forEach((cb) => cb());
};

export const clearNavigationMenuCache = () => {
  sharedState = {
    cacheKey: null,
    modules: [],
    roleIds: [],
    loading: false,
    error: null,
  };
  inflightPromise = null;
  inflightKey = null;
  lastLoadContext = null;
  emitChange();
};

export const refreshNavigationMenu = async () => {
  if (!lastLoadContext) {
    clearNavigationMenuCache();
    return;
  }
  await loadForKey(lastLoadContext.key, lastLoadContext.userId, lastLoadContext.token, true);
};

const loadForKey = async (
  key: string,
  userId: number | null,
  token: string | null,
  force = false
) => {
  if (!token) {
    clearNavigationMenuCache();
    return;
  }

  if (!force && sharedState.cacheKey === key && !sharedState.loading && !sharedState.error) {
    return;
  }

  if (!force && inflightPromise && inflightKey === key) {
    return inflightPromise;
  }

  sharedState = {
    ...sharedState,
    cacheKey: key,
    loading: true,
    error: null,
  };
  emitChange();

  inflightKey = key;
  lastLoadContext = { key, userId, token };
  inflightPromise = (async () => {
    try {
      const { modules, roleIds } = await permissionService.fetchRoleBasedNavigationMenu(
        userId,
        token
      );
      const filtered = filterMenuModulesForUser(modules, userId);
      // Only commit if key is still relevant (not logged out mid-flight)
      if (inflightKey === key) {
        sharedState = {
          cacheKey: key,
          modules: filtered,
          roleIds,
          loading: false,
          error: null,
        };
      }
    } catch (err: any) {
      if (inflightKey === key) {
        sharedState = {
          cacheKey: key,
          modules: [],
          roleIds: [],
          loading: false,
          error: err?.message || 'Failed to load navigation menu',
        };
      }
    } finally {
      if (inflightKey === key) {
        inflightPromise = null;
      }
      emitChange();
    }
  })();

  return inflightPromise;
};

export function useNavigationMenu() {
  const authToken = useAppSelector((s) => s.auth.token);
  const userProfileId = useAppSelector((s) => s.user.profile?.id);
  const [mounted, setMounted] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const effectiveToken = mounted
    ? authToken || (typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null)
    : null;
  const userId = mounted ? getLoggedInUserId(userProfileId, effectiveToken) : null;
  const NAV_CACHE_VERSION = 'v2';
  const cacheKey =
    mounted && effectiveToken
      ? `${NAV_CACHE_VERSION}::${userId ?? 'anon'}::${effectiveToken.slice(-24)}`
      : null;

  useEffect(() => {
    if (!mounted) return;
    if (!cacheKey || !effectiveToken) {
      if (sharedState.cacheKey !== null || sharedState.modules.length > 0) {
        clearNavigationMenuCache();
      }
      return;
    }
    loadForKey(cacheKey, userId, effectiveToken);
  }, [mounted, cacheKey, userId, effectiveToken]);

  const refreshMenu = useCallback(async () => {
    if (!cacheKey || !effectiveToken) return;
    await loadForKey(cacheKey, userId, effectiveToken, true);
  }, [cacheKey, userId, effectiveToken]);

  const isCurrentCache = Boolean(cacheKey && sharedState.cacheKey === cacheKey);

  return {
    menuModules: isCurrentCache ? sharedState.modules : [],
    roleIds: isCurrentCache ? sharedState.roleIds : [],
    loading: !mounted || (Boolean(cacheKey) && (!isCurrentCache || sharedState.loading)),
    error: isCurrentCache ? sharedState.error : null,
    refreshMenu,
  };
}
