import { z } from "zod";
import { dateRangeGuard } from "../../utils/dateRangeValidation";

/**
 * The request is `multipart/form-data` (attachments ride alongside these
 * fields — see upload.middleware.ts, which runs before this), so every
 * field arrives as a string; `z.coerce`/optional-empty-string handling
 * below is doing the same job JSON.parse would do for free on a plain
 * `application/json` body. PRD §17's mandatory list: Application, Ticket
 * Type, Summary, Description, Priority, Severity — everything else here is
 * optional, validated on both frontend (CreateTicketPage.tsx) and backend
 * per that same section.
 */
const optionalUuid = z
  .string()
  .uuid()
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v : undefined));

const desiredDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
  .refine((v) => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v), "Not a valid date");

/** Optional free text where a blank value means "not provided". */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

/** Reason captured when reopening (PRD §68). */
export const reopenTicketSchema = z.object({
  body: z.object({
    reason: z.string().trim().min(1, "A reason is required to reopen a ticket").max(255),
  }),
});

/**
 * Round-3 gap-fix — PRD §24.4's "Filter" function on the customer's own
 * "My Tickets" list was missing Ticket Type and a Created/Updated date
 * range, unlike the vendor Queue's equivalent (`support-tickets.validation.ts`'s
 * `supportQueueFilterSchema`, Round 2/Sprint 13) — same shape, minus the
 * cross-customer-only fields (customerId, assigneeId, moduleId) that don't
 * apply to a customer filtering their own single-tenant list. Parsed
 * straight from `req.query` by the controller, same as
 * `supportQueueFilterSchema` (see that schema's own doc comment for why).
 */
export const ticketListFilterSchema = z
  .object({
    applicationId: z.string().uuid().optional(),
    statusId: z.string().uuid().optional(),
    priorityId: z.string().uuid().optional(),
    severityId: z.string().uuid().optional(),
    ticketTypeId: z.string().uuid().optional(),
    createdFrom: z.coerce.date().optional(),
    createdTo: z.coerce.date().optional(),
    updatedFrom: z.coerce.date().optional(),
    updatedTo: z.coerce.date().optional(),
  })
  .superRefine(dateRangeGuard("createdFrom", "createdTo"))
  .superRefine(dateRangeGuard("updatedFrom", "updatedTo"));

const customFieldValues = z
  .preprocess((value) => {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }, z.record(z.unknown()))
  .optional();

export const createTicketSchema = z.object({
  body: z.object({
    applicationId: z.string().uuid("Application is required"),
    moduleId: optionalUuid,
    ticketTypeId: z.string().uuid("Ticket type is required"),
    categoryId: optionalUuid,
    // Optional only because the priority matrix can decide it; the service still requires one of the two.
    priorityId: optionalUuid,
    impact: z.enum(["HIGH", "MEDIUM", "LOW"]).optional(),
    urgency: z.enum(["HIGH", "MEDIUM", "LOW"]).optional(),
    priorityOverrideReason: z.string().max(500).optional(),
    // Multipart requests carry custom field values as one JSON string.
    customFields: customFieldValues,
    severityId: z.string().uuid("Severity is required"),
    summary: z.string().min(1, "Summary is required").max(255),
    description: z.string().min(1, "Description is required"),
    expectedResult: z.string().optional(),
    actualResult: z.string().optional(),
    stepsToReproduce: z.string().optional(),
    applicationVersion: z.string().optional(),
    environment: z.string().optional(),
    browser: z.string().optional(),
    operatingSystem: z.string().optional(),
    device: z.string().optional(),
    businessImpact: z.string().optional(),
    usersAffected: z.coerce.number().int().min(0).optional().or(z.literal("").transform(() => undefined)),
    customerReference: z.string().optional(),
    tags: z.string().optional(),
    apiReference: z.string().max(255).optional(),
    databaseReference: z.string().max(255).optional(),
    errorMessage: z.string().optional(),
    logReference: z.string().optional(),
    businessProcess: z.string().max(255).optional(),
    desiredResolutionDate: desiredDate.optional().or(z.literal("").transform(() => undefined)),
  }),
});

// --- Sprint 6 (PRD §18-§22) — plain JSON bodies, no file upload involved. ---

