import { portalApi } from "./portalApi";
import type { ApiSuccess } from "./api";
import type { AuthenticatedTenantUser, UpdateTenantProfileInput } from "../types/portalAuth";

interface CustomerLoginResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthenticatedTenantUser;
}

interface ChangePasswordResponse {
  message: string;
  accessToken: string;
  refreshToken: string;
}

export const portalAuthService = {
  /** customerCode is Customer.code (e.g. "ACME") — see backend customerAuth.service.ts for why a tenant user needs it alongside email/password. */
  async login(customerCode: string, email: string, password: string) {
    const res = await portalApi.post<ApiSuccess<CustomerLoginResponse>>("/auth/customer-login", { customerCode, email, password });
    return res.data.data;
  },
  async me() {
    const res = await portalApi.get<ApiSuccess<AuthenticatedTenantUser>>("/auth/customer-me");
    return res.data.data;
  },
  async logout() {
    await portalApi.post("/auth/customer-logout");
  },
  /** Round-2 gap-fix (New Gap 12) — needs `customerCode` alongside email, same reasoning as `login`. */
  async forgotPassword(customerCode: string, email: string) {
    const res = await portalApi.post<ApiSuccess<{ message: string }>>("/auth/customer-forgot-password", { customerCode, email });
    return res.data.data;
  },
  /** Round-2 gap-fix (New Gap 12) — `customerCode` comes from the reset link's own query string (see the emailed URL in backend customerAuth.service.ts). */
  async resetPassword(customerCode: string, token: string, newPassword: string) {
    const res = await portalApi.post<ApiSuccess<{ message: string }>>("/auth/customer-reset-password", { customerCode, token, newPassword });
    return res.data.data;
  },
  /** PRD gap-fix (§25/§26 "Profile" screen). */
  async updateProfile(input: UpdateTenantProfileInput) {
    const res = await portalApi.put<ApiSuccess<AuthenticatedTenantUser>>("/auth/customer-profile", input);
    return res.data.data;
  },
  /** PRD gap-fix (§25/§26 "Profile" screen) — returns a fresh token pair so the caller's own session survives the change. */
  async changePassword(currentPassword: string, newPassword: string) {
    const res = await portalApi.post<ApiSuccess<ChangePasswordResponse>>("/auth/customer-change-password", {
      currentPassword,
      newPassword,
    });
    return res.data.data;
  },
};
