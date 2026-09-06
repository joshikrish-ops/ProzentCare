import { NextFunction, Request, Response } from "express";

type AsyncRouteHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

/**
 * Wraps an async controller so a rejected promise reaches the centralized
 * error middleware instead of crashing the process. Every controller method
 * in every module goes through this — part of the module template (dev
 * standards: "single AppError" + one place errors are handled).
 */
export function asyncHandler(fn: AsyncRouteHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}
