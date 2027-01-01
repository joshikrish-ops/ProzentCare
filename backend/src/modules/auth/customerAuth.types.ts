export interface CustomerLoginInput {
  customerCode: string;
  email: string;
  password: string;
}

export interface TenantAuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthenticatedTenantUserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** PRD gap-fix (§25/§26 "Profile" screen). */
  phone: string | null;
  role: string;
  customerId: string;
  customerName: string;
}

/** PRD gap-fix (§25/§26 "Profile" screen) — the tenant-side counterpart to auth.types.ts's `UpdateProfileInput`. */
export interface UpdateTenantProfileInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
}
