import { In, Not } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { Status } from "../../entities/master/Status";
import { Workflow } from "../../entities/master/Workflow";
import { WorkflowState } from "../../entities/master/WorkflowState";
import { WorkflowTransition } from "../../entities/master/WorkflowTransition";
import { WorkflowVersion } from "../../entities/master/WorkflowVersion";
import { AppError } from "../../utils/AppError";
import { auditLogService } from "../audit/auditLog.service";
import type { AuditAction, AuditActor } from "../audit/auditLog.types";
import { parseJson } from "./conditions";
import { Definition, ensureDefaultWorkflow, loadDefinition } from "./definition";
import { sameScope, SELECTOR_KEYS, specificity } from "./resolver";
import type { DefinitionInput } from "./workflow.validation";

const workflows = () => AppDataSource.getRepository(Workflow);
const versions = () => AppDataSource.getRepository(WorkflowVersion);

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/** Checks that other Phase 3 modules add (for example that an approval definition exists). */
type DefinitionCheck = (definition: Definition) => Promise<string[]>;
const checks: DefinitionCheck[] = [];
export function registerDefinitionCheck(check: DefinitionCheck): void {
  checks.push(check);
}

async function find(id: string): Promise<Workflow> {
  const workflow = await workflows().findOneBy({ id });
  if (!workflow) throw AppError.notFound("WORKFLOW_NOT_FOUND", "Workflow not found");
  return workflow;
}

async function findDraft(versionId: string): Promise<WorkflowVersion> {
  const version = await versions().findOneBy({ id: versionId });
  if (!version) throw AppError.notFound("WORKFLOW_VERSION_NOT_FOUND", "Workflow version not found");
  if (version.status !== "draft") throw AppError.badRequest("WORKFLOW_VERSION_IMMUTABLE", "A published version cannot be changed. Create a new draft instead.");
  return version;
}

function toInput(definition: Definition): DefinitionInput {
  const statusOf = new Map(definition.states.map((s) => [s.id, s.statusId]));
  return {
    allowOverride: definition.version.allowOverride,
    states: definition.states.map((s) => ({
      statusId: s.statusId,
      description: s.description ?? null,
      stateType: s.stateType,
      isInitial: s.isInitial,
      isTerminal: s.isTerminal,
      isCustomerVisible: s.isCustomerVisible,
      responseSlaPauseOverride: s.responseSlaPauseOverride ?? null,
      resolutionSlaPauseOverride: s.resolutionSlaPauseOverride ?? null,
    })),
    transitions: definition.transitions.map((t) => ({
      fromStatusId: statusOf.get(t.fromStateId)!,
      toStatusId: statusOf.get(t.toStateId)!,
      name: t.transitionName,
      isAutomatic: t.isAutomatic,
      customerAvailable: t.customerAvailable,
      commentRequired: t.commentRequired,
      requiredRoleIds: parseJson<string[]>(t.requiredRolesJson) ?? [],
      requiredGroupIds: parseJson<string[]>(t.requiredGroupsJson) ?? [],
      requiredFields: parseJson<string[]>(t.requiredFieldsJson) ?? [],
      guard: parseJson(t.guardDefinitionJson),
      approvalDefinitionId: t.approvalDefinitionId ?? null,
      isActive: t.isActive,
    })),
  };
}

