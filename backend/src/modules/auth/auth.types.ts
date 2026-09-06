export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthenticatedUserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: { id: string; name: string };
  /**
   * The full set of granted `module:action` permission strings for this
   * user's role (development plan §1.2). Deliberately a flat list, not a
   * hand-picked set of booleans — a new module's screens check membership
   * via the shared `usePermission()` frontend hook instead of the backend
   * having to anticipate every `canX` name in advance. This is still
   * "granular per-action, never a single isAdmin flag": every check the
   * frontend makes is against one specific permission string.
   */
  permissions: string[];
}
