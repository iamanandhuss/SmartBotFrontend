import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || '/api/v1';

const AUTH_PUBLIC_ENDPOINTS = [
  '/auth/login',
  '/auth/passkey-login',
  '/auth/register',
  '/auth/refresh',
  '/auth/setup-status',
];

function isPublicAuthRequest(url?: string): boolean {
  if (!url) return false;
  return AUTH_PUBLIC_ENDPOINTS.some((ep) => url === ep || url.endsWith(ep));
}

function redirectToLoginIfNeeded(): void {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
    window.location.href = '/login';
  }
}

function createApiClient(): AxiosInstance {
  const client = axios.create({
    baseURL: BASE_URL,
    headers: { 'Content-Type': 'application/json' },
    timeout: 45000,
  });

  // Request interceptor: attach token for authenticated routes only
  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    if (!isPublicAuthRequest(config.url)) {
      const token = localStorage.getItem('accessToken');
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  });

  // Response interceptor: handle 401 on protected routes without hijacking login/register errors
  client.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      if (error.response?.status === 401 && !isPublicAuthRequest(error.config?.url)) {
        const refreshToken = localStorage.getItem('refreshToken');
        if (refreshToken) {
          try {
            const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refreshToken });
            const { accessToken } = data.data;
            localStorage.setItem('accessToken', accessToken);
            if (error.config) {
              error.config.headers!.Authorization = `Bearer ${accessToken}`;
              return client.request(error.config);
            }
          } catch {
            redirectToLoginIfNeeded();
          }
        } else {
          redirectToLoginIfNeeded();
        }
      }
      return Promise.reject(error);
    }
  );

  return client;
}

export const apiClient = createApiClient();

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

// Helper to extract data from ApiResponse wrapper
export async function apiGet<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await apiClient.get(url, { params });
  return data.data as T;
}

export async function apiGetPaginated<T>(
  url: string,
  params?: Record<string, unknown>
): Promise<{ data: T[]; pagination: PaginationMeta }> {
  const { data } = await apiClient.get(url, { params });
  const items = (data.data ?? []) as T[];
  const pagination: PaginationMeta = data.meta?.pagination ?? {
    total: items.length,
    page: 1,
    limit: items.length || 15,
    totalPages: 1,
    hasNext: false,
    hasPrev: false,
  };
  return { data: items, pagination };
}

export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  const { data } = await apiClient.post(url, body);
  return data.data as T;
}

export async function apiPatch<T>(url: string, body?: unknown): Promise<T> {
  const { data } = await apiClient.patch(url, body);
  return data.data as T;
}

export async function apiPut<T>(url: string, body?: unknown): Promise<T> {
  const { data } = await apiClient.put(url, body);
  return data.data as T;
}

export async function apiDelete<T>(url: string): Promise<T> {
  const { data } = await apiClient.delete(url);
  return data.data as T;
}
