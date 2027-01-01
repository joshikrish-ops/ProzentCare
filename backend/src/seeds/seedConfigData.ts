import { IsNull } from "typeorm";
import { AppDataSource } from "../database/data-source";
import { TicketType } from "../entities/master/TicketType";
import { Category } from "../entities/master/Category";
import { Priority } from "../entities/master/Priority";
import { Severity } from "../entities/master/Severity";
import { Status } from "../entities/master/Status";
import { SeedTombstone } from "../entities/master/SeedTombstone";
import { TicketNumberCounter } from "../entities/master/TicketNumberCounter";
import { seedIfNotTombstoned } from "../utils/seed";
import { logger } from "../config/logger";

/**
 * PRD §26.5's five configurable reference-data tables, seeded with the
 * PRD's own initial values (§10/§11/§12/§13/§14) and tombstoned exactly
 * like roles/permissions (seedRolesAndPermissions.ts, dev-standards
 * lessons-learned #7): if an admin deliberately deletes one of these
 * defaults, re-running this seed must not resurrect it. Every module
 * exposed under `/config/*` (config.routes.ts) shares this tombstoning
 * behavior via `referenceData.ts`'s generic `service.remove()`.
 */

const TICKET_TYPE_SEEDS = ["Defect", "Incident", "Service Request", "Enhancement", "Question"];

/** PRD §13's example category list — unscoped (no application) by default; an admin can edit/re-scope them or add app-specific ones later. */
const CATEGORY_SEEDS = [
  "Application",
  "Authentication",
  "UI",
  "API",
  "Database",
  "Performance",
  "Integration",
  "Report",
  "Configuration",
  "Deployment",
  "Security",
];

const PRIORITY_SEEDS = [
  { code: "P1", name: "Critical", description: "Major business/system impact", level: 1 },
  { code: "P2", name: "High", description: "Significant functionality affected", level: 2 },
  { code: "P3", name: "Medium", description: "Moderate impact", level: 3 },
  { code: "P4", name: "Low", description: "Minor impact", level: 4 },
];

const SEVERITY_SEEDS = [
  { code: "S1", name: "Critical", description: "System/application unusable", level: 1 },
  { code: "S2", name: "High", description: "Major functionality affected", level: 2 },
  { code: "S3", name: "Medium", description: "Partial functionality affected", level: 3 },
  { code: "S4", name: "Low", description: "Minor issue", level: 4 },
  { code: "S5", name: "Cosmetic", description: "UI/text/cosmetic issue", level: 5 },
];

/**
 * PRD §14's default workflow (New -> Open -> Assigned -> In Progress ->
 * Resolved -> Closed) plus its named extra statuses. `isInitial` /
 * `isResolved` / `isClosed` are set only where the PRD's own wording makes
 * the classification unambiguous: "New" is the one entry point, "Resolved"
 * is the one resolved-but-not-yet-closed state, and "Closed"/"Rejected"/
 * "Duplicate"/"Cancelled" are the terminal ("closed-for-good") states — an
 * admin can adjust any of these flags later since the whole point of
 * having them (development plan §4) is that they're data, not hardcoded
 * status names.
 */
const STATUS_SEEDS = [
  { code: "NEW", name: "New", isInitial: true, isResolved: false, isClosed: false },
  { code: "OPEN", name: "Open", isInitial: false, isResolved: false, isClosed: false },
  { code: "ASSIGNED", name: "Assigned", isInitial: false, isResolved: false, isClosed: false },
  { code: "IN_PROGRESS", name: "In Progress", isInitial: false, isResolved: false, isClosed: false },
  { code: "RESOLVED", name: "Resolved", isInitial: false, isResolved: true, isClosed: false },
  { code: "CLOSED", name: "Closed", isInitial: false, isResolved: true, isClosed: true },
  { code: "PENDING_CUSTOMER", name: "Pending Customer", isInitial: false, isResolved: false, isClosed: false },
  { code: "PENDING_VENDOR", name: "Pending Vendor", isInitial: false, isResolved: false, isClosed: false },
  { code: "REOPENED", name: "Reopened", isInitial: false, isResolved: false, isClosed: false },
  { code: "REJECTED", name: "Rejected", isInitial: false, isResolved: false, isClosed: true },
  { code: "DUPLICATE", name: "Duplicate", isInitial: false, isResolved: false, isClosed: true },
  { code: "CANCELLED", name: "Cancelled", isInitial: false, isResolved: false, isClosed: true },
];

