import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuthenticatedUser } from "../types/auth";

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthenticatedUser | null;
  setSession: (tokens: { accessToken: string; refreshToken: string }, user: AuthenticatedUser) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: AuthenticatedUser) => void;
  clear: () => void;
}

/**
 * Persisted to localStorage so a page refresh doesn't force a re-login.
 * This is a per-viewer convenience, not a security boundary — access
 * tokens are still short-lived (see backend JWT_ACCESS_EXPIRES_IN) and
 * every request still goes through the interceptor in services/api.ts.
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setSession: (tokens, user) => set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, user }),
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      setUser: (user) => set({ user }),
      clear: () => set({ accessToken: null, refreshToken: null, user: null }),
    }),
    { name: "prozentcare-auth" },
  ),
);

/**
 * Granular permission check — the frontend half of "canCreate/canEdit/
 * canDelete as independent booleans, never a single isAdmin flag." Every
 * gate in the UI (button, route, section) calls this with one specific
 * permission string; see backend/src/constants/permissions.ts for the
 * matching list.
 */
export function usePermission(code: string): boolean {
  return useAuthStore((s) => s.user?.permissions.includes(code) ?? false);
}
