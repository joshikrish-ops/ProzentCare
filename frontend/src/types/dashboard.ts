/** Mirrors backend/src/modules/dashboards/dashboards.types.ts exactly — see that file for the reasoning behind each derived bucket. */

export interface DistributionSlice {
  key: string;
  label: string;
  count: number;
}

export interface TrendPoint {
  date: string;
  count: number;
}

export interface AgingBucket {
  key: "0-1" | "1-3" | "3-7" | "7-14" | "14+";
  label: string;
  count: number;
}

export interface TicketKpis {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
  reopened: number;
}

/** Sprint 26 (Dashboards) — see backend dashboards.types.ts's own doc comment for the compliance-rate formula and why `null` isn't `0`. */
export interface SlaDashboardKpis {
  responseCompliancePercent: number | null;
  resolutionCompliancePercent: number | null;
  breached: number;
  atRisk: number;
  responseBreached: number;
  resolutionBreached: number;
  completed: number;
  averageResponseMinutes: number | null;
  averageResolutionMinutes: number | null;
}

export interface CustomerDashboardDto {
  kpis: TicketKpis;
  byStatus: DistributionSlice[];
  byPriority: DistributionSlice[];
  bySeverity: DistributionSlice[];
  byApplication: DistributionSlice[];
  trend: TrendPoint[];
  sla: SlaDashboardKpis;
  slaBreachTrend: TrendPoint[];
  escalatedTickets: number;
  escalationTrend: TrendPoint[];
  escalationsByTriggerType: DistributionSlice[];
}

export interface SupportDashboardKpis extends TicketKpis {
  unassigned: number;
  myTickets: number;
  critical: number;
  highPriority: number;
}

export interface SupportDashboardDto {
  kpis: SupportDashboardKpis;
  byPriority: DistributionSlice[];
  bySeverity: DistributionSlice[];
  byApplication: DistributionSlice[];
  engineerWorkload: DistributionSlice[];
  aging: AgingBucket[];
  trend: TrendPoint[];
  sla: SlaDashboardKpis;
  slaBreachTrend: TrendPoint[];
  escalatedTickets: number;
  escalationTrend: TrendPoint[];
  bySupportLevel: DistributionSlice[];
}

export interface AdminDashboardDto {
  customers: number;
  users: number;
  applications: number;
  openTickets: number;
  closedTickets: number;
  activeSupportUsers: number;
  sla: SlaDashboardKpis;
  escalatedTickets: number;
  bySupportLevel: DistributionSlice[];
}

export interface CustomerDashboardFilterParams {
  applicationId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  createdFrom?: string;
  createdTo?: string;
}

export interface SupportDashboardFilterParams {
  customerId?: string;
  applicationId?: string;
  createdFrom?: string;
  createdTo?: string;
}