export async function seedConfigData(): Promise<void> {
  const tombstoneRepo = AppDataSource.getRepository(SeedTombstone);

  const ticketTypeRepo = AppDataSource.getRepository(TicketType);
  for (const name of TICKET_TYPE_SEEDS) {
    await seedIfNotTombstoned({
      tombstoneRepo,
      entityType: "ticket_type",
      entityKey: name,
      exists: async () => (await ticketTypeRepo.findOneBy({ name })) !== null,
      create: () => ticketTypeRepo.save(ticketTypeRepo.create({ name, status: "active" })),
    });
  }
  logger.info("Ticket type seed complete");

  const categoryRepo = AppDataSource.getRepository(Category);
  for (const name of CATEGORY_SEEDS) {
    await seedIfNotTombstoned({
      tombstoneRepo,
      entityType: "category",
      entityKey: name,
      // Unscoped categories only, matching how these seeds are created
      // (application: null) — `IsNull()` on a relation property resolves
      // to `application_id IS NULL`, same scoping rule as
      // categories.repository.ts's findByNameInScope at the API layer.
      // (Plain `application: undefined` would NOT work here — TypeORM
      // drops `undefined` fields from a `where` clause entirely, which
      // would match a same-named category under ANY application too.)
      exists: async () => (await categoryRepo.findOneBy({ name, application: IsNull() })) !== null,
      create: () => categoryRepo.save(categoryRepo.create({ name, application: null, status: "active" })),
    });
  }
  logger.info("Category seed complete");

  const priorityRepo = AppDataSource.getRepository(Priority);
  for (const p of PRIORITY_SEEDS) {
    await seedIfNotTombstoned({
      tombstoneRepo,
      entityType: "priority",
      entityKey: p.code,
      exists: async () => (await priorityRepo.findOneBy({ code: p.code })) !== null,
      create: () => priorityRepo.save(priorityRepo.create({ ...p, status: "active" })),
    });
  }
  logger.info("Priority seed complete");

  const severityRepo = AppDataSource.getRepository(Severity);
  for (const s of SEVERITY_SEEDS) {
    await seedIfNotTombstoned({
      tombstoneRepo,
      entityType: "severity",
      entityKey: s.code,
      exists: async () => (await severityRepo.findOneBy({ code: s.code })) !== null,
      create: () => severityRepo.save(severityRepo.create({ ...s, status: "active" })),
    });
  }
  logger.info("Severity seed complete");

  const statusRepo = AppDataSource.getRepository(Status);
  for (const s of STATUS_SEEDS) {
    await seedIfNotTombstoned({
      tombstoneRepo,
      entityType: "status",
      entityKey: s.code,
      exists: async () => (await statusRepo.findOneBy({ code: s.code })) !== null,
      create: () => statusRepo.save(statusRepo.create({ ...s, status: "active" })),
    });
  }
  logger.info("Status seed complete");

  // Not tombstoned like the reference tables above — this isn't seed data
  // an admin would ever delete, it's the counter modules/tickets/
  // ticketNumber.service.ts increments under a row lock. Ensuring it
  // exists here means the very first ticket ever created doesn't have to
  // exercise that service's lazy-create-on-first-use fallback race (see
  // that file's doc comment) in the common case.
  const counterRepo = AppDataSource.getRepository(TicketNumberCounter);
  const existingCounter = await counterRepo.findOneBy({ key: "default" });
  if (!existingCounter) {
    await counterRepo.save(counterRepo.create({ key: "default", lastValue: 0 }));
  }
  logger.info("Ticket number counter seed complete");
}
