import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { applicationsService } from "./applications.service";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";

export const applicationsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    sendSuccess(res, await applicationsService.list(query));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await applicationsService.getById(req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    sendSuccess(res, await applicationsService.create(req.body, req.user.id), 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    sendSuccess(res, await applicationsService.update(req.params.id, req.body, req.user.id));
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    sendSuccess(res, await applicationsService.updateStatus(req.params.id, req.body, req.user.id));
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await applicationsService.remove(req.params.id, req.user.id);
    sendSuccess(res, { message: "Application deleted" });
  }),
};
