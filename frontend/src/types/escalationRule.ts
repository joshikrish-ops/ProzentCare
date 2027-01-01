/** Sprint 19/25 (Escalation Rules + Automatic Escalation) — mirrors backend/src/modules/escalation-rules/escalation-rules.types.ts. */

export type EscalationTriggerType = "SLA_WARNING" | "SLA_BREACH" | "BREACH_DURATION" | "MANUAL";

export interface EscalationRuleDto {
  id: string;
  name: string;
  description: string | null;
  slaPolicyId: string | null;
  slaPolicyName: string | null;
  triggerType: EscalationTriggerType;
  breachDurationMinutes: number | null;
  fromSupportLevelId: string | null;
  fromSupportLevelName: string | null;
  targetSupportGroupId: string;
  targetSupportGroupName: string;
  notifyEmails: string | null;
  customerId: string | null;
  applicationId: string | null;
  priorityId: string | null;
  severityId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
