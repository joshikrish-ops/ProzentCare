import { buildDefaultTransitions, SeedStatus } from "../../src/modules/workflow/defaultWorkflow";
import { evaluateCondition } from "../../src/modules/workflow/conditions";
import { pickWorkflow, specificity } from "../../src/modules/workflow/resolver";

const status = (code: string, isResolved = false, isClosed = false): SeedStatus => ({ code, isResolved, isClosed });
const SEEDED = [
  status("NEW"), status("OPEN"), status("ASSIGNED"), status("IN_PROGRESS"), status("RESOLVED", true), status("CLOSED", true, true),
  status("PENDING_CUSTOMER"), status("PENDING_VENDOR"), status("REOPENED"), status("REJECTED", false, true), status("DUPLICATE", false, true), status("CANCELLED", false, true),
];
const find = (list: ReturnType<typeof buildDefaultTransitions>, from: string, to: string) => list.find((t) => t.from === from && t.to === to);

describe("Global Default Workflow (Phase 3 PRD §9.2)", () => {
  const built = buildDefaultTransitions(SEEDED);

  it.each([
    ["NEW", "OPEN"], ["OPEN", "ASSIGNED"], ["ASSIGNED", "IN_PROGRESS"], ["IN_PROGRESS", "RESOLVED"], ["RESOLVED", "CLOSED"],
    ["IN_PROGRESS", "PENDING_CUSTOMER"], ["PENDING_CUSTOMER", "IN_PROGRESS"], ["IN_PROGRESS", "PENDING_VENDOR"], ["PENDING_VENDOR", "IN_PROGRESS"],
    ["RESOLVED", "REOPENED"], ["REOPENED", "ASSIGNED"], ["REOPENED", "IN_PROGRESS"], ["OPEN", "REJECTED"], ["OPEN", "DUPLICATE"], ["OPEN", "CANCELLED"],
    ["CLOSED", "REOPENED"],
  ])("allows %s -> %s", (from, to) => expect(find(built, from, to)).toBeDefined());

  it.each([
    ["NEW", "RESOLVED"], ["NEW", "CLOSED"], ["OPEN", "IN_PROGRESS"], ["ASSIGNED", "RESOLVED"], ["IN_PROGRESS", "CLOSED"],
    ["CLOSED", "OPEN"], ["REOPENED", "CLOSED"], ["OPEN", "OPEN"],
  ])("rejects %s -> %s", (from, to) => expect(find(built, from, to)).toBeUndefined());

  it("keeps administrator-added statuses moving freely", () => {
    const custom = buildDefaultTransitions([...SEEDED, status("AWAITING_QA")]);
    expect(find(custom, "NEW", "AWAITING_QA")).toBeDefined();
    expect(find(custom, "AWAITING_QA", "CLOSED")).toBeDefined();
  });

  it("marks only what the portal already allowed as customer actions", () => {
    expect(built.filter((t) => t.customerAvailable).map((t) => `${t.from}>${t.to}`).sort()).toEqual(
      ["CANCELLED>REOPENED", "CLOSED>REOPENED", "DUPLICATE>REOPENED", "REJECTED>REOPENED", "RESOLVED>CLOSED", "RESOLVED>REOPENED"],
    );
  });
});

describe("workflow selection (§8.2)", () => {
  it("prefers a customer match over every lower selector together", () => {
    const customer = { id: "a", customerId: "c1" };
    const others = { id: "b", applicationId: "app", applicationModuleId: "m", ticketTypeId: "t", categoryId: "k", priorityId: "p", severityId: "s" };
    expect(specificity(customer)).toBeGreaterThan(specificity(others));
    expect(pickWorkflow([others, customer], { customerId: "c1", applicationId: "app", applicationModuleId: "m", ticketTypeId: "t", categoryId: "k", priorityId: "p", severityId: "s" })).toBe(customer);
  });

  it("ignores a workflow whose selector does not match", () => {
    expect(pickWorkflow([{ customerId: "c1" }], { customerId: "c2" })).toBeNull();
  });
});

describe("conditions (§12.3)", () => {
  const facts = { priorityId: "p1", usersAffected: 25, tags: ["billing", "ui"], summary: "Login fails" };
  it("combines typed operators", () => {
    expect(evaluateCondition({ all: [{ field: "usersAffected", operator: "greaterThan", value: 9 }, { field: "summary", operator: "contains", value: "login" }] }, facts)).toBe(true);
    expect(evaluateCondition({ any: [{ field: "priorityId", operator: "in", value: ["p2"] }, { field: "tags", operator: "contains", value: "ui" }] }, facts)).toBe(true);
    expect(evaluateCondition({ field: "missing", operator: "isEmpty" }, facts)).toBe(true);
    expect(evaluateCondition({ field: "usersAffected", operator: "between", value: [30, 40] }, facts)).toBe(false);
  });
});
