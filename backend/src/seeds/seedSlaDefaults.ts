import { AppDataSource } from "../database/data-source";
import { SupportLevel } from "../entities/master/SupportLevel";
import { BusinessCalendar } from "../entities/master/BusinessCalendar";
import { BusinessCalendarHours } from "../entities/master/BusinessCalendarHours";
import { SeedTombstone } from "../entities/master/SeedTombstone";
import { Priority } from "../entities/master/Priority";
import { SlaPolicy } from "../entities/master/SlaPolicy";
import { slaPoliciesRepository } from "../modules/sla/sla-policies.repository";
import { seedIfNotTombstoned } from "../utils/seed";
import { logger } from "../config/logger";

/**
 * Phase 2 PRD — Sprint 19's own seed data, tombstoned exactly like
 * `seedConfigData.ts`'s reference tables. Two things, deliberately minimal:
 *
 *  - `support_levels`: L1/L2/L3, so `SupportGroup`/`EscalationRule` CRUD
 *    (both live in this sprint) has something real to reference from the
 *    very first `npm run seed`.
 *  - One default `business_calendars` row (Mon-Fri 09:00-17:00, UTC,
 *    `isDefault: true`) with its seven `business_calendar_hours` rows —
 *    full Business Calendar CRUD is Sprint 20's own module, but an SLA
 *    Policy Version needs *some* calendar to reference today if it wants
 *    `calculationMode: "business_hours"`, so this sprint seeds one rather
 *    than leaving policy creation with zero usable calendars until the
 *    next sprint ships.
 */

const SUPPORT_LEVEL_SEEDS = [
  { code: "L1", name: "Level 1", description: "First-line triage and initial response", level: 1 },
  { code: "L2", name: "Level 2", description: "Specialized technical investigation", level: 2 },
  { code: "L3", name: "Level 3", description: "Deep technical/engineering escalation", level: 3 },
];

const DEFAULT_CALENDAR_NAME = "Default Business Hours";

export async function seedSlaDefaults(): Promise<void> {
  const tombstoneRepo = AppDataSource.getRepository(SeedTombstone);

  const supportLevelRepo = AppDataSource.getRepository(SupportLevel);
  for (const s of SUPPORT_LEVEL_SEEDS) {
    await seedIfNotTombstoned({
      tombstoneRepo,
      entityType: "support_level",
      entityKey: s.code,
      exists: async () => (await supportLevelRepo.findOneBy({ code: s.code })) !== null,
      create: () => supportLevelRepo.save(supportLevelRepo.create({ ...s, status: "active" })),
    });
  }
  logger.info("Support level seed complete");

  const calendarRepo = AppDataSource.getRepository(BusinessCalendar);
  const hoursRepo = AppDataSource.getRepository(BusinessCalendarHours);
  const result = await seedIfNotTombstoned({
    tombstoneRepo,
    entityType: "business_calendar",
    entityKey: DEFAULT_CALENDAR_NAME,
    exists: async () => (await calendarRepo.findOneBy({ name: DEFAULT_CALENDAR_NAME })) !== null,
    create: () =>
      calendarRepo.save(
        calendarRepo.create({ name: DEFAULT_CALENDAR_NAME, timezone: "UTC", isDefault: true, status: "active" }),
      ),
  });
  if (result === "created") {
    const calendar = await calendarRepo.findOneByOrFail({ name: DEFAULT_CALENDAR_NAME });
    const hours = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) =>
      hoursRepo.create({
        businessCalendar: calendar,
        dayOfWeek,
        isWorkingDay: dayOfWeek >= 1 && dayOfWeek <= 5,
        startTime: "09:00",
        endTime: "17:00",
      }),
    );
    await hoursRepo.save(hours);
    logger.info("Default business calendar seed complete", { calendarId: calendar.id });
  }

  await seedDefaultPolicy();
}

/** PRD §100 — working minutes on the default 8-hour calendar: response, resolution. */
const DEFAULT_TARGETS: Record<string, [number, number]> = { P1: [60, 480], P2: [120, 960], P3: [240, 960], P4: [480, 2400] };
const DEFAULT_POLICY_NAME = "Default SLA Policy";

/** Added only when no policy covers every ticket, so an organisation's own global policy is never competed with. */
async function seedDefaultPolicy(): Promise<void> {
  const calendar = await AppDataSource.getRepository(BusinessCalendar).findOneBy({ isDefault: true, status: "active" });
  const priorities = await AppDataSource.getRepository(Priority).find();
  const covered = priorities.filter((p) => DEFAULT_TARGETS[p.code]);
  if (!calendar || covered.length === 0) return;

  const policyRepo = AppDataSource.getRepository(SlaPolicy);
  await seedIfNotTombstoned({
    tombstoneRepo: AppDataSource.getRepository(SeedTombstone),
    entityType: "sla_policy",
    entityKey: DEFAULT_POLICY_NAME,
    exists: async () => {
      const policies = await policyRepo.find({ relations: { customer: true, application: true, ticketType: true, severity: true } });
      return policies.some((p) => p.name === DEFAULT_POLICY_NAME || (!p.customer && !p.application && !p.ticketType && !p.severity));
    },
    create: async () => {
      const policy = await policyRepo.save(policyRepo.create({ name: DEFAULT_POLICY_NAME, description: "Applies when no more specific policy matches", isActive: true }));
      await slaPoliciesRepository.createVersionWithRules(
        policy.id,
        { versionNumber: 1, businessCalendar: calendar, calculationMode: "business_hours", isCurrent: true, effectiveFrom: new Date() },
        covered.map((priority) => ({
          priority,
          responseTimeMinutes: DEFAULT_TARGETS[priority.code][0],
          resolutionTimeMinutes: DEFAULT_TARGETS[priority.code][1],
          warningThresholdPercent: 75,
          criticalThresholdPercent: 90,
        })),
      );
      return policy;
    },
  });
}
