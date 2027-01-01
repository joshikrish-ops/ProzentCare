import { IsNull } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Priority } from "../../entities/master/Priority";
import { PriorityMatrix } from "../../entities/master/PriorityMatrix";
import { AppError } from "../../utils/AppError";
import { parseJson } from "../workflow/conditions";

export const LEVELS = ["HIGH", "MEDIUM", "LOW"] as const;
export type Level = (typeof LEVELS)[number];
/** Priority codes by impact then urgency (§10B). */
export type Mapping = Record<Level, Record<Level, string>>;

export const DEFAULT_MAPPING: Mapping = {
  HIGH: { HIGH: "P1", MEDIUM: "P2", LOW: "P3" },
  MEDIUM: { HIGH: "P2", MEDIUM: "P3", LOW: "P4" },
  LOW: { HIGH: "P3", MEDIUM: "P4", LOW: "P4" },
};

const repo = () => AppDataSource.getRepository(PriorityMatrix);

/** A customer's own matrix if there is one, else the global one. Off unless enabled. */
async function effective(customerId: string): Promise<{ enabled: boolean; mapping: Mapping }> {
  const row = (await repo().findOneBy({ customerId })) ?? (await repo().findOneBy({ customerId: IsNull() }));
  return { enabled: Boolean(row?.enabled), mapping: parseJson<Mapping>(row?.mappingJson) ?? DEFAULT_MAPPING };
}

export const priorityMatrixService = {
  effective,

  /** The priority the matrix gives, or null when it is off or an input is missing. */
  async priorityFor(customerId: string, impact?: string | null, urgency?: string | null): Promise<Priority | null> {
    const { enabled, mapping } = await effective(customerId);
    if (!enabled || !impact || !urgency) return null;
    const code = mapping[impact as Level]?.[urgency as Level];
    return AppDataSource.getRepository(Priority).findOneBy({ code, status: "active" });
  },

  async list() {
    const rows = await repo().find();
    return { defaults: DEFAULT_MAPPING, settings: rows.map((r) => ({ customerId: r.customerId ?? null, enabled: r.enabled, mapping: parseJson<Mapping>(r.mappingJson) ?? DEFAULT_MAPPING })) };
  },

  async save(input: { customerId: string | null; enabled: boolean; mapping: Mapping }) {
    const codes = new Set((await AppDataSource.getRepository(Priority).findBy({ status: "active" })).map((p) => p.code));
    if (LEVELS.some((i) => LEVELS.some((u) => !codes.has(input.mapping[i][u])))) throw AppError.badRequest("INVALID_MATRIX", "Every cell needs an active priority");
    const row = (await repo().findOneBy({ customerId: input.customerId ?? IsNull() })) ?? repo().create({ customerId: input.customerId });
    row.enabled = input.enabled;
    row.mappingJson = JSON.stringify(input.mapping);
    await repo().save(row);
    return priorityMatrixService.list();
  },

  async removeCustomer(customerId: string): Promise<void> {
    await repo().delete({ customerId });
  },
};
