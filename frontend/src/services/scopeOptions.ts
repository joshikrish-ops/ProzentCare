import { applicationsService } from "./applications.service";
import { customersService } from "./customers.service";
import { supportTicketsService } from "./supportTickets.service";

export interface Option {
  id: string;
  name: string;
}

export interface ScopeOptions {
  customers: Option[];
  applications: Option[];
  ticketTypes: Option[];
  priorities: Option[];
  severities: Option[];
}

export const EMPTY_SCOPE_OPTIONS: ScopeOptions = { customers: [], applications: [], ticketTypes: [], priorities: [], severities: [] };

/** The dimensions an escalation rule can be narrowed by. */
export const SCOPE_FIELDS = [
  { key: "customerId", label: "Customer", options: "customers" },
  { key: "applicationId", label: "Application", options: "applications" },
  { key: "priorityId", label: "Priority", options: "priorities" },
  { key: "severityId", label: "Severity", options: "severities" },
] as const;

/** Everything SLA policies and escalation rules can be scoped to. A list the user may not read comes back empty. */
export async function loadScopeOptions(): Promise<ScopeOptions> {
  const page = { page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" as const };
  const [customers, applications, form] = await Promise.all([
    customersService.list(page).then((r) => r.items).catch(() => []),
    applicationsService.list(page).then((r) => r.items).catch(() => []),
    supportTicketsService.getFormOptions().catch(() => null),
  ]);
  return {
    customers,
    applications,
    ticketTypes: form?.ticketTypes ?? [],
    priorities: form?.priorities ?? [],
    severities: form?.severities ?? [],
  };
}
