import axios, { AxiosError } from "axios";
import { usePortalAuthStore } from "../store/portalAuth.store";
import type { ApiError, ApiSuccess } from "./api";

/**
 * The customer-portal counterpart to services/api.ts's `api` instance —
 * same base URL (one backend serves both vendor and portal traffic, see
 * backend/src/modules/auth/auth.routes.ts's customer-* routes), same
 * 401 -> refresh -> retry mechanics, but reading/writing
 * store/portalAuth.store.ts instead of store/auth.store.ts, and refreshing
 * via POST /auth/customer-refresh instead of /auth/refresh.
 *
 * `refreshPromise` is a SEPARATE module-level variable from api.ts's own —
 * intentionally not shared — so a vendor session and a portal session open
 * in the same browser never dedupe each other's refresh calls.
 */
export const portalApi = axios.create({
  baseURL: "/api/v1",
});

portalApi.interceptors.request.use((config) => {
  const token = usePortalAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string> | null = null;

portalApi.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiError>) => {
    const original = error.config;
    const code = error.response?.data?.error?.code;
    const isAuthEndpoint = original?.url?.includes("/auth/");

    if (error.response?.status === 401 && !isAuthEndpoint && original && !(original as { _retried?: boolean })._retried) {
      (original as { _retried?: boolean })._retried = true;
      const refreshToken = usePortalAuthStore.getState().refreshToken;

      if (!refreshToken) {
        usePortalAuthStore.getState().clear();
        return Promise.reject(error);
      }

      try {
        refreshPromise ??= portalApi
          .post<ApiSuccess<{ accessToken: string; refreshToken: string }>>("/auth/customer-refresh", { refreshToken })
          .then((res) => {
            usePortalAuthStore.getState().setTokens(res.data.data.accessToken, res.data.data.refreshToken);
            return res.data.data.accessToken;
          })
          .finally(() => {
            refreshPromise = null;
          });

        const newAccessToken = await refreshPromise;
        original.headers = original.headers ?? {};
        original.headers.Authorization = `Bearer ${newAccessToken}`;
        return portalApi.request(original);
      } catch {
        usePortalAuthStore.getState().clear();
        return Promise.reject(error);
      }
    }

    if (code === "TOKEN_REVOKED" || code === "INVALID_TOKEN") {
      usePortalAuthStore.getState().clear();
    }

    return Promise.reject(error);
  },
);
