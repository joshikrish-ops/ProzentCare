import { z } from "zod";
import { Status, StatusEnabledState } from "../../entities/master/Status";
import { createReferenceDataModule } from "./referenceData";
import { PERMISSIONS } from "../../constants/permissions";

export interface StatusDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isInitial: boolean;
  isResolved: boolean;
  isClosed: boolean;
  /** Sprint 22 — see `entities/master/Status.ts`'s doc comment on `pausesSla`. */
  pausesSla: boolean;
  /** Response and resolution clocks pause independently; `pausesSla` governs resolution. */
  pausesResponseSla: boolean;
  status: StatusEnabledState;
  createdAt: Date;
  updatedAt: Date;
}

export const createStatusSchema = z.object({
  body: z.object({
    name: z.string().min(1),
    code: z.string().min(1),
    description: z.string().optional(),
    isInitial: z.boolean().optional(),
    isResolved: z.boolean().optional(),
    isClosed: z.boolean().optional(),
    pausesSla: z.boolean().optional(),
    pausesResponseSla: z.boolean().optional(),
  }),
});

export const updateStatusSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    code: z.string().min(1).optional(),
    description: z.string().optional(),
    isInitial: z.boolean().optional(),
    isResolved: z.boolean().optional(),
    isClosed: z.boolean().optional(),
    pausesSla: z.boolean().optional(),
    pausesResponseSla: z.boolean().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

const statuses = createReferenceDataModule<Status, StatusDto>(
  {
    entity: Status,
    label: "Status",
    errorPrefix: "STATUS",
    tombstoneType: "status",
    allowedSortColumns: ["name", "code", "status", "createdAt", "updatedAt"],
    searchColumns: ["name", "code"],
    uniqueField: "code",
  },
  (s) => ({
    id: s.id,
    name: s.name,
    code: s.code,
    description: s.description ?? null,
    isInitial: s.isInitial,
    isResolved: s.isResolved,
    isClosed: s.isClosed,
    pausesSla: s.pausesSla,
    pausesResponseSla: s.pausesResponseSla,
    status: s.status,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  }),
);

export const statusesService = statuses.service;
/** Exposed so modules/tickets/referenceLookup.ts can validate a ticket's statusId / look up the initial status without going through the DTO-shaping service layer. */
export const statusesRepository = statuses.repository;

export const statusesRoutes = statuses.routes({
  createSchema: createStatusSchema,
  updateSchema: updateStatusSchema,
  permissions: {
    view: PERMISSIONS.CONFIG_VIEW,
    create: PERMISSIONS.CONFIG_CREATE,
    update: PERMISSIONS.CONFIG_UPDATE,
    remove: PERMISSIONS.CONFIG_DELETE,
  },
});
