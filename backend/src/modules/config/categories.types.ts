import { CategoryStatus } from "../../entities/master/Category";

export interface CreateCategoryInput {
  name: string;
  description?: string;
  applicationId?: string | null;
}

export interface UpdateCategoryInput {
  name?: string;
  description?: string;
  applicationId?: string | null;
  status?: CategoryStatus;
}

export interface CategoryDto {
  id: string;
  name: string;
  description: string | null;
  status: CategoryStatus;
  application: { id: string; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
}
