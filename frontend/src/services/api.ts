import axios, { AxiosError } from "axios";
import { useAuthStore } from "../store/auth.store";

/** PRD §45 standard envelope, mirrored from the backend (backend/src/utils/apiResponse.ts). */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}
export interface ApiError {
  success: false;
  error: { code: string; message: string; details?: unknown };
}

export const api = axios.create({
  baseURL: "/api/v1",
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string> | null = null;

/**
 * One shared 401 -> refresh -> retry flow, so every service call gets it
 * for free instead of each page handling expiry itself. A concurrent burst
 * of 401s (e.g. several widgets fetching at once) shares one in-flight
 * refresh request rather than firing it once per failed call.
 */
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiError>) => {
    const original = error.config;
    const code = error.response?.data?.error?.code;
    const isAuthEndpoint = original?.url?.includes("/auth/");

    if (error.response?.status === 401 && !isAuthEndpoint && original && !(original as { _retried?: boolean })._retried) {
      (original as { _retried?: boolean })._retried = true;
      const refreshToken = useAuthStore.getState().refreshToken;

      if (!refreshToken) {
        useAuthStore.getState().clear();
        return Promise.reject(error);
      }

      try {
        refreshPromise ??= api
          .post<ApiSuccess<{ accessToken: string; refreshToken: string }>>("/auth/refresh", { refreshToken })
          .then((res) => {
            useAuthStore.getState().setTokens(res.data.data.accessToken, res.data.data.refreshToken);
            return res.data.data.accessToken;
          })
          .finally(() => {
            refreshPromise = null;
          });

        const newAccessToken = await refreshPromise;
        original.headers = original.headers ?? {};
        original.headers.Authorization = `Bearer ${newAccessToken}`;
        return api.request(original);
      } catch {
        useAuthStore.getState().clear();
        return Promise.reject(error);
      }
    }

    if (code === "TOKEN_REVOKED" || code === "INVALID_TOKEN") {
      useAuthStore.getState().clear();
    }

    return Promise.reject(error);
  },
);

/** Every catch block's one-liner for a friendly message, whatever the backend sent. */
export function getApiErrorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (axios.isAxiosError(err)) {
    const apiErr = err.response?.data as ApiError | undefined;
    if (apiErr?.error?.message) return apiErr.error.message;
  }
  return fallback;
}
