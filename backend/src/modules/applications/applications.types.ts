import { ApplicationStatus } from "../../entities/master/Application";

export interface CreateApplicationInput {
  name: string;
  code: string;
  description?: string;
  version?: string;
  logo?: string;
  /** PRD gap-fix (§10). */
  owner?: string;
}

export interface UpdateApplicationInput {
  name?: string;
  code?: string;
  description?: string;
  version?: string;
  logo?: string;
  owner?: string;
}

export interface UpdateApplicationStatusInput {
  status: ApplicationStatus;
}

export interface ApplicationDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  version: string | null;
  logo: string | null;
  owner: string | null;
  status: ApplicationStatus;
  /** Round-2 gap-fix (Tier 3 #6) — null for applications created before this field existed, or if the creating user has since been deleted. */
  createdBy: string | null;
  createdByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}
