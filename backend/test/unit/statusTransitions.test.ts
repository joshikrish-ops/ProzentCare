import { isTransitionAllowed } from "../../src/modules/tickets/statusTransitions";

describe("PRD §66 status transitions", () => {
  it.each([
    ["NEW", "OPEN"], ["OPEN", "ASSIGNED"], ["ASSIGNED", "IN_PROGRESS"], ["IN_PROGRESS", "RESOLVED"], ["RESOLVED", "CLOSED"],
    ["IN_PROGRESS", "PENDING_CUSTOMER"], ["PENDING_CUSTOMER", "IN_PROGRESS"], ["IN_PROGRESS", "PENDING_VENDOR"], ["PENDING_VENDOR", "IN_PROGRESS"],
    ["RESOLVED", "REOPENED"], ["REOPENED", "ASSIGNED"], ["REOPENED", "IN_PROGRESS"], ["OPEN", "REJECTED"], ["OPEN", "DUPLICATE"], ["OPEN", "CANCELLED"],
    ["CLOSED", "REOPENED"],
  ])("allows %s -> %s", (from, to) => expect(isTransitionAllowed(from, to)).toBe(true));

  it.each([
    ["NEW", "RESOLVED"], ["NEW", "CLOSED"], ["OPEN", "IN_PROGRESS"], ["ASSIGNED", "RESOLVED"], ["IN_PROGRESS", "CLOSED"],
    ["CLOSED", "OPEN"], ["REOPENED", "CLOSED"], ["OPEN", "OPEN"],
  ])("rejects %s -> %s", (from, to) => expect(isTransitionAllowed(from, to)).toBe(false));

  it("does not restrict administrator-defined statuses", () => {
    expect(isTransitionAllowed("NEW", "AWAITING_QA")).toBe(true);
    expect(isTransitionAllowed("AWAITING_QA", "CLOSED")).toBe(true);
  });
});
