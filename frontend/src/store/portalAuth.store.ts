import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuthenticatedTenantUser } from "../types/portalAuth";

interface PortalAuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthenticatedTenantUser | null;
  setSession: (tokens: { accessToken: string; refreshToken: string }, user: AuthenticatedTenantUser) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: AuthenticatedTenantUser) => void;
  clear: () => void;
}

/**
 * The customer-portal counterpart to store/auth.store.ts — same
 * persist-to-localStorage-for-refresh-survival reasoning, but a distinct
 * key so a vendor session and a portal session can coexist in the same
 * browser without clobbering each other (e.g. a support engineer testing
 * the portal in one tab while managing tickets as themselves in another).
 */
export const usePortalAuthStore = create<PortalAuthState>()(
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
    { name: "prozentcare-portal-auth" },
  ),
);
