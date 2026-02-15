import type { ApiError } from '@/types';
import { useAuthStore } from '@/hooks/use-auth';

// Use the Next.js rewrite proxy (same-origin /api/*) to avoid CORS issues.
// Falls back to direct API URL only on the server side.
const API_BASE = typeof window !== 'undefined'
  ? ''
  : (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001');

interface RequestOptions {
  token?: string;
  headers?: Record<string, string>;
}

class ApiClientError extends Error {
  statusCode: number;

  constructor(error: ApiError) {
    const msg = Array.isArray(error.message)
      ? error.message.join(', ')
      : error.message;
    super(msg);
    this.statusCode = error.statusCode;
    this.name = 'ApiClientError';
    Object.assign(this, error);
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshToken(): Promise<string | null> {
  const { refreshToken } = useAuthStore.getState();
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    useAuthStore.getState().setAccessToken(data.accessToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<T> {
  const url = `${API_BASE}/api${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options?.headers,
  };

  if (options?.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    if (res.status === 401 && options?.token) {
      if (!refreshPromise) {
        refreshPromise = tryRefreshToken();
      }
      const newToken = await refreshPromise;
      refreshPromise = null;

      if (newToken) {
        // Retry with new token
        const retryHeaders = { ...headers, Authorization: `Bearer ${newToken}` };
        const retryRes = await fetch(url, {
          method,
          headers: retryHeaders,
          body: body ? JSON.stringify(body) : undefined,
        });
        if (retryRes.ok) return retryRes.json();
      }

      // Refresh failed — force logout
      useAuthStore.getState().logout();
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }

    const error = await res.json().catch(() => ({
      statusCode: res.status,
      message: res.statusText,
    }));
    throw new ApiClientError(error);
  }

  return res.json();
}

export const apiClient = {
  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>('GET', path, undefined, options);
  },
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>('POST', path, body, options);
  },
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>('PUT', path, body, options);
  },
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>('PATCH', path, body, options);
  },
  delete<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>('DELETE', path, body, options);
  },
};