async function writeDefinition(version: WorkflowVersion, input: DefinitionInput): Promise<void> {
  const statusIds = input.states.map((s) => s.statusId);
  if (new Set(statusIds).size !== statusIds.length) throw AppError.badRequest("DUPLICATE_STATE", "Each status can appear only once");
  const statuses = statusIds.length ? await AppDataSource.getRepository(Status).find({ where: { id: In(statusIds) } }) : [];
  if (statuses.length !== statusIds.length) throw AppError.badRequest("UNKNOWN_STATUS", "Every state must reference an existing status");
  const pairs = input.transitions.map((t) => `${t.fromStatusId}>${t.toStatusId}`);
  if (new Set(pairs).size !== pairs.length) throw AppError.badRequest("DUPLICATE_TRANSITION", "Only one transition is allowed between two states");
  if (input.transitions.some((t) => !statusIds.includes(t.fromStatusId) || !statusIds.includes(t.toStatusId))) {
    throw AppError.badRequest("DANGLING_TRANSITION", "Every transition must connect two states of this workflow");
  }

  await AppDataSource.transaction(async (manager) => {
    await manager.getRepository(WorkflowTransition).delete({ workflowVersionId: version.id });
    await manager.getRepository(WorkflowState).delete({ workflowVersionId: version.id });
    const codeOf = new Map(statuses.map((s) => [s.id, s.code]));
    const states: WorkflowState[] = [];
    for (const [i, s] of input.states.entries()) {
      states.push(
        await manager.getRepository(WorkflowState).save(
          manager.getRepository(WorkflowState).create({ ...s, workflowVersionId: version.id, stateKey: codeOf.get(s.statusId)!, displayOrder: i }),
        ),
      );
    }
    const stateOf = new Map(states.map((s) => [s.statusId, s.id]));
    const json = (v: unknown[] | undefined) => (v?.length ? JSON.stringify(v) : null);
    for (const t of input.transitions) {
      await manager.getRepository(WorkflowTransition).save(
        manager.getRepository(WorkflowTransition).create({
          workflowVersionId: version.id,
          transitionCode: `${codeOf.get(t.fromStatusId)}_TO_${codeOf.get(t.toStatusId)}`.slice(0, 80),
          transitionName: t.name,
          fromStateId: stateOf.get(t.fromStatusId)!,
          toStateId: stateOf.get(t.toStatusId)!,
          isAutomatic: t.isAutomatic,
          customerAvailable: t.customerAvailable,
          commentRequired: t.commentRequired,
          requiredRolesJson: json(t.requiredRoleIds),
          requiredGroupsJson: json(t.requiredGroupIds),
          requiredFieldsJson: json(t.requiredFields),
          guardDefinitionJson: t.guard ? JSON.stringify(t.guard) : null,
          approvalDefinitionId: t.approvalDefinitionId ?? null,
          isActive: t.isActive,
        }),
      );
    }
    await manager.getRepository(WorkflowVersion).update(version.id, { allowOverride: input.allowOverride });
  });
}

/** PRD §21. */
export async function validateDefinition(definition: Definition): Promise<ValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const statuses = new Map((await AppDataSource.getRepository(Status).find()).map((s) => [s.id, s]));
  const { states } = definition;
  const transitions = definition.transitions.filter((t) => t.isActive);
  const name = (stateId: string) => statuses.get(states.find((s) => s.id === stateId)!.statusId)?.name ?? "unknown";

  const initial = states.filter((s) => s.isInitial);
  if (initial.length !== 1) errors.push("Exactly one state must be the initial state");
  else if (!statuses.get(initial[0].statusId)?.isInitial) errors.push("The initial state must be the status new tickets get");
  if (states.some((s) => !statuses.has(s.statusId))) errors.push("Every state must reference an existing status");

  if (initial.length === 1) {
    const reached = new Set([initial[0].id]);
    for (const id of reached) for (const t of transitions) if (t.fromStateId === id) reached.add(t.toStateId);
    if (!states.some((s) => s.isTerminal && reached.has(s.id))) errors.push("At least one end state must be reachable from the initial state");
    for (const s of states) if (!reached.has(s.id)) warnings.push(`"${statuses.get(s.statusId)?.name}" cannot be reached from the initial state`);
  }
  for (const s of states) {
    if (!s.isTerminal && !transitions.some((t) => t.fromStateId === s.id)) warnings.push(`Tickets cannot leave "${statuses.get(s.statusId)?.name}"`);
  }

  // Loops are legitimate (reopening), but a loop of automatic steps would run for ever.
  const auto = transitions.filter((t) => t.isAutomatic);
  const done = new Set<string>();
  const visit = (id: string, path: Set<string>): boolean => {
    if (path.has(id)) return true;
    if (done.has(id)) return false;
    path.add(id);
    const looped = auto.filter((t) => t.fromStateId === id).some((t) => visit(t.toStateId, path));
    path.delete(id);
    done.add(id);
    return looped;
  };
  if (states.some((s) => visit(s.id, new Set()))) errors.push("Automatic transitions must not form a loop");

  const codes = states.map((s) => statuses.get(s.statusId)?.code);
  if (!codes.includes("REOPENED")) warnings.push("Without a Reopened state, customers cannot reopen tickets on this workflow");
  for (const t of transitions) {
    if (t.customerAvailable && t.requiredFieldsJson) warnings.push(`${name(t.fromStateId)} to ${name(t.toStateId)}: customers cannot fill in required fields`);
  }
  for (const check of checks) errors.push(...(await check(definition)));
  return { valid: errors.length === 0, errors, warnings };
}

