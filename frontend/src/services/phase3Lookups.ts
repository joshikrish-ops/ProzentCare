import { p3, type Choice, type Json } from "./phase3.service";

export interface Lookups {
  customers: Choice[];
  applications: Choice[];
  ticketTypes: Choice[];
  categories: Choice[];
  priorities: Choice[];
  severities: Choice[];
  statuses: Choice[];
  users: Choice[];
  roles: Choice[];
  groups: Choice[];
  calendars: Choice[];
  levels: Choice[];
}

export const EMPTY_LOOKUPS: Lookups = {
  customers: [], applications: [], ticketTypes: [], categories: [], priorities: [], severities: [],
  statuses: [], users: [], roles: [], groups: [], calendars: [], levels: [],
};

/** A list the signed-in user may not read simply comes back empty. */
async function list(url: string, name: (row: Json) => string = (r) => r.name): Promise<Choice[]> {
  try {
    const data = await p3.get<Json>(url, { page: 1, pageSize: 100 });
    const rows: Json[] = Array.isArray(data) ? data : data.items;
    return rows.filter((r) => r.status === undefined || r.status === "active").map((r) => ({ id: r.id, name: name(r) }));
  } catch {
    return [];
  }
}

export async function loadLookups(): Promise<Lookups> {
  const [customers, applications, ticketTypes, categories, priorities, severities, statuses, users, roles, groups, calendars, levels] = await Promise.all([
    list("/customers"),
    list("/applications"),
    list("/config/ticket-types"),
    list("/config/categories"),
    list("/config/priorities"),
    list("/config/severities"),
    list("/config/statuses"),
    list("/users", (u) => `${u.firstName} ${u.lastName}`),
    list("/roles"),
    list("/support-groups"),
    list("/business-calendars"),
    list("/support-levels"),
  ]);
  return { customers, applications, ticketTypes, categories, priorities, severities, statuses, users, roles, groups, calendars, levels };
}
