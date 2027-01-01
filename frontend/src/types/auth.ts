/** Mirrors backend/src/modules/auth/auth.types.ts's AuthenticatedUserDto. */
export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** PRD gap-fix (§25/§26 "Profile" screen). */
  phone: string | null;
  role: { id: string; name: string };
  permissions: string[];
}

/** PRD gap-fix (§25/§26 "Profile" screen) — mirrors backend UpdateProfileInput. */
export interface UpdateProfileInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
}
