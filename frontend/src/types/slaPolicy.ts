/** Mirrors backend/src/modules/sla/sla-policies.types.ts. */

export type SlaCalculationMode = "business_hours" | "24x7";

/** What a dropdown of policies needs. */
export interface SlaPolicyOptionDto {
  id: string;
  name: string;
  isActive: boolean;
}

export interface SlaPolicyDto extends SlaPolicyOptionDto {
  description: string | null;
  customerId: string | null;
  customerName: string | null;
  applicationId: string | null;
  applicationName: string | null;
  ticketTypeId: string | null;
  ticketTypeName: string | null;
  severityId: string | null;
  severityName: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  currentVersionNumber: number | null;
}

export interface SlaPolicyRuleInput {
  priorityId: string;
  responseTimeMinutes: number;
  resolutionTimeMinutes: number;
  warningThresholdPercent?: number;
  criticalThresholdPercent?: number;
  warningRemainingMinutes?: number;
}

export interface SlaPolicyVersionInput {
  businessCalendarId?: string;
  calculationMode: SlaCalculationMode;
  rules: SlaPolicyRuleInput[];
}

export interface SlaPolicyDetailDto extends SlaPolicyDto {
  currentVersion: {
    versionNumber: number;
    businessCalendarId: string | null;
    calculationMode: SlaCalculationMode;
    rules: Array<{
      priorityId: string;
      responseTimeMinutes: number;
      resolutionTimeMinutes: number;
      warningThresholdPercent: number | null;
      criticalThresholdPercent: number | null;
      warningRemainingMinutes: number | null;
    }>;
  } | null;
}

export interface SlaPolicyInput {
  name: string;
  description?: string;
  customerId?: string | null;
  applicationId?: string | null;
  ticketTypeId?: string | null;
  severityId?: string | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}
