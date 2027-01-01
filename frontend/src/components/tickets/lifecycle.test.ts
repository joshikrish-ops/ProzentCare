import { describe, expect, it } from "vitest";
import { availableStatuses, transitionKind } from "./lifecycle";

const status = (code: string, isResolved = false, isClosed = false) => ({ id: code, code, name: code, isInitial: code === "NEW", isResolved, isClosed });
const inProgress = status("IN_PROGRESS");
const resolved = status("RESOLVED", true);
const closed = status("CLOSED", true, true);
const rejected = status("REJECTED", false, true);
const reopened = status("REOPENED");
const all = [inProgress, resolved, closed, rejected, reopened];
const everything = { canUpdate: true, canResolve: true, canClose: true, canReopen: true };

describe("transitionKind", () => {
  it("classifies each kind of change", () => {
    expect(transitionKind(inProgress, resolved)).toBe("resolve");
    expect(transitionKind(resolved, closed)).toBe("close");
    expect(transitionKind(inProgress, rejected)).toBe("reject");
    expect(transitionKind(closed, reopened)).toBe("reopen");
    expect(transitionKind(reopened, inProgress)).toBe("move");
  });
});

describe("availableStatuses", () => {
  it("offers only server-allowed targets", () => {
    expect(availableStatuses(all, "IN_PROGRESS", ["RESOLVED"], everything)).toEqual([resolved]);
  });
  it("hides targets the user lacks the permission for", () => {
    expect(availableStatuses(all, "IN_PROGRESS", ["RESOLVED"], { ...everything, canResolve: false })).toEqual([]);
  });
});
