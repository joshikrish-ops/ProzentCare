import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { CustomerDto } from "../types/customer";

export interface ListCustomersParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
}

export interface CreateCustomerInput {
  name: string;
  code: string;
  email: string;
  address?: string;
  country?: string;
  timezone?: string;
  phone?: string;
}

/** PUT /customers/:id — `code` is excluded on purpose, it "cannot be changed later" (see the create form's own hint). */
export type UpdateCustomerInput = Partial<Omit<CreateCustomerInput, "code">>;

export const customersService = {
  async list(params: ListCustomersParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<CustomerDto>>>("/customers", { params });
    return res.data.data;
  },
  async create(input: CreateCustomerInput) {
    const res = await api.post<ApiSuccess<CustomerDto>>("/customers", input);
    return res.data.data;
  },
  async update(id: string, input: UpdateCustomerInput) {
    const res = await api.put<ApiSuccess<CustomerDto>>(`/customers/${id}`, input);
    return res.data.data;
  },
  async getById(id: string) {
    const res = await api.get<ApiSuccess<CustomerDto>>(`/customers/${id}`);
    return res.data.data;
  },
  async updateStatus(id: string, status: CustomerDto["status"]) {
    const res = await api.patch<ApiSuccess<CustomerDto>>(`/customers/${id}/status`, { status });
    return res.data.data;
  },
  /** Only succeeds server-side when `provisioningStatus === "failed"` — see customers.service.ts on the backend. */
  async remove(id: string) {
    await api.delete(`/customers/${id}`);
  },
};
