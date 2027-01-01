import type { StatusOptionDto } from "../../types/supportTicket";

export type TransitionKind = "resolve" | "close" | "reject" | "reopen" | "move";

/** Mirrors backend `changeStatus`: what kind of change moving from `current` to `target` is. */
export function transitionKind(current: StatusOptionDto, target: StatusOptionDto): TransitionKind {
  if (target.isClosed && !current.isClosed) return target.isResolved ? "close" : "reject";
  if (target.isResolved && !current.isResolved && !target.isClosed) return "resolve";
  if ((current.isResolved || current.isClosed) && !target.isResolved && !target.isClosed) return "reopen";
  return "move";
}

export interface StatusPermissions {
  canUpdate: boolean;
  canResolve: boolean;
  canClose: boolean;
  canReopen: boolean;
}

/** PRD §66 — only the transitions the server allows *and* this user has the permission for. */
export function availableStatuses(
  statuses: StatusOptionDto[],
  currentStatusId: string,
  allowedStatusIds: string[],
  perms: StatusPermissions,
): StatusOptionDto[] {
  const current = statuses.find((s) => s.id === currentStatusId);
  if (!current) return [];
  const permitted: Record<TransitionKind, boolean> = {
    resolve: perms.canResolve,
    close: perms.canClose,
    reject: perms.canClose,
    reopen: perms.canReopen,
    move: perms.canUpdate,
  };
  return statuses.filter((s) => allowedStatusIds.includes(s.id) && permitted[transitionKind(current, s)]);
}
