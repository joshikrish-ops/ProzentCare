import { AppDataSource } from "../../database/data-source";
import { AppError } from "../../utils/AppError";
import { PaginatedResult, PaginationQuery, buildPaginatedResult } from "../../utils/pagination";
import { SlaPolicy } from "../../entities/master/SlaPolicy";
import { SlaPolicyVersion } from "../../entities/master/SlaPolicyVersion";
import { SlaPolicyRule } from "../../entities/master/SlaPolicyRule";
import { BusinessCalendar } from "../../entities/master/BusinessCalendar";
import { Customer } from "../../entities/master/Customer";
import { Application } from "../../entities/master/Application";
import { TicketType } from "../../entities/master/TicketType";
import { Severity } from "../../entities/master/Severity";
import { slaPoliciesRepository } from "./sla-policies.repository";
import { prioritiesRepository } from "../config/priorities.module";
import {
  CreateSlaPolicyInput,
  CreateSlaPolicyVersionInput,
  SlaPolicyDetailDto,
  SlaPolicyDto,
  SlaPolicyVersionDto,
  UpdateSlaPolicyInput,
} from "./sla-policies.types";

function toDto(policy: SlaPolicy, currentVersionNumbers: Map<string, number>): SlaPolicyDto {
  return {
    id: policy.id,
    name: policy.name,
    description: policy.description ?? null,
    customerId: policy.customer?.id ?? null,
    customerName: policy.customer?.name ?? null,
    applicationId: policy.application?.id ?? null,
    applicationName: policy.application?.name ?? null,
    ticketTypeId: policy.ticketType?.id ?? null,
    ticketTypeName: policy.ticketType?.name ?? null,
    severityId: policy.severity?.id ?? null,
    severityName: policy.severity?.name ?? null,
    isActive: policy.isActive,
    effectiveFrom: policy.effectiveFrom ?? null,
    effectiveTo: policy.effectiveTo ?? null,
    currentVersionNumber: currentVersionNumbers.get(policy.id) ?? null,
    createdAt: policy.createdAt,
    updatedAt: policy.updatedAt,
  };
}

async function toVersionDto(version: SlaPolicyVersion): Promise<SlaPolicyVersionDto> {
  const rules = await slaPoliciesRepository.listRulesForVersion(version.id);
  return {
    id: version.id,
    versionNumber: version.versionNumber,
    businessCalendarId: version.businessCalendar?.id ?? null,
    businessCalendarName: version.businessCalendar?.name ?? null,
    calculationMode: version.calculationMode,
    isCurrent: version.isCurrent,
    effectiveFrom: version.effectiveFrom,
    createdAt: version.createdAt,
    rules: rules.map((r) => ({
      id: r.id,
      priorityId: r.priority.id,
      priorityCode: r.priority.code,
      priorityName: r.priority.name,
      responseTimeMinutes: r.responseTimeMinutes,
      resolutionTimeMinutes: r.resolutionTimeMinutes,
      warningThresholdPercent: r.warningThresholdPercent ?? null,
      criticalThresholdPercent: r.criticalThresholdPercent ?? null,
      warningRemainingMinutes: r.warningRemainingMinutes ?? null,
    })),
  };
}

/** Resolves each optional scope id on create/update to a real entity, or `undefined`/`null` through unchanged — throws `INVALID_*` on an unknown id rather than letting a bad FK surface as a raw DB error. */
async function resolveScope(input: {
  customerId?: string | null;
  applicationId?: string | null;
  ticketTypeId?: string | null;
  severityId?: string | null;
}) {
  const [customer, application, ticketType, severity] = await Promise.all([
    input.customerId ? AppDataSource.getRepository(Customer).findOne({ where: { id: input.customerId } }) : undefined,
    input.applicationId
      ? AppDataSource.getRepository(Application).findOne({ where: { id: input.applicationId } })
      : undefined,
    input.ticketTypeId
      ? AppDataSource.getRepository(TicketType).findOne({ where: { id: input.ticketTypeId } })
      : undefined,
    input.severityId ? AppDataSource.getRepository(Severity).findOne({ where: { id: input.severityId } }) : undefined,
  ]);
  if (input.customerId && !customer) throw AppError.badRequest("INVALID_CUSTOMER", "Unknown customer id");
  if (input.applicationId && !application) throw AppError.badRequest("INVALID_APPLICATION", "Unknown application id");
  if (input.ticketTypeId && !ticketType) throw AppError.badRequest("INVALID_TICKET_TYPE", "Unknown ticket type id");
  if (input.severityId && !severity) throw AppError.badRequest("INVALID_SEVERITY", "Unknown severity id");
  return { customer, application, ticketType, severity };
}

