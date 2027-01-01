import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { AuthenticatedUser, UpdateProfileInput } from "../types/auth";

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthenticatedUser;
}

interface ChangePasswordResponse {
  message: string;
  accessToken: string;
  refreshToken: string;
}

export const authService = {
  async login(email: string, password: string) {
    const res = await api.post<ApiSuccess<LoginResponse>>("/auth/login", { email, password });
    return res.data.data;
  },
  async me() {
    const res = await api.get<ApiSuccess<AuthenticatedUser>>("/auth/me");
    return res.data.data;
  },
  async logout() {
    await api.post("/auth/logout");
  },
  async forgotPassword(email: string) {
    const res = await api.post<ApiSuccess<{ message: string }>>("/auth/forgot-password", { email });
    return res.data.data;
  },
  async resetPassword(token: string, newPassword: string) {
    const res = await api.post<ApiSuccess<{ message: string }>>("/auth/reset-password", { token, newPassword });
    return res.data.data;
  },
  /** PRD gap-fix (§25/§26 "Profile" screen). */
  async updateProfile(input: UpdateProfileInput) {
    const res = await api.put<ApiSuccess<AuthenticatedUser>>("/auth/profile", input);
    return res.data.data;
  },
  /** PRD gap-fix (§25/§26 "Profile" screen) — returns a fresh token pair so the caller's own session survives the change. */
  async changePassword(currentPassword: string, newPassword: string) {
    const res = await api.post<ApiSuccess<ChangePasswordResponse>>("/auth/change-password", { currentPassword, newPassword });
    return res.data.data;
  },
};