/** Shared by the customer-portal's own `POST /tickets/:id/comments` (always public — see tickets.routes.ts) and the support-side public-comment endpoint. */
export const addCommentSchema = z.object({
  body: z.object({
    comment: z.string().min(1, "Comment is required"),
  }),
});

/** Round-2 gap-fix (Tier 1 #2 "Comment edit") — shared by the customer-portal and vendor-side edit endpoints, same as `addCommentSchema` above. */
export const updateCommentSchema = z.object({
  body: z.object({
    comment: z.string().min(1, "Comment is required"),
  }),
});

export const assignTicketSchema = z.object({
  body: z.object({
    // `null` unassigns; omitting the field entirely is treated as "no
    // change requested" by Zod's `.optional()`, which is not what an
    // unassign action means — an explicit `assigneeId: null` is required.
    assigneeId: z.string().uuid().nullable(),
  }),
});

export const changeStatusSchema = z.object({
  body: z.object({
    statusId: z.string().uuid("Status is required"),
    // PRD §64.4/§67/§68 — which of these is mandatory depends on the target
    // status, so the service enforces it (see ticketsService.changeStatus).
    resolutionSummary: optionalText(10000),
    rootCause: optionalText(10000),
    correctiveAction: optionalText(10000),
    workaround: optionalText(10000),
    resolutionVersion: optionalText(100),
    closureReason: optionalText(255),
    customFields: customFieldValues,
    reopenReason: optionalText(255),
    comment: optionalText(500),
    /** The ticket version the screen was showing; a stale change is refused. */
    version: z.number().int().positive().optional(),
  }),
});

export const changePrioritySchema = z.object({
  body: z.object({
    priorityId: z.string().uuid("Priority is required"),
    reason: z.string().max(500).optional(),
  }),
});

export const changeSeveritySchema = z.object({
  body: z.object({
    severityId: z.string().uuid("Severity is required"),
  }),
});

/** Sprint 24 (L1/L2/L3) — the manual-escalation dialog's submit payload; mirrors `changePrioritySchema`/`changeSeveritySchema`'s shape. `notes` is optional free text, same as `TicketEscalation.notes`. */
export const escalateTicketSchema = z.object({
  body: z.object({
    targetSupportGroupId: z.string().uuid("Support group is required"),
    notes: z.string({ required_error: "A reason is required to escalate" }).trim().min(1, "A reason is required to escalate").max(2000),
  }),
});

const optionalNullableUuid = z.string().uuid().nullable().optional();

/** PRD §25.3 "Edit" — every field optional (a `PATCH`-style partial update), mirroring the per-page Edit modal pattern (dev-standards) of only sending what the form actually changed. */
export const updateTicketFieldsSchema = z.object({
  body: z.object({
    ticketTypeId: z.string().uuid().optional(),
    impact: z.enum(["HIGH", "MEDIUM", "LOW"]).nullable().optional(),
    urgency: z.enum(["HIGH", "MEDIUM", "LOW"]).nullable().optional(),
    customFields: customFieldValues,
    categoryId: optionalNullableUuid,
    moduleId: optionalNullableUuid,
    summary: z.string().min(1).max(255).optional(),
    description: z.string().min(1).optional(),
    expectedResult: z.string().nullable().optional(),
    actualResult: z.string().nullable().optional(),
    stepsToReproduce: z.string().nullable().optional(),
    applicationVersion: z.string().nullable().optional(),
    environment: z.string().nullable().optional(),
    browser: z.string().nullable().optional(),
    operatingSystem: z.string().nullable().optional(),
    device: z.string().nullable().optional(),
    businessImpact: z.string().nullable().optional(),
    usersAffected: z.coerce.number().int().min(0).nullable().optional(),
    customerReference: z.string().nullable().optional(),
    tags: z.string().nullable().optional(),
    apiReference: z.string().max(255).nullable().optional(),
    databaseReference: z.string().max(255).nullable().optional(),
    errorMessage: z.string().nullable().optional(),
    logReference: z.string().nullable().optional(),
    businessProcess: z.string().max(255).nullable().optional(),
    desiredResolutionDate: desiredDate.nullable().optional().or(z.literal("").transform(() => null)),
  }),
});
