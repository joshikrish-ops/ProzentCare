import { In } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Status } from "../../entities/master/Status";
import { Workflow } from "../../entities/master/Workflow";
import { WorkflowState } from "../../entities/master/WorkflowState";
import { WorkflowTransition } from "../../entities/master/WorkflowTransition";
import { WorkflowVersion } from "../../entities/master/WorkflowVersion";
import { AppError } from "../../utils/AppError";
import { buildDefaultTransitions } from "./defaultWorkflow";
import { pickWorkflow, Selectors } from "./resolver";

export const DEFAULT_WORKFLOW_CODE = "GLOBAL_DEFAULT";

/** A workflow version with its rows. */
export interface Definition {
  version: WorkflowVersion;
  states: WorkflowState[];
  transitions: WorkflowTransition[];
}

/** Published versions are immutable, so they can be cached for the life of the process. */
const cache = new Map<string, Definition>();

export async function loadDefinition(versionId: string): Promise<Definition> {
  const cached = cache.get(versionId);
  if (cached) return cached;
  const version = await AppDataSource.getRepository(WorkflowVersion).findOneBy({ id: versionId });
  if (!version) throw AppError.notFound("WORKFLOW_VERSION_NOT_FOUND", "Workflow version not found");
  const [states, transitions] = await Promise.all([
    AppDataSource.getRepository(WorkflowState).find({ where: { workflowVersionId: versionId }, order: { displayOrder: "ASC" } }),
    AppDataSource.getRepository(WorkflowTransition).find({ where: { workflowVersionId: versionId } }),
  ]);
  const definition = { version, states, transitions };
  if (version.status === "published") cache.set(versionId, definition);
  return definition;
}

function stateTypeFor(status: Status): WorkflowState["stateType"] {
  if (status.isInitial) return "INITIAL";
  if (status.code === "CANCELLED") return "CANCELLED";
  if (status.isClosed) return "CLOSED";
  if (status.isResolved) return "RESOLUTION";
  if (status.code.startsWith("PENDING")) return "WAITING";
  return "STANDARD";
}

let seeding: Promise<Workflow> | null = null;

async function seedDefault(): Promise<Workflow> {
  const existing = await AppDataSource.getRepository(Workflow).findOneBy({ workflowCode: DEFAULT_WORKFLOW_CODE });
  if (existing?.activeVersionId) return existing;

  const statuses = await AppDataSource.getRepository(Status).find();
  if (!statuses.length) throw AppError.badRequest("STATUSES_NOT_SEEDED", "Seed the ticket statuses before the default workflow");

  return AppDataSource.transaction(async (manager) => {
    const workflow = await manager.getRepository(Workflow).save(
      manager.getRepository(Workflow).create({
        ...(existing ? { id: existing.id } : {}),
        workflowCode: DEFAULT_WORKFLOW_CODE,
        workflowName: "Global Default Workflow",
        description: "Used when no other workflow matches a ticket",
        isGlobalDefault: true,
        status: "active",
      }),
    );
    const version = await manager
      .getRepository(WorkflowVersion)
      .save(manager.getRepository(WorkflowVersion).create({ workflowId: workflow.id, versionNumber: 1, status: "published", allowOverride: true, publishedAt: new Date() }));
    const states = await manager.getRepository(WorkflowState).save(
      statuses.map((s, i) =>
        manager.getRepository(WorkflowState).create({
          workflowVersionId: version.id,
          statusId: s.id,
          stateKey: s.code,
          stateType: stateTypeFor(s),
          isInitial: s.code === "NEW",
          isTerminal: s.isClosed,
          isCustomerVisible: true,
          displayOrder: i,
        }),
      ),
    );
    const byCode = new Map(statuses.map((s, i) => [s.code, states[i]]));
    await manager.getRepository(WorkflowTransition).save(
      buildDefaultTransitions(statuses).map((t) =>
        manager.getRepository(WorkflowTransition).create({
          workflowVersionId: version.id,
          transitionCode: `${t.from}_TO_${t.to}`,
          transitionName: `Move to ${statuses.find((s) => s.code === t.to)!.name}`,
          fromStateId: byCode.get(t.from)!.id,
          toStateId: byCode.get(t.to)!.id,
          isAutomatic: t.isAutomatic,
          customerAvailable: t.customerAvailable,
          commentRequired: false,
          isActive: true,
        }),
      ),
    );
    workflow.activeVersionId = version.id;
    return manager.getRepository(Workflow).save(workflow);
  });
}

/** Idempotent; called by the seed script and lazily the first time a ticket needs a workflow. */
export function ensureDefaultWorkflow(): Promise<Workflow> {
  seeding ??= seedDefault().finally(() => {
    seeding = null;
  });
  return seeding;
}

/** PRD §8 — the most specific active workflow matching the ticket, else the Global Default. */
export async function resolveWorkflow(ticket: Selectors): Promise<Workflow> {
  const active = await AppDataSource.getRepository(Workflow).find({ where: { status: "active" } });
  const scoped = pickWorkflow(
    active.filter((w) => !w.isGlobalDefault && w.activeVersionId),
    ticket,
  );
  return scoped ?? ensureDefaultWorkflow();
}

export async function statusMap(ids: string[]): Promise<Map<string, Status>> {
  const rows = await AppDataSource.getRepository(Status).find({ where: { id: In([...new Set(ids)]) } });
  return new Map(rows.map((s) => [s.id, s]));
}
