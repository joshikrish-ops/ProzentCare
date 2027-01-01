import { z } from "zod";
import { Priority, PriorityStatus } from "../../entities/master/Priority";
import { createReferenceDataModule } from "./referenceData";
import { PERMISSIONS } from "../../constants/permissions";

export interface PriorityDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  level: number;
  status: PriorityStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const createPrioritySchema = z.object({
  body: z.object({
    name: z.string().min(1),
    code: z.string().min(1),
    description: z.string().optional(),
    level: z.coerce.number().int(),
  }),
});

export const updatePrioritySchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    code: z.string().min(1).optional(),
    description: z.string().optional(),
    level: z.coerce.number().int().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

const priorities = createReferenceDataModule<Priority, PriorityDto>(
  {
    entity: Priority,
    label: "Priority",
    errorPrefix: "PRIORITY",
    tombstoneType: "priority",
    allowedSortColumns: ["name", "code", "level", "status", "createdAt", "updatedAt"],
    searchColumns: ["name", "code"],
    uniqueField: "code",
  },
  (p) => ({
    id: p.id,
    name: p.name,
    code: p.code,
    description: p.description ?? null,
    level: p.level,
    status: p.status,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  }),
);

export const prioritiesService = priorities.service;
/** Exposed so modules/tickets/referenceLookup.ts can validate a ticket's priorityId without going through the DTO-shaping service layer. */
export const prioritiesRepository = priorities.repository;

export const prioritiesRoutes = priorities.routes({
  createSchema: createPrioritySchema,
  updateSchema: updatePrioritySchema,
  permissions: {
    view: PERMISSIONS.CONFIG_VIEW,
    create: PERMISSIONS.CONFIG_CREATE,
    update: PERMISSIONS.CONFIG_UPDATE,
    remove: PERMISSIONS.CONFIG_DELETE,
  },
});
