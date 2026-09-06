import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { usersService } from "./users.service";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";

export const usersController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    const result = await usersService.list(query);
    sendSuccess(res, result);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const user = await usersService.getById(req.params.id);
    sendSuccess(res, user);
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const user = await usersService.create(req.body, req.user.id);
    sendSuccess(res, user, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const user = await usersService.update(req.params.id, req.body, req.user.id);
    sendSuccess(res, user);
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const user = await usersService.updateStatus(req.params.id, req.body, req.user.id);
    sendSuccess(res, user);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await usersService.remove(req.params.id, req.user.id);
    sendSuccess(res, { message: "User deleted" });
  }),
};
