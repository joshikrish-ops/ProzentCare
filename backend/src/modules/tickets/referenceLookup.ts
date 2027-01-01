import { AppDataSource } from "../../database/data-source";
import { AppError } from "../../utils/AppError";
import { Application } from "../../entities/master/Application";
import { ApplicationModule } from "../../entities/master/ApplicationModule";
import { TicketType } from "../../entities/master/TicketType";
import { Category } from "../../entities/master/Category";
import { Priority } from "../../entities/master/Priority";
import { Severity } from "../../entities/master/Severity";
import { Status } from "../../entities/master/Status";
import { User } from "../../entities/master/User";
import { SupportGroup } from "../../entities/master/SupportGroup";
import { applicationsRepository } from "../applications/applications.repository";
import { applicationModulesRepository } from "../application-modules/application-modules.repository";
import { categoriesRepository } from "../config/categories.repository";
import { ticketTypesRepository } from "../config/ticketTypes.module";
import { prioritiesRepository } from "../config/priorities.module";
import { severitiesRepository } from "../config/severities.module";
import { statusesRepository } from "../config/statuses.module";

/**
 * Sprint 6 (PRD §19): only these vendor-side roles may be the target of a
 * ticket assignment — a Customer Administrator/User or a Read-Only User
 * being handed a ticket to *work* would be a data-entry mistake, not a
 * valid support workflow, so `resolveAssignableUser` below rejects it
 * up front rather than letting it through and surfacing oddly on the
 * queue/dashboard later.
 */
export const ASSIGNABLE_ROLE_NAMES = new Set(["Super Administrator", "Support Manager", "Support Engineer"]);

export interface ResolvedTicketReferences {
  application: Application;
  module: ApplicationModule | null;
  ticketType: TicketType;
  category: Category | null;
  priority: Priority;
  severity: Severity;
  initialStatus: Status;
}

/**
 * Validates every master-store reference a new ticket names, and resolves
 * the names/codes tickets.service.ts needs to compose a DTO and populate
 * the support ticket index — all in one place, since Ticket.ts stores none
 * of these as a real foreign key (they live in a different database
 * connection entirely — see that entity's doc comment) and so gets none of
 * the validation a DB FK would normally provide for free.
 *
 * Every failure is a 400 (`AppError.badRequest`), not a 404: from the
 * caller's point of view these are field validation problems on the
 * ticket-creation request (PRD §17: "the system should validate mandatory
 * fields on both frontend and backend"), not "this generic resource wasn't
 * found."
 */
export async function resolveTicketReferences(input: {
  applicationId: string;
  moduleId?: string;
  ticketTypeId: string;
  categoryId?: string;
  priorityId: string;
  severityId: string;
}): Promise<ResolvedTicketReferences> {
  const application = await applicationsRepository.findById(input.applicationId);
  if (!application || application.status !== "active") {
    throw AppError.badRequest("INVALID_APPLICATION", "Selected application is not valid");
  }

  let module: ApplicationModule | null = null;
  if (input.moduleId) {
    module = await applicationModulesRepository.findById(input.applicationId, input.moduleId);
    if (!module || module.status !== "active") {
      throw AppError.badRequest("INVALID_MODULE", "Selected module does not belong to the selected application");
    }
  }

  const ticketType = await ticketTypesRepository.findById(input.ticketTypeId);
  if (!ticketType || ticketType.status !== "active") {
    throw AppError.badRequest("INVALID_TICKET_TYPE", "Selected ticket type is not valid");
  }

  let category: Category | null = null;
  if (input.categoryId) {
    category = await categoriesRepository.findById(input.categoryId);
    if (!category || category.status !== "active") {
      throw AppError.badRequest("INVALID_CATEGORY", "Selected category is not valid");
    }
    if (category.application && category.application.id !== input.applicationId) {
      throw AppError.badRequest("INVALID_CATEGORY", "Selected category does not apply to the selected application");
    }
  }

  const priority = await prioritiesRepository.findById(input.priorityId!);
  if (!priority || priority.status !== "active") {
    throw AppError.badRequest("INVALID_PRIORITY", "Selected priority is not valid");
  }

  const severity = await severitiesRepository.findById(input.severityId);
  if (!severity || severity.status !== "active") {
    throw AppError.badRequest("INVALID_SEVERITY", "Selected severity is not valid");
  }

  // Not customer-selectable (PRD §17's field list has no "status") — every
  // new ticket starts at whichever seeded/configured status carries
  // `isInitial: true` (PRD §14, development plan §4's future-proofing
  // table: workflow logic keys off this flag, never a hardcoded name).
  const initialStatus = await AppDataSource.getRepository(Status).findOne({
    where: { isInitial: true, status: "active" },
    order: { createdAt: "ASC" },
  });
  if (!initialStatus) {
    throw AppError.internal("No active initial status is configured — an administrator must mark one status as Initial");
  }

  return { application, module, ticketType, category, priority, severity, initialStatus };
}

/**
 * Batched id -> entity lookups for composing DTOs for a *page* of existing
 * tickets (tickets.service.ts) without one query per ticket per reference
 * type. `assigneeIds` is optional and additive (Sprint 6) — the customer
 * portal's own list/detail composition never needs a name resolved for a
 * vendor user it has no other reason to look up, so callers that don't pass
 * it get an empty `userMap` at no extra query cost.
 */
