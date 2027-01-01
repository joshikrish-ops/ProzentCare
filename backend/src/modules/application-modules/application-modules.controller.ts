import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { applicationModulesService } from "./application-modules.service";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";

export const applicationModulesController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    sendSuccess(res, await applicationModulesService.list(req.params.applicationId, query));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await applicationModulesService.getById(req.params.applicationId, req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    sendSuccess(res, await applicationModulesService.create(req.params.applicationId, req.body, req.user.id), 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    sendSuccess(res, await applicationModulesService.update(req.params.applicationId, req.params.id, req.body, req.user.id));
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await applicationModulesService.remove(req.params.applicationId, req.params.id, req.user.id);
    sendSuccess(res, { message: "Module deleted" });
  }),
};