async function assertNoScopeClash(workflow: Workflow): Promise<void> {
  const others = await workflows().find({ where: { status: "active", id: Not(workflow.id) } });
  const clash = others.find((o) => !o.isGlobalDefault && sameScope(o, workflow));
  if (clash) throw AppError.conflict("WORKFLOW_SCOPE_AMBIGUOUS", `"${clash.workflowName}" is already active for the same scope`);
}

const audit = (who: Who, action: AuditAction, id: string, value?: string) =>
  auditLogService.record({ actor: who, action, entityType: "Workflow", entityId: id, newValue: value ?? null });

export type Who = AuditActor;

export const workflowService = {
  async list() {
    await ensureDefaultWorkflow();
    const [rows, allVersions] = await Promise.all([workflows().find({ order: { createdAt: "ASC" } }), versions().find()]);
    return rows.map((w) => {
      const own = allVersions.filter((v) => v.workflowId === w.id);
      return {
        ...w,
        score: specificity(w),
        activeVersionNumber: own.find((v) => v.id === w.activeVersionId)?.versionNumber ?? null,
        draftVersionId: own.find((v) => v.status === "draft")?.id ?? null,
      };
    });
  },

  async get(id: string) {
    const workflow = await find(id);
    const list = await versions().find({ where: { workflowId: id }, order: { versionNumber: "DESC" } });
    return { ...workflow, versions: list };
  },

  async getVersion(versionId: string) {
    const definition = await loadDefinition(versionId);
    return { ...definition.version, definition: toInput(definition) };
  },

  async create(input: Record<string, unknown> & { workflowName: string; workflowCode: string; copyFromWorkflowId?: string }, who: Who) {
    const code = input.workflowCode.toUpperCase();
    if (await workflows().findOneBy({ workflowCode: code })) throw AppError.conflict("WORKFLOW_CODE_EXISTS", "A workflow with this code already exists");
    const { copyFromWorkflowId, ...fields } = input;
    const workflow = await workflows().save(workflows().create({ ...fields, workflowCode: code, isGlobalDefault: false, status: "inactive", createdBy: who.id }));
    const draft = await versions().save(versions().create({ workflowId: workflow.id, versionNumber: 1, status: "draft", allowOverride: true }));

    const source = copyFromWorkflowId ? await find(copyFromWorkflowId) : await ensureDefaultWorkflow();
    const sourceVersion = source.activeVersionId ?? (await versions().findOne({ where: { workflowId: source.id }, order: { versionNumber: "DESC" } }))?.id;
    if (sourceVersion) await writeDefinition(draft, toInput(await loadDefinition(sourceVersion)));
    await audit(who, "WORKFLOW_CREATED", workflow.id, workflow.workflowName);
    return workflowService.get(workflow.id);
  },

  async update(id: string, input: Record<string, unknown>, who: Who) {
    const workflow = await find(id);
    const next = { ...workflow, ...input } as Workflow;
    const scopeChanged = !sameScope(workflow, next);
    if (scopeChanged && workflow.isGlobalDefault) throw AppError.badRequest("DEFAULT_WORKFLOW_SCOPE", "The default workflow applies to everything");
    if (scopeChanged && workflow.status === "active") await assertNoScopeClash(next);
    next.updatedBy = who.id;
    await workflows().save(next);
    await audit(who, "WORKFLOW_UPDATED", id, JSON.stringify(Object.fromEntries(SELECTOR_KEYS.map((k) => [k, next[k] ?? null]))));
    return workflowService.get(id);
  },

  async createDraft(id: string, who: Who) {
    const workflow = await find(id);
    const existing = await versions().find({ where: { workflowId: id }, order: { versionNumber: "DESC" } });
    const open = existing.find((v) => v.status === "draft");
    if (open) return workflowService.getVersion(open.id);
    const draft = await versions().save(
      versions().create({ workflowId: id, versionNumber: (existing[0]?.versionNumber ?? 0) + 1, status: "draft", allowOverride: true }),
    );
    const from = workflow.activeVersionId ?? existing[0]?.id;
    if (from) await writeDefinition(draft, toInput(await loadDefinition(from)));
    await audit(who, "WORKFLOW_DRAFT_CREATED", id, `v${draft.versionNumber}`);
    return workflowService.getVersion(draft.id);
  },

  async saveDraft(versionId: string, input: DefinitionInput, who: Who) {
    const version = await findDraft(versionId);
    await writeDefinition(version, input);
    await audit(who, "WORKFLOW_DRAFT_SAVED", version.workflowId, `v${version.versionNumber}`);
    return workflowService.getVersion(versionId);
  },

  async deleteDraft(versionId: string, who: Who) {
    const version = await findDraft(versionId);
    await AppDataSource.transaction(async (manager) => {
      await manager.getRepository(WorkflowTransition).delete({ workflowVersionId: version.id });
      await manager.getRepository(WorkflowState).delete({ workflowVersionId: version.id });
      await manager.getRepository(WorkflowVersion).delete({ id: version.id });
    });
    await audit(who, "WORKFLOW_DRAFT_DELETED", version.workflowId, `v${version.versionNumber}`);
  },

  async validate(versionId: string): Promise<ValidationResult> {
    return validateDefinition(await loadDefinition(versionId));
  },

  /** Publishing makes the version immutable and the one new tickets use. */
  async publish(versionId: string, who: Who) {
    const version = await findDraft(versionId);
    const result = await validateDefinition(await loadDefinition(versionId));
    if (!result.valid) throw AppError.badRequest("WORKFLOW_INVALID", result.errors.join("; "), result);
    const workflow = await find(version.workflowId);
    if (workflow.status === "active" && !workflow.isGlobalDefault) await assertNoScopeClash(workflow);
    await versions().update(version.id, { status: "published", publishedAt: new Date(), publishedBy: who.id });
    await workflows().update(workflow.id, { activeVersionId: version.id, updatedBy: who.id });
    await audit(who, "WORKFLOW_PUBLISHED", workflow.id, `v${version.versionNumber}`);
    return { ...(await workflowService.get(workflow.id)), warnings: result.warnings };
  },

  async setStatus(id: string, status: "active" | "inactive" | "archived", who: Who) {
    const workflow = await find(id);
    if (workflow.isGlobalDefault) throw AppError.badRequest("DEFAULT_WORKFLOW_REQUIRED", "The default workflow is always active");
    if (status === "active") {
      if (!workflow.activeVersionId) throw AppError.badRequest("WORKFLOW_NOT_PUBLISHED", "Publish a version before activating");
      await assertNoScopeClash(workflow);
    }
    // Tickets already running keep their version, so nothing is stranded.
    await workflows().update(id, { status, updatedBy: who.id });
    await audit(who, `WORKFLOW_${status.toUpperCase()}` as AuditAction, id);
    return workflowService.get(id);
  },
};
