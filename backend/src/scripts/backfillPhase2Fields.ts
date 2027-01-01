import "dotenv/config";
import { AppDataSource } from "../database/data-source";
import { createTenantDataSource } from "../database/tenant-data-source";
import { Customer } from "../entities/master/Customer";
import { BusinessCalendar } from "../entities/master/BusinessCalendar";
import { SlaPolicyVersion } from "../entities/master/SlaPolicyVersion";
import { SlaInstanceIndex } from "../entities/master/SlaInstanceIndex";
import { SupportTicketIndex } from "../entities/master/SupportTicketIndex";
import { SlaInstance } from "../entities/tenant/SlaInstance";
import { Ticket } from "../entities/tenant/Ticket";

/**
 * Run once after upgrading to Phase 2 completion, after the master and tenant
 * migrations. For records that already exist it fills:
 *   - each SLA cycle's calculation mode and calendar, without which a paused
 *     business-hours SLA would resume on a 24x7 clock;
 *   - the report columns on `sla_instance_index`;
 *   - support level and SLA policy on `support_ticket_index` (queue filters).
 *
 * Safe to re-run. Dry run unless `--apply` is given.
 *   npx ts-node --transpile-only src/scripts/backfillPhase2Fields.ts [--apply]
 */
async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");
  console.log(apply ? "Mode: APPLY" : "Mode: DRY RUN (add --apply to write)");
  await AppDataSource.initialize();
  try {
    const versions = await AppDataSource.getRepository(SlaPolicyVersion).find({ relations: { businessCalendar: true } });
    const versionById = new Map(versions.map((v) => [v.id, v]));
    const defaultCalendar = await AppDataSource.getRepository(BusinessCalendar).findOne({ where: { isDefault: true } });
    const slaIndex = AppDataSource.getRepository(SlaInstanceIndex);
    const ticketIndex = AppDataSource.getRepository(SupportTicketIndex);

    for (const customer of await AppDataSource.getRepository(Customer).find()) {
      if (customer.provisioningStatus !== "provisioned") continue;
      const tenantDs = createTenantDataSource({ tenantKey: customer.tenantKey });
      let cycles = 0;
      let tickets = 0;
      try {
        await tenantDs.initialize();
        const instances = await tenantDs.getRepository(SlaInstance).find();
        for (const instance of instances) {
          const version = versionById.get(instance.slaPolicyVersionId);
          if (!instance.calculationMode && version) {
            instance.calculationMode = version.calculationMode;
            instance.businessCalendarId =
              version.calculationMode === "business_hours" ? (version.businessCalendar?.id ?? defaultCalendar?.id ?? null) : null;
            cycles++;
            if (apply) await tenantDs.getRepository(SlaInstance).save(instance);
          }
          if (apply) {
            await slaIndex.update(
              { slaInstanceId: instance.id },
              {
                respondedAt: instance.respondedAt ?? null,
                resolvedAt: instance.resolvedAt ?? null,
                responseTargetMinutes: instance.responseTimeMinutes,
                resolutionTargetMinutes: instance.resolutionTimeMinutes,
                pausedMinutes: instance.totalPausedMinutes,
              },
            );
          }
        }
        for (const ticket of await tenantDs.getRepository(Ticket).find({ select: { id: true, supportLevelId: true, slaPolicyId: true } })) {
          if (!ticket.supportLevelId && !ticket.slaPolicyId) continue;
          tickets++;
          if (apply) {
            await ticketIndex.update({ ticketId: ticket.id }, { supportLevelId: ticket.supportLevelId ?? null, slaPolicyId: ticket.slaPolicyId ?? null });
          }
        }
        console.log(`${customer.code}: ${cycles} SLA cycle(s) missing a calculation mode, ${instances.length} cycle(s) and ${tickets} ticket(s) to index`);
      } catch (err) {
        console.error(`${customer.code}: FAILED — ${err instanceof Error ? err.message : err}`);
        process.exitCode = 1;
      } finally {
        if (tenantDs.isInitialized) await tenantDs.destroy();
      }
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error("Backfill failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
