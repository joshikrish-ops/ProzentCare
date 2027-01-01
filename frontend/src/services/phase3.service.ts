import { api } from "./api";
import type { ApiSuccess } from "./api";

const unwrap = <T>(res: { data: ApiSuccess<T> }) => res.data.data;

/** Thin calls for the Phase 3 configuration and runtime endpoints. */
export const p3 = {
  get: async <T>(url: string, params?: object) => unwrap<T>(await api.get(url, { params })),
  post: async <T>(url: string, body: object = {}) => unwrap<T>(await api.post(url, body)),
  put: async <T>(url: string, body: object) => unwrap<T>(await api.put(url, body)),
  del: async <T>(url: string) => unwrap<T>(await api.delete(url)),
};

export type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export interface Choice {
  id: string;
  name: string;
}
