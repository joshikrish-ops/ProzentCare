import { SlaCalculationMode } from "../../entities/master/SlaPolicyVersion";

export interface SlaPolicyDto {
  id: string;
  name: string;
  description: string | null;
  customerId: string | null;
  customerName: string | null;
  applicationId: string | null;
  applicationName: string | null;
  ticketTypeId: string | null;
  ticketTypeName: string | null;
  severityId: string | null;
  severityName: string | null;
  isActive: boolean;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  /** `undefined` if the policy has never had a version created for it yet — `POST /sla/policies/:id/versions` is required before it can be activated. */
  currentVersionNumber: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SlaPolicyRuleDto {
  id: string;
  priorityId: string;
  priorityCode: string;
  priorityName: string;
  responseTimeMinutes: number;
  resolutionTimeMinutes: number;
  warningThresholdPercent: number | null;
  criticalThresholdPercent: number | null;
  warningRemainingMinutes: number | null;
}

export interface SlaPolicyVersionDto {
  id: string;
  versionNumber: number;
  businessCalendarId: string | null;
  businessCalendarName: string | null;
  calculationMode: SlaCalculationMode;
  isCurrent: boolean;
  effectiveFrom: Date;
  createdAt: Date;
  rules: SlaPolicyRuleDto[];
}

/** `GET /sla/policies/:id` — the list row plus its current version (if any), for the policy detail screen (Sprint 23's UI). */
export interface SlaPolicyDetailDto extends SlaPolicyDto {
  currentVersion: SlaPolicyVersionDto | null;
}

export interface CreateSlaPolicyInput {
  name: string;
  description?: string;
  customerId?: string;
  applicationId?: string;
  ticketTypeId?: string;
  severityId?: string;
  effectiveFrom?: Date;
  effectiveTo?: Date;
}

export interface UpdateSlaPolicyInput {
  name?: string;
  description?: string;
  customerId?: string | null;
  applicationId?: string | null;
  ticketTypeId?: string | null;
  severityId?: string | null;
  effectiveFrom?: Date | null;
  effectiveTo?: Date | null;
}

export interface CreateSlaPolicyRuleInput {
  priorityId: string;
  responseTimeMinutes: number;
  resolutionTimeMinutes: number;
  warningThresholdPercent?: number;
  criticalThresholdPercent?: number;
  warningRemainingMinutes?: number;
}

export interface CreateSlaPolicyVersionInput {
  businessCalendarId?: string;
  calculationMode: SlaCalculationMode;
  effectiveFrom?: string;
  rules: CreateSlaPolicyRuleInput[];
}
