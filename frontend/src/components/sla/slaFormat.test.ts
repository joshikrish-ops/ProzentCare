import { describe, expect, it } from "vitest";
import { elapsedPercent, formatDurationMs, isTerminalSlaState } from "./slaFormat";

/**
 * Sprint 23 (SLA UI) — the pure calculation helpers behind `SlaCountdown`/
 * `SlaProgressBar`. DB-less by nature (display-only math over plain
 * dates), so this stays a plain unit test rather than needing the
 * component-level Vitest+RTL setup `Pagination.test.tsx` uses.
 */
describe("formatDurationMs", () => {
  it("formats days/hours/minutes, always non-negative regardless of sign", () => {
    expect(formatDurationMs(-90 * 60000)).toBe("1h 30m");
    expect(formatDurationMs(25 * 60 * 60000)).toBe("1d 1h");
    expect(formatDurationMs(5 * 60000)).toBe("5m");
    expect(formatDurationMs(30_000)).toBe("< 1m");
  });
});

describe("isTerminalSlaState", () => {
  it("treats COMPLETED/BREACHED/CANCELLED as terminal, everything else as not", () => {
    expect(isTerminalSlaState("COMPLETED")).toBe(true);
    expect(isTerminalSlaState("BREACHED")).toBe(true);
    expect(isTerminalSlaState("CANCELLED")).toBe(true);
    expect(isTerminalSlaState("RUNNING")).toBe(false);
    expect(isTerminalSlaState("PAUSED")).toBe(false);
    expect(isTerminalSlaState("NOT_STARTED")).toBe(false);
  });
});

describe("elapsedPercent", () => {
  const now = new Date("2026-06-01T12:00:00.000Z");

  it("returns 0 with no due date or a zero/negative window", () => {
    expect(elapsedPercent(null, 60, now)).toBe(0);
    expect(elapsedPercent("2026-06-01T13:00:00.000Z", 0, now)).toBe(0);
  });

  it("is 50% halfway through a 60-minute window", () => {
    // Due in 30 minutes, out of a 60-minute window -> 50% elapsed.
    expect(elapsedPercent("2026-06-01T12:30:00.000Z", 60, now)).toBeCloseTo(50, 5);
  });

  it("clamps to 100 once past due, and to 0 if due date is still far in the future", () => {
    expect(elapsedPercent("2026-06-01T11:00:00.000Z", 60, now)).toBe(100); // already 60 min overdue
    expect(elapsedPercent("2026-06-01T14:00:00.000Z", 60, now)).toBe(0); // due date further out than the whole window
  });
});
