import { CustomerProvisioningStatus, CustomerStatus } from "../../entities/master/Customer";

export interface CreateCustomerInput {
  name: string;
  code: string;
  address?: string;
  country?: string;
  timezone?: string;
  email: string;
  phone?: string;
}

export interface UpdateCustomerInput {
  name?: string;
  address?: string;
  country?: string;
  timezone?: string;
  email?: string;
  phone?: string;
}

export interface UpdateCustomerStatusInput {
  status: CustomerStatus;
}

export interface CustomerDto {
  id: string;
  name: string;
  code: string;
  address: string | null;
  country: string | null;
  timezone: string | null;
  email: string;
  phone: string | null;
  status: CustomerStatus;
  provisioningStatus: CustomerProvisioningStatus;
  createdAt: Date;
  updatedAt: Date;
}