export async function batchResolveReferences(
  ids: {
    applicationIds: string[];
    moduleIds: string[];
    ticketTypeIds: string[];
    categoryIds: string[];
    priorityIds: string[];
    severityIds: string[];
    statusIds: string[];
  },
  assigneeIds: string[] = [],
) {
  const { In } = await import("typeorm");
  const uniq = (arr: string[]) => [...new Set(arr.filter((v): v is string => Boolean(v)))];

  const [applications, modules, ticketTypes, categories, priorities, severities, statuses, users] = await Promise.all([
    withIds(uniq(ids.applicationIds), () => AppDataSource.getRepository(Application).findBy({ id: In(uniq(ids.applicationIds)) })),
    withIds(uniq(ids.moduleIds), () => AppDataSource.getRepository(ApplicationModule).findBy({ id: In(uniq(ids.moduleIds)) })),
    withIds(uniq(ids.ticketTypeIds), () => AppDataSource.getRepository(TicketType).findBy({ id: In(uniq(ids.ticketTypeIds)) })),
    withIds(uniq(ids.categoryIds), () => AppDataSource.getRepository(Category).findBy({ id: In(uniq(ids.categoryIds)) })),
    withIds(uniq(ids.priorityIds), () => AppDataSource.getRepository(Priority).findBy({ id: In(uniq(ids.priorityIds)) })),
    withIds(uniq(ids.severityIds), () => AppDataSource.getRepository(Severity).findBy({ id: In(uniq(ids.severityIds)) })),
    withIds(uniq(ids.statusIds), () => AppDataSource.getRepository(Status).findBy({ id: In(uniq(ids.statusIds)) })),
    withIds(uniq(assigneeIds), () => AppDataSource.getRepository(User).findBy({ id: In(uniq(assigneeIds)) })),
  ]);

  return {
    applicationMap: new Map(applications.map((a) => [a.id, a])),
    moduleMap: new Map(modules.map((m) => [m.id, m])),
    ticketTypeMap: new Map(ticketTypes.map((t) => [t.id, t])),
    categoryMap: new Map(categories.map((c) => [c.id, c])),
    priorityMap: new Map(priorities.map((p) => [p.id, p])),
    severityMap: new Map(severities.map((s) => [s.id, s])),
    statusMap: new Map(statuses.map((s) => [s.id, s])),
    userMap: new Map(users.map((u) => [u.id, u])),
  };
}

/** Single-id resolvers for Sprint 6's per-field change endpoints (assign/status/priority/severity) — `resolveTicketReferences` above validates a whole ticket-creation payload at once, these validate one field at a time against the same master-store tables. Every failure is a 400, same reasoning as `resolveTicketReferences`'s doc comment. */
export async function resolveStatusById(id: string): Promise<Status> {
  const status = await AppDataSource.getRepository(Status).findOne({ where: { id } });
  if (!status || status.status !== "active") {
    throw AppError.badRequest("INVALID_STATUS", "Selected status is not valid");
  }
  return status;
}

/**
 * PRD gap-fix: the customer-portal Reopen action (§5/§6 "Reopen eligible
 * tickets" for Customer Admin/User — see tickets.service.ts's
 * `reopenAsCustomer`) always targets the one fixed "Reopened" status by
 * `code`, never a status a customer picks from a list, so this looks it up
 * by the stable machine identifier the same way `changeStatus`'s own
 * flag-based branching does — never a hardcoded id.
 */
export async function resolveStatusByCode(code: string): Promise<Status> {
  const status = await AppDataSource.getRepository(Status).findOne({ where: { code } });
  if (!status || status.status !== "active") {
    throw AppError.badRequest("INVALID_STATUS", `The "${code}" status is not configured or has been deactivated`);
  }
  return status;
}

export async function resolvePriorityById(id: string): Promise<Priority> {
  const priority = await AppDataSource.getRepository(Priority).findOne({ where: { id } });
  if (!priority || priority.status !== "active") {
    throw AppError.badRequest("INVALID_PRIORITY", "Selected priority is not valid");
  }
  return priority;
}

export async function resolveSeverityById(id: string): Promise<Severity> {
  const severity = await AppDataSource.getRepository(Severity).findOne({ where: { id } });
  if (!severity || severity.status !== "active") {
    throw AppError.badRequest("INVALID_SEVERITY", "Selected severity is not valid");
  }
  return severity;
}

/**
 * Sprint 24 (L1/L2/L3) — validates a manual-escalation target. `relations:
 * ["supportLevel"]` is loaded eagerly because escalating a ticket updates
 * both `Ticket.supportGroupId` AND `Ticket.supportLevelId` in the same
 * step (a group belongs to exactly one tier — see `SupportGroup.ts`'s own
 * doc comment), so the caller needs the group's level right away rather
 * than a second lookup.
 */
export async function resolveSupportGroupById(id: string): Promise<SupportGroup> {
  const group = await AppDataSource.getRepository(SupportGroup).findOne({ where: { id }, relations: ["supportLevel"] });
  if (!group || group.status !== "active") {
    throw AppError.badRequest("INVALID_SUPPORT_GROUP", "Selected support group is not valid");
  }
  return group;
}

/** Validates a Sprint 6 assignment target — see `ASSIGNABLE_ROLE_NAMES` above for why role matters here and not just "any active vendor user." */
export async function resolveAssignableUser(id: string): Promise<User> {
  const user = await AppDataSource.getRepository(User).findOne({ where: { id } });
  if (!user || user.status !== "active" || !ASSIGNABLE_ROLE_NAMES.has(user.role.name)) {
    throw AppError.badRequest("INVALID_ASSIGNEE", "Selected user is not an active support user");
  }
  return user;
}

/** `In([])` still round-trips to the database on some drivers and always returns nothing — skip the query entirely when there's nothing to look up. */
async function withIds<T>(ids: string[], query: () => Promise<T[]>): Promise<T[]> {
  if (ids.length === 0) return [];
  return query();
}
