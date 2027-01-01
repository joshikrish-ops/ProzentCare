/** Mirrors backend/src/modules/application-modules/application-modules.types.ts's ApplicationModuleDto. */
export interface ApplicationModuleDto {
  id: string;
  applicationId: string;
  name: string;
  code: string;
  description: string | null;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
}
