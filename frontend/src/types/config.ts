/**
 * Mirrors the five DTOs under backend/src/modules/config/*.module.ts (plus
 * categories.types.ts, which isn't built on the same generic factory but
 * has the same shape from the frontend's point of view).
 */

export interface TicketTypeDto {
  id: string;
  name: string;
  description: string | null;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
}

export interface CategoryDto {
  id: string;
  name: string;
  description: string | null;
  status: "active" | "inactive";
  application: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

/** Priority and Severity share this exact shape — see LeveledReferencePanel.tsx, which renders both from one component. */
export interface LeveledReferenceDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  level: number;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
}

export interface StatusDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isInitial: boolean;
  isResolved: boolean;
  isClosed: boolean;
  /** Sprint 22 — whether a ticket sitting in this status has its SLA clock paused. */
  pausesSla: boolean;
  pausesResponseSla: boolean;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
}