function assertEffectiveWindow(policy: SlaPolicy): void {
  if (policy.effectiveFrom && policy.effectiveTo && policy.effectiveFrom >= policy.effectiveTo) {
    throw AppError.badRequest("INVALID_EFFECTIVE_DATES", "The effective start date must be before the end date");
  }
}

/** Two active policies with the same scope and overlapping dates would leave the choice between them to chance. */
async function assertNoScopeConflict(policy: SlaPolicy): Promise<void> {
  const scope = (p: SlaPolicy) => [p.customer?.id, p.application?.id, p.ticketType?.id, p.severity?.id].map((v) => v ?? "*").join("|");
  const overlaps = (a: SlaPolicy, b: SlaPolicy) =>
    (!a.effectiveFrom || !b.effectiveTo || a.effectiveFrom <= b.effectiveTo) && (!b.effectiveFrom || !a.effectiveTo || b.effectiveFrom <= a.effectiveTo);

  const active = await slaPoliciesRepository.listActive();
  const clash = active.find((other) => other.id !== policy.id && scope(other) === scope(policy) && overlaps(policy, other));
  if (clash) {
    throw AppError.conflict("SLA_POLICY_CONFLICT", `"${clash.name}" is already active for the same scope and dates`);
  }
}

/**
 * Phase 2 PRD — SLA Policy CRUD, versioning, and activate/deactivate
 * (development plan §2 Sprint 19). No SLA *calculation* here — this is
 * schema/config management only; the policy resolver that picks which
 * active policy applies to a given ticket is Sprint 21.
 */
