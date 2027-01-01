import { EscalationTriggerType } from "../../entities/master/EscalationRule";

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
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEscalationRuleInput {
  name: string;
  description?: string;
  slaPolicyId?: string;
  triggerType: EscalationTriggerType;
  breachDurationMinutes?: number;
  fromSupportLevelId?: string;
  targetSupportGroupId: string;
  notifyEmails?: string;
  customerId?: string;
  applicationId?: string;
  priorityId?: string;
  severityId?: string;
}

export interface UpdateEscalationRuleInput {
  name?: string;
  description?: string;
  slaPolicyId?: string | null;
  triggerType?: EscalationTriggerType;
  breachDurationMinutes?: number | null;
  fromSupportLevelId?: string | null;
  targetSupportGroupId?: string;
  notifyEmails?: string | null;
  customerId?: string | null;
  applicationId?: string | null;
  priorityId?: string | null;
  severityId?: string | null;
  isActive?: boolean;
}
