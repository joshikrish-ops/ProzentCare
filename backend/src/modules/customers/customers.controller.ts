import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { customersService } from "./customers.service";
import { AppError } from "../../utils/AppError";
import { paginationQuerySchema } from "../../utils/pagination";

export const customersController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    const result = await customersService.list(query);
    sendSuccess(res, result);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const customer = await customersService.getById(req.params.id);
    sendSuccess(res, customer);
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const customer = await customersService.create(req.body, req.user.id);
    sendSuccess(res, customer, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const customer = await customersService.update(req.params.id, req.body, req.user.id);
    sendSuccess(res, customer);
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const customer = await customersService.updateStatus(req.params.id, req.body, req.user.id);
    sendSuccess(res, customer);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await customersService.remove(req.params.id, req.user.id);
    sendSuccess(res, { message: "Customer deleted" });
  }),
};
