import { z } from "zod";
import { SupportLevel, SupportLevelStatus } from "../../entities/master/SupportLevel";
import { createReferenceDataModule } from "../config/referenceData";
import { PERMISSIONS } from "../../constants/permissions";

/**
 * Phase 2 PRD — L1/L2/L3 support tiers, built on the same
 * `createReferenceDataModule` factory as Priorities/Severities/Statuses
 * (mirrors `modules/config/priorities.module.ts` almost field-for-field —
 * `SupportLevel` and `Priority` are structurally identical). Mounted at
 * top-level `/support-levels` (routes/index.ts), not under `/config`,
 * since `config.routes.ts` is specifically PRD §26.5's five ticket-taxonomy
 * tables — support levels are a Phase 2 escalation-routing concept, not a
 * ticket field.
 */
export interface SupportLevelDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  level: number;
  status: SupportLevelStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const createSupportLevelSchema = z.object({
  body: z.object({
    name: z.string().min(1),
    code: z.string().min(1),
    description: z.string().optional(),
    level: z.coerce.number().int(),
  }),
});

export const updateSupportLevelSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    code: z.string().min(1).optional(),
    description: z.string().optional(),
    level: z.coerce.number().int().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

const supportLevels = createReferenceDataModule<SupportLevel, SupportLevelDto>(
  {
    entity: SupportLevel,
    label: "Support level",
    errorPrefix: "SUPPORT_LEVEL",
    tombstoneType: "support_level",
    allowedSortColumns: ["name", "code", "level", "status", "createdAt", "updatedAt"],
    searchColumns: ["name", "code"],
    uniqueField: "code",
  },
  (s) => ({
    id: s.id,
    name: s.name,
    code: s.code,
    description: s.description ?? null,
    level: s.level,
    status: s.status,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  }),
);

export const supportLevelsService = supportLevels.service;
/** Exposed so `modules/sla`/`modules/support-groups` can validate a support-level id without going through the DTO-shaping service layer (same reason `prioritiesRepository` is exported). */
export const supportLevelsRepository = supportLevels.repository;

export const supportLevelsRoutes = supportLevels.routes({
  createSchema: createSupportLevelSchema,
  updateSchema: updateSupportLevelSchema,
  permissions: {
    view: PERMISSIONS.SUPPORT_LEVEL_VIEW,
    create: PERMISSIONS.SUPPORT_LEVEL_CREATE,
    update: PERMISSIONS.SUPPORT_LEVEL_UPDATE,
    // No role is actually granted SUPPORT_LEVEL_DELETE (see permissions.ts's
    // doc comment on that constant) — this satisfies the factory's required
    // shape without making L1/L2/L3 deletable in practice.
    remove: PERMISSIONS.SUPPORT_LEVEL_DELETE,
  },
});