export const slaPoliciesService = {
  async list(query: PaginationQuery): Promise<PaginatedResult<SlaPolicyDto>> {
    const [{ items, total }, currentVersionNumbers] = await Promise.all([
      slaPoliciesRepository.list(query),
      slaPoliciesRepository.currentVersionNumbers(),
    ]);
    return buildPaginatedResult(items.map((p) => toDto(p, currentVersionNumbers)), total, query.page, query.pageSize);
  },

  async getById(id: string): Promise<SlaPolicyDetailDto> {
    const policy = await slaPoliciesRepository.findById(id);
    if (!policy) throw AppError.notFound("SLA_POLICY_NOT_FOUND", "SLA policy not found");
    const [currentVersionNumbers, currentVersion] = await Promise.all([
      slaPoliciesRepository.currentVersionNumbers(),
      slaPoliciesRepository.findCurrentVersion(id),
    ]);
    return {
      ...toDto(policy, currentVersionNumbers),
      currentVersion: currentVersion ? await toVersionDto(currentVersion) : null,
    };
  },

  async create(input: CreateSlaPolicyInput, actorId: string): Promise<SlaPolicyDetailDto> {
    const { customer, application, ticketType, severity } = await resolveScope(input);
    const policy = slaPoliciesRepository.repo().create({
      name: input.name,
      description: input.description ?? null,
      customer: customer ?? null,
      application: application ?? null,
      ticketType: ticketType ?? null,
      severity: severity ?? null,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
      isActive: false,
      createdBy: actorId,
    });
    assertEffectiveWindow(policy);
    const saved = await slaPoliciesRepository.save(policy);
    return slaPoliciesService.getById(saved.id);
  },

  async update(id: string, input: UpdateSlaPolicyInput): Promise<SlaPolicyDetailDto> {
    const policy = await slaPoliciesRepository.findById(id);
    if (!policy) throw AppError.notFound("SLA_POLICY_NOT_FOUND", "SLA policy not found");

    if (input.name !== undefined) policy.name = input.name;
    if (input.description !== undefined) policy.description = input.description;

    // `null` clears a scope dimension back to "any"; `undefined` leaves it
    // untouched — same convention `UpdateSlaPolicyInput`'s validation
    // schema (`.nullable().optional()`) is built to express.
    if (input.customerId !== undefined || input.applicationId !== undefined || input.ticketTypeId !== undefined || input.severityId !== undefined) {
      const resolved = await resolveScope({
        customerId: input.customerId ?? undefined,
        applicationId: input.applicationId ?? undefined,
        ticketTypeId: input.ticketTypeId ?? undefined,
        severityId: input.severityId ?? undefined,
      });
      if (input.customerId !== undefined) policy.customer = input.customerId === null ? null : resolved.customer;
      if (input.applicationId !== undefined) policy.application = input.applicationId === null ? null : resolved.application;
      if (input.ticketTypeId !== undefined) policy.ticketType = input.ticketTypeId === null ? null : resolved.ticketType;
      if (input.severityId !== undefined) policy.severity = input.severityId === null ? null : resolved.severity;
    }
    if (input.effectiveFrom !== undefined) policy.effectiveFrom = input.effectiveFrom;
    if (input.effectiveTo !== undefined) policy.effectiveTo = input.effectiveTo;
    assertEffectiveWindow(policy);
    if (policy.isActive) await assertNoScopeConflict(policy);

    await slaPoliciesRepository.save(policy);
    return slaPoliciesService.getById(id);
  },

  async remove(id: string): Promise<void> {
    const policy = await slaPoliciesRepository.findById(id);
    if (!policy) throw AppError.notFound("SLA_POLICY_NOT_FOUND", "SLA policy not found");
    if (policy.isActive) {
      throw AppError.conflict("SLA_POLICY_ACTIVE", "Deactivate this policy before deleting it");
    }
    await slaPoliciesRepository.remove(policy);
  },

  async activate(id: string): Promise<SlaPolicyDetailDto> {
    const policy = await slaPoliciesRepository.findById(id);
    if (!policy) throw AppError.notFound("SLA_POLICY_NOT_FOUND", "SLA policy not found");
    const currentVersion = await slaPoliciesRepository.findCurrentVersion(id);
    if (!currentVersion) {
      throw AppError.badRequest("SLA_POLICY_NO_VERSION", "This policy needs at least one version (with rules) before it can be activated");
    }
    const rules = await slaPoliciesRepository.listRulesForVersion(currentVersion.id);
    if (rules.length === 0) {
      throw AppError.badRequest("SLA_POLICY_NO_RULES", "This policy's current version has no priority rules yet");
    }
    await assertNoScopeConflict(policy);
    policy.isActive = true;
    await slaPoliciesRepository.save(policy);
    return slaPoliciesService.getById(id);
  },

  async deactivate(id: string): Promise<SlaPolicyDetailDto> {
    const policy = await slaPoliciesRepository.findById(id);
    if (!policy) throw AppError.notFound("SLA_POLICY_NOT_FOUND", "SLA policy not found");
    policy.isActive = false;
    await slaPoliciesRepository.save(policy);
    return slaPoliciesService.getById(id);
  },

  async listVersions(policyId: string): Promise<SlaPolicyVersionDto[]> {
    const policy = await slaPoliciesRepository.findById(policyId);
    if (!policy) throw AppError.notFound("SLA_POLICY_NOT_FOUND", "SLA policy not found");
    const versions = await slaPoliciesRepository.listVersions(policyId);
    return Promise.all(versions.map(toVersionDto));
  },

  async createVersion(policyId: string, input: CreateSlaPolicyVersionInput): Promise<SlaPolicyVersionDto> {
    const policy = await slaPoliciesRepository.findById(policyId);
    if (!policy) throw AppError.notFound("SLA_POLICY_NOT_FOUND", "SLA policy not found");

    let businessCalendar: BusinessCalendar | null = null;
    if (input.businessCalendarId) {
      businessCalendar = await AppDataSource.getRepository(BusinessCalendar).findOne({ where: { id: input.businessCalendarId } });
      if (!businessCalendar) throw AppError.badRequest("INVALID_BUSINESS_CALENDAR", "Unknown business calendar id");
    }

    const priorityIds = input.rules.map((r) => r.priorityId);
    if (new Set(priorityIds).size !== priorityIds.length) {
      throw AppError.badRequest("DUPLICATE_PRIORITY_RULE", "Each priority can only have one rule per version");
    }
    const priorities = await prioritiesRepository.repo().findBy(priorityIds.map((id) => ({ id })));
    if (priorities.length !== priorityIds.length) {
      throw AppError.badRequest("INVALID_PRIORITY", "One or more priority ids are unknown");
    }
    const priorityById = new Map(priorities.map((p) => [p.id, p]));

    const versionNumber = await slaPoliciesRepository.nextVersionNumber(policyId);
    const saved = await slaPoliciesRepository.createVersionWithRules(
      policyId,
      {
        versionNumber,
        businessCalendar,
        calculationMode: input.calculationMode,
        isCurrent: true,
        effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : new Date(),
      },
      input.rules.map(
        (r): Partial<SlaPolicyRule> => ({
          priority: priorityById.get(r.priorityId),
          responseTimeMinutes: r.responseTimeMinutes,
          resolutionTimeMinutes: r.resolutionTimeMinutes,
          warningThresholdPercent: r.warningThresholdPercent ?? null,
          criticalThresholdPercent: r.criticalThresholdPercent ?? null,
          warningRemainingMinutes: r.warningRemainingMinutes ?? null,
        }),
      ),
    );
    saved.businessCalendar = businessCalendar;
    return toVersionDto(saved);
  },
};
