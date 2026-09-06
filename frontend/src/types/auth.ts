/** Mirrors backend/src/modules/auth/auth.types.ts's AuthenticatedUserDto. */
export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: { id: string; name: string };
  permissions: string[];
}
