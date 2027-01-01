import { NextFunction, Request, Response } from "express";
import { AnyZodObject } from "zod";

/**
 * PRD §17: "validate mandatory fields on both frontend and backend." This
 * is the backend half — every module's `*.validation.ts` exports a Zod
 * schema and wires it in via this middleware, so validation failures reach
 * the client through the same error envelope as everything else (see
 * error.middleware.ts's ZodError branch).
 */
export function validate(schema: AnyZodObject) {
  const middleware = (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.parse({ body: req.body, query: req.query, params: req.params });
    req.body = result.body ?? req.body;
    next();
  };
  return Object.assign(middleware, { openapi: { schema } });
}
