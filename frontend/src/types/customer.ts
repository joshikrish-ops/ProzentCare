/** Mirrors backend/src/modules/customers/customers.types.ts's CustomerDto. */
export interface CustomerDto {
  id: string;
  name: string;
  code: string;
  address: string | null;
  country: string | null;
  timezone: string | null;
  email: string;
  phone: string | null;
  status: "active" | "inactive";
  /**
   * "pending" only exists mid-request on the backend — a list response
   * should only ever show "provisioned" or, for a tenant store that failed
   * to provision, "failed" (see backend/src/entities/master/Customer.ts).
   */
  provisioningStatus: "pending" | "provisioned" | "failed";
  createdAt: string;
  updatedAt: string;
}
