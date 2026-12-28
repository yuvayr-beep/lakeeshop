import axios from 'axios';
import { logAxiosRequest, logAxiosResponse, logAxiosError } from '@/lib/curlLogger';
import {
  annotateServiceUnavailableError,
  extractRefreshedTokens,
  isAuthLifecycleUrl,
  isJwtAccessTokenActive,
  markServiceRecovered,
} from '@/lib/serviceHealth';

let isRefreshing = false;
let failedQueue: any[] = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Backend integration point: Replace baseURL with environment variable
const axiosInstance = axios?.create({
  baseURL: '/api/proxy',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 1200000, // 20 minutes default timeout across the application
});

axiosInstance?.interceptors?.request?.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('accessToken');
      if (token) {
        // Only set the Authorization header if it is not already explicitly set
        if (!config.headers.Authorization) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        (config as any)._authTokenUsed = token;
      }
    }
    // Remove Content-Type for FormData so browser/Axios sets correct multipart boundary
    if (config.data instanceof FormData && config.headers) {
      if (typeof (config.headers as any).delete === 'function') {
        (config.headers as any).delete('Content-Type');
        (config.headers as any).delete('content-type');
      }
      delete (config.headers as any)['Content-Type'];
      delete (config.headers as any)['content-type'];
    }
    // Log copy-pasteable cURL command in development environment alone
    logAxiosRequest(config);

    return config;
  },
  (error) => Promise.reject(error)
);

axiosInstance?.interceptors?.response?.use(
  (response) => {
    markServiceRecovered(response?.config?.url);
    // Log API response in development environment alone
    logAxiosResponse(response);
    return response;
  },
  async (error) => {
    // Log API error in development environment alone
    logAxiosError(error);

    const originalRequest = error.config as any;
    const status = error?.response?.status;
    const requestUrl = originalRequest?.url || '';
    const isAuthEndpoint = isAuthLifecycleUrl(requestUrl);
    const isProxyOrNetworkDown =
      (!error?.response && error?.code !== 'ERR_CANCELED') ||
      status === 502 ||
      status === 503 ||
      (status === 500 &&
        (typeof error?.response?.data !== 'object' || error?.response?.data === null));

    // 1. Upstream microservice stopped or restarting (502 / 503 / proxy 500 / network refused):
    //    isolate without touching the user's login session
    if (isProxyOrNetworkDown && !isAuthEndpoint) {
      annotateServiceUnavailableError(error, requestUrl);
      return Promise.reject(error);
    }

    // 2. If a non-auth microservice still returns 401 after we already retried with a fresh token,
    //    keep the user logged in — the microservice itself is currently unavailable/restarting.
    if (status === 401 && originalRequest?._retry && !isAuthEndpoint) {
      annotateServiceUnavailableError(
        error,
        requestUrl,
        'Your session remains active; only this service is currently unavailable.'
      );
      return Promise.reject(error);
    }

    // 3. Check if the error response is 401 on a non-auth-lifecycle route and hasn't been retried yet
    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      if (typeof window === 'undefined') {
        return Promise.reject(error);
      }

      const handleSessionExpired = () => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('expiresIn');
        localStorage.removeItem('tokenType');
        localStorage.removeItem('userPhone');
        localStorage.removeItem('idle_is_locked');
        localStorage.removeItem('isLocked');
        localStorage.removeItem('idle_last_active_time');
        window.location.href = '/';
      };

      // If another request or browser tab already refreshed the accessToken cleanly, retry with it
      const latestToken = localStorage.getItem('accessToken');
      if (
        latestToken &&
        originalRequest._authTokenUsed &&
        latestToken !== originalRequest._authTokenUsed
      ) {
        originalRequest._retry = true;
        originalRequest.headers.Authorization = `Bearer ${latestToken}`;
        return axiosInstance(originalRequest);
      }

      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) {
        // Never wipe an active non-expired session if a single business microservice fails auth checks
        if (isJwtAccessTokenActive(latestToken)) {
          annotateServiceUnavailableError(
            error,
            requestUrl,
            'Your session remains active; please retry when the service is back online.'
          );
          return Promise.reject(error);
        }
        handleSessionExpired();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // If already refreshing, queue this request
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest._retry = true;
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosInstance(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Call the refresh API. We use basic axios to bypass interceptors
        const response = await axios.post(
          '/api/proxy/auth/refresh',
          {},
          {
            headers: {
              Authorization: `Bearer ${refreshToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 15000,
          }
        );

        const refreshed = extractRefreshedTokens(response.data);
        if (!refreshed?.accessToken) {
          throw new Error('Malformed token refresh response');
        }

        // Save new tokens cleanly (preserve existing refreshToken if response omits it)
        localStorage.setItem('accessToken', refreshed.accessToken);
        localStorage.setItem('refreshToken', refreshed.refreshToken || refreshToken);
        if (refreshed.expiresIn !== undefined) {
          localStorage.setItem('expiresIn', String(refreshed.expiresIn));
        }
        if (refreshed.tokenType) {
          localStorage.setItem('tokenType', refreshed.tokenType);
        }
        localStorage.removeItem('idle_is_locked');
        localStorage.removeItem('isLocked');
        localStorage.setItem('idle_last_active_time', Date.now().toString());

        isRefreshing = false;
        processQueue(null, refreshed.accessToken);

        // Retry original request
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return axiosInstance(originalRequest);
      } catch (refreshError: any) {
        isRefreshing = false;
        processQueue(refreshError, null);

        // Multi-tab rotating-token race guard: if another tab wrote a newer token while we waited, retry with it
        const postCatchToken = localStorage.getItem('accessToken');
        if (
          postCatchToken &&
          originalRequest._authTokenUsed &&
          postCatchToken !== originalRequest._authTokenUsed
        ) {
          originalRequest.headers.Authorization = `Bearer ${postCatchToken}`;
          return axiosInstance(originalRequest);
        }

        // Keep freshly logged-in / active non-expired sessions alive if a non-auth service
        // failed or auth could not verify against a stopped microservice.
        if (isJwtAccessTokenActive(postCatchToken)) {
          annotateServiceUnavailableError(
            error,
            requestUrl,
            'Your session remains active; this service is currently unavailable.'
          );
          return Promise.reject(error);
        }

        // ONLY log out when token is expired/inactive AND Auth explicitly rejects refresh (401/403).
        const refreshStatus = refreshError?.response?.status;
        if (refreshStatus === 401 || refreshStatus === 403) {
          handleSessionExpired();
        } else {
          annotateServiceUnavailableError(
            refreshError,
            '/auth/refresh',
            'Authentication service is temporarily unreachable. Your session was kept active — please retry.'
          );
        }

        return Promise.reject(refreshError);
      }
    }

    // Clean, user-friendly messages for timeouts and 504 Gateway Timeouts
    if (error?.code === 'ECONNABORTED' || (error?.message && error.message.toLowerCase().includes('timeout'))) {
      error.message = 'Client Timeout: The request timed out while waiting for the server. Try printing or processing in smaller batches.';
    } else if (status === 504) {
      if (typeof error.response?.data === 'string' && error.response.data.includes('<html')) {
        error.message = 'Gateway Timeout (504): The upstream server took longer than 60s to respond. Please retry shortly.';
      } else if (!isAuthEndpoint) {
        annotateServiceUnavailableError(error, requestUrl, 'Gateway timed out waiting for the service.');
      }
    }

    return Promise.reject(error);
  }
);

export default axiosInstance;
