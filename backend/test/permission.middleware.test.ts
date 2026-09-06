import { requirePermission } from "../src/middleware/permission.middleware";
import { PERMISSIONS } from "../src/constants/permissions";
import { AppError } from "../src/utils/AppError";

function mockReq(permissions: string[]) {
  return { user: { id: "u1", email: "a@b.com", roleId: "r1", roleName: "Test", permissions: new Set(permissions) } } as any;
}

describe("requirePermission (deny-by-default)", () => {
  it("calls next() with no args when the user has the permission", () => {
    const next = jest.fn();
    requirePermission(PERMISSIONS.TICKET_VIEW)(mockReq([PERMISSIONS.TICKET_VIEW]), {} as any, next);
    expect(next).toHaveBeenCalledWith();
  });

  it("calls next(AppError 403) when the permission is missing", () => {
    const next = jest.fn();
    requirePermission(PERMISSIONS.TICKET_ASSIGN)(mockReq([]), {} as any, next);
    const errArg = next.mock.calls[0][0];
    expect(errArg).toBeInstanceOf(AppError);
    expect(errArg.statusCode).toBe(403);
  });

  it("denies by default when req.user is missing entirely (no token verified yet)", () => {
    const next = jest.fn();
    requirePermission(PERMISSIONS.TICKET_VIEW)({} as any, {} as any, next);
    const errArg = next.mock.calls[0][0];
    expect(errArg).toBeInstanceOf(AppError);
    expect(errArg.statusCode).toBe(401);
  });
});
