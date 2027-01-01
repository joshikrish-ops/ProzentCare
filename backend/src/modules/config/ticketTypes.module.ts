import { z } from "zod";
import { TicketType, TicketTypeStatus } from "../../entities/master/TicketType";
import { createReferenceDataModule } from "./referenceData";
import { PERMISSIONS } from "../../constants/permissions";

export interface TicketTypeDto {
  id: string;
  name: string;
  description: string | null;
  status: TicketTypeStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const createTicketTypeSchema = z.object({
  body: z.object({
    name: z.string().min(1),
    description: z.string().optional(),
  }),
});

export const updateTicketTypeSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    description: z.string().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

const ticketTypes = createReferenceDataModule<TicketType, TicketTypeDto>(
  {
    entity: TicketType,
    label: "Ticket type",
    errorPrefix: "TICKET_TYPE",
    tombstoneType: "ticket_type",
    allowedSortColumns: ["name", "status", "createdAt", "updatedAt"],
    searchColumns: ["name"],
    uniqueField: "name",
  },
  (t) => ({
    id: t.id,
    name: t.name,
    description: t.description ?? null,
    status: t.status,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }),
);

export const ticketTypesService = ticketTypes.service;
/** Exposed so modules/tickets/referenceLookup.ts can validate a ticket's ticketTypeId without going through the DTO-shaping service layer. */
export const ticketTypesRepository = ticketTypes.repository;

export const ticketTypesRoutes = ticketTypes.routes({
  createSchema: createTicketTypeSchema,
  updateSchema: updateTicketTypeSchema,
  permissions: {
    view: PERMISSIONS.CONFIG_VIEW,
    create: PERMISSIONS.CONFIG_CREATE,
    update: PERMISSIONS.CONFIG_UPDATE,
    remove: PERMISSIONS.CONFIG_DELETE,
  },
});
