/** Mirrors backend/src/modules/applications/applications.types.ts's ApplicationDto. */
export interface ApplicationDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  version: string | null;
  logo: string | null;
  /** PRD gap-fix (§10). */
  owner: string | null;
  status: "active" | "inactive";
  /** Round-2 gap-fix (Tier 3 #6) — null for applications created before this field existed, or if the creating user has since been deleted. */
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}
