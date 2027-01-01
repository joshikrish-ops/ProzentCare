import { ApplicationModuleStatus } from "../../entities/master/ApplicationModule";

export interface CreateApplicationModuleInput {
  name: string;
  code: string;
  description?: string;
}

export interface UpdateApplicationModuleInput {
  name?: string;
  code?: string;
  description?: string;
  status?: ApplicationModuleStatus;
}

export interface ApplicationModuleDto {
  id: string;
  applicationId: string;
  name: string;
  code: string;
  description: string | null;
  status: ApplicationModuleStatus;
  createdAt: Date;
  updatedAt: Date;
}
