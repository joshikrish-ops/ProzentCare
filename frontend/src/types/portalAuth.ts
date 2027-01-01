/** Mirrors backend/src/types/express.d.ts's AuthenticatedTenantUser (attached by tenantAuth.middleware.ts). */
export interface AuthenticatedTenantUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** PRD gap-fix (§25/§26 "Profile" screen). */
  phone: string | null;
  role: "customer_admin" | "customer_user";
  customerId: string;
  customerName: string;
}

/** PRD gap-fix (§25/§26 "Profile" screen) — mirrors backend UpdateTenantProfileInput. */
export interface UpdateTenantProfileInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
}
