import { z } from "zod";
import { Severity, SeverityStatus } from "../../entities/master/Severity";
import { createReferenceDataModule } from "./referenceData";
import { PERMISSIONS } from "../../constants/permissions";

export interface SeverityDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  level: number;
  status: SeverityStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const createSeveritySchema = z.object({
  body: z.object({
    name: z.string().min(1),
    code: z.string().min(1),
    description: z.string().optional(),
    level: z.coerce.number().int(),
  }),
});

export const updateSeveritySchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    code: z.string().min(1).optional(),
    description: z.string().optional(),
    level: z.coerce.number().int().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

const severities = createReferenceDataModule<Severity, SeverityDto>(
  {
    entity: Severity,
    label: "Severity",
    errorPrefix: "SEVERITY",
    tombstoneType: "severity",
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

export const severitiesService = severities.service;
/** Exposed so modules/tickets/referenceLookup.ts can validate a ticket's severityId without going through the DTO-shaping service layer. */
export const severitiesRepository = severities.repository;

export const severitiesRoutes = severities.routes({
  createSchema: createSeveritySchema,
  updateSchema: updateSeveritySchema,
  permissions: {
    view: PERMISSIONS.CONFIG_VIEW,
    create: PERMISSIONS.CONFIG_CREATE,
    update: PERMISSIONS.CONFIG_UPDATE,
    remove: PERMISSIONS.CONFIG_DELETE,
  },
});
