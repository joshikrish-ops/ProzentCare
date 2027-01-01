/** e.g. "TICKET_VIEW" / "ticket" / "view" — mirrors `entities/master/Permission.ts` field-for-field so the frontend can group the catalog by `module` without a second lookup. */
export interface PermissionDto {
  id: string;
  name: string;
  description: string | null;
  module: string;
  action: string;
}

/** The row shape for the Role & Permission Management list — `permissionCount`/`userCount` are summaries a list view needs without fetching every role's full detail. */
export interface RoleDto {
  id: string;
  name: string;
  description: string | null;
  status: "active" | "inactive";
  /** See `entities/master/Role.ts`'s doc comment: blocks renaming/deleting this role in the UI (and, for "Super Administrator" specifically, also blocks editing its permissions — see `roles.service.ts`). */
  isSystem: boolean;
  permissionCount: number;
  /** How many master `User` rows currently have this role — surfaced so the UI can explain *why* a delete is blocked before the user even tries (the same "clean AppError, not a raw FK error" reasoning `applications.service.ts`'s `countModules` follows). */
  userCount: number;
  createdAt: Date;
  updatedAt: Date;
}

/** `GET /roles/:id` — the list row plus the actual set of granted permission ids, for the edit screen's checkbox grid. */
export interface RoleDetailDto extends RoleDto {
  permissionIds: string[];
}

export interface CreateRoleInput {
  name: string;
  description?: string;
  /** Optional — a role can be created bare and have permissions granted afterward via `PUT /roles/:id/permissions`. */
  permissionIds?: string[];
}

/** Deliberately narrower than `CreateRoleInput` — renaming/describing a role is a different, lower-stakes action than changing what it's allowed to do, so it's split into its own endpoint the same way `updateStatus` is split from `update` for Applications. */
export interface UpdateRoleInput {
  name?: string;
  description?: string;
}

export interface UpdateRolePermissionsInput {
  /** The full desired set, not a delta — the caller sends every permission id the role should end up with, and the service diffs it against what's currently granted (add the missing ones, revoke the rest). */
  permissionIds: string[];
}
