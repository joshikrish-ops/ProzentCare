export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** PRD gap-fix (§25/§26 "Profile" screen) — a user editing their own record; deliberately narrower than the admin-facing `UpdateUserInput` (no `roleId`), and email/password change through their own dedicated flows, not this one. */
export interface UpdateProfileInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export interface AuthenticatedUserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** PRD gap-fix (§25/§26 "Profile" screen) — added so a user's own profile page has something beyond name/email/role to show and edit. */
  phone: string | null;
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
