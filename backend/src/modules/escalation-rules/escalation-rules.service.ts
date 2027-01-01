import { AppError } from "../../utils/AppError";
import { PaginatedResult, PaginationQuery, buildPaginatedResult } from "../../utils/pagination";
import { EscalationRule } from "../../entities/master/EscalationRule";
import { escalationRulesRepository } from "./escalation-rules.repository";
import { slaPoliciesRepository } from "../sla/sla-policies.repository";
import { supportLevelsRepository } from "../support-levels/support-levels.module";
import { supportGroupsRepository } from "../support-groups/support-groups.repository";
import { CreateEscalationRuleInput, EscalationRuleDto, UpdateEscalationRuleInput } from "./escalation-rules.types";

function toDto(rule: EscalationRule): EscalationRuleDto {
  return {
    id: rule.id,
    name: rule.name,
    description: rule.description ?? null,
    slaPolicyId: rule.slaPolicy?.id ?? null,
    slaPolicyName: rule.slaPolicy?.name ?? null,
    triggerType: rule.triggerType,
    breachDurationMinutes: rule.breachDurationMinutes ?? null,
    fromSupportLevelId: rule.fromSupportLevel?.id ?? null,
    fromSupportLevelName: rule.fromSupportLevel?.name ?? null,
    targetSupportGroupId: rule.targetSupportGroup.id,
    targetSupportGroupName: rule.targetSupportGroup.name,
    notifyEmails: rule.notifyEmails ?? null,
    customerId: rule.customerId ?? null,
    applicationId: rule.applicationId ?? null,
    priorityId: rule.priorityId ?? null,
    severityId: rule.severityId ?? null,
    isActive: rule.isActive,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  };
}

/**
 * Phase 2 PRD — Escalation Rule CRUD only (development plan §2 Sprint 19).
 * Nothing here ever evaluates a rule against a live ticket — that's
 * Sprint 25's job, once `ESCALATION_EXECUTE` has something to gate.
 */
export const escalationRulesService = {
  async list(query: PaginationQuery): Promise<PaginatedResult<EscalationRuleDto>> {
    const { items, total } = await escalationRulesRepository.list(query);
    return buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize);
  },

  async getById(id: string): Promise<EscalationRuleDto> {
    const rule = await escalationRulesRepository.findById(id);
    if (!rule) throw AppError.notFound("ESCALATION_RULE_NOT_FOUND", "Escalation rule not found");
    return toDto(rule);
  },

  async create(input: CreateEscalationRuleInput): Promise<EscalationRuleDto> {
    const existing = await escalationRulesRepository.findByName(input.name);
    if (existing) throw AppError.conflict("ESCALATION_RULE_NAME_EXISTS", "An escalation rule with this name already exists");

    const targetSupportGroup = await supportGroupsRepository.findById(input.targetSupportGroupId);
    if (!targetSupportGroup) throw AppError.badRequest("INVALID_SUPPORT_GROUP", "Unknown target support group id");

    const slaPolicy = input.slaPolicyId ? await slaPoliciesRepository.findById(input.slaPolicyId) : null;
    if (input.slaPolicyId && !slaPolicy) throw AppError.badRequest("INVALID_SLA_POLICY", "Unknown SLA policy id");

    const fromSupportLevel = input.fromSupportLevelId ? await supportLevelsRepository.findById(input.fromSupportLevelId) : null;
    if (input.fromSupportLevelId && !fromSupportLevel) throw AppError.badRequest("INVALID_SUPPORT_LEVEL", "Unknown support level id");

    const rule = escalationRulesRepository.repo().create({
      name: input.name,
      description: input.description ?? null,
      slaPolicy: slaPolicy ?? null,
      triggerType: input.triggerType,
      breachDurationMinutes: input.breachDurationMinutes ?? null,
      fromSupportLevel: fromSupportLevel ?? null,
      targetSupportGroup,
      notifyEmails: input.notifyEmails ?? null,
      customerId: input.customerId ?? null,
      applicationId: input.applicationId ?? null,
      priorityId: input.priorityId ?? null,
      severityId: input.severityId ?? null,
      isActive: true,
    });
    const saved = await escalationRulesRepository.save(rule);
    return escalationRulesService.getById(saved.id);
  },

  async update(id: string, input: UpdateEscalationRuleInput): Promise<EscalationRuleDto> {
    const rule = await escalationRulesRepository.findById(id);
    if (!rule) throw AppError.notFound("ESCALATION_RULE_NOT_FOUND", "Escalation rule not found");

    if (input.name !== undefined && input.name !== rule.name) {
      const existing = await escalationRulesRepository.findByName(input.name);
      if (existing) throw AppError.conflict("ESCALATION_RULE_NAME_EXISTS", "An escalation rule with this name already exists");
      rule.name = input.name;
    }
    if (input.description !== undefined) rule.description = input.description;
    if (input.triggerType !== undefined) rule.triggerType = input.triggerType;
    if (input.breachDurationMinutes !== undefined) rule.breachDurationMinutes = input.breachDurationMinutes;
    if (input.notifyEmails !== undefined) rule.notifyEmails = input.notifyEmails;
    if (input.isActive !== undefined) rule.isActive = input.isActive;
    if (input.customerId !== undefined) rule.customerId = input.customerId;
    if (input.applicationId !== undefined) rule.applicationId = input.applicationId;
    if (input.priorityId !== undefined) rule.priorityId = input.priorityId;
    if (input.severityId !== undefined) rule.severityId = input.severityId;

    if (input.targetSupportGroupId !== undefined) {
      const targetSupportGroup = await supportGroupsRepository.findById(input.targetSupportGroupId);
      if (!targetSupportGroup) throw AppError.badRequest("INVALID_SUPPORT_GROUP", "Unknown target support group id");
      rule.targetSupportGroup = targetSupportGroup;
    }
    if (input.slaPolicyId !== undefined) {
      rule.slaPolicy = input.slaPolicyId === null ? null : await slaPoliciesRepository.findById(input.slaPolicyId);
      if (input.slaPolicyId !== null && !rule.slaPolicy) throw AppError.badRequest("INVALID_SLA_POLICY", "Unknown SLA policy id");
    }
    if (input.fromSupportLevelId !== undefined) {
      rule.fromSupportLevel = input.fromSupportLevelId === null ? null : await supportLevelsRepository.findById(input.fromSupportLevelId);
      if (input.fromSupportLevelId !== null && !rule.fromSupportLevel) {
        throw AppError.badRequest("INVALID_SUPPORT_LEVEL", "Unknown support level id");
      }
    }

    await escalationRulesRepository.save(rule);
    return escalationRulesService.getById(id);
  },

  async remove(id: string): Promise<void> {
    const rule = await escalationRulesRepository.findById(id);
    if (!rule) throw AppError.notFound("ESCALATION_RULE_NOT_FOUND", "Escalation rule not found");
    await escalationRulesRepository.remove(rule);
  },
};
