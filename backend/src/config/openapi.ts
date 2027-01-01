/**
 * PRD §79 — builds the OpenAPI document from the routes actually registered,
 * so an endpoint cannot be added without appearing here. Authentication,
 * permissions and request bodies are read from the middleware on each route.
 * Hand-written `@openapi` comments (config/swagger.ts) override the generated
 * entry for the same method and path.
 *
 * Success responses are documented as the standard envelope; the shape of
 * `data` per endpoint is not generated.
 */
import type { Router } from "express";
import { z, ZodTypeAny } from "zod";
import { paginationQuerySchema } from "../utils/pagination";
import { ticketListFilterSchema } from "../modules/tickets/tickets.validation";
import { supportQueueFilterSchema } from "../modules/support-tickets/support-tickets.validation";

type Json = Record<string, unknown>;
interface RouteMeta {
  auth?: "vendor" | "customer";
  permissions?: { codes: string[]; mode: "all" | "any" };
  body?: ZodTypeAny;
}
interface Layer {
  name: string;
  regexp: RegExp & { fast_slash?: boolean };
  keys: { name: string }[];
  route?: { path: string; methods: Record<string, boolean>; stack: { handle: Handle }[] };
  handle: Handle;
}
type Handle = ((...args: never[]) => unknown) & { stack?: Layer[]; openapi?: { auth?: RouteMeta["auth"]; permissions?: RouteMeta["permissions"]; schema?: ZodTypeAny } };

export interface DiscoveredRoute extends RouteMeta {
  method: string;
  path: string;
}

/** Filters parsed inside controllers (not by `validate()`), so they are listed here. */
const QUERY_SCHEMAS: Record<string, ZodTypeAny[]> = {
  "/tickets": [paginationQuerySchema, ticketListFilterSchema],
  "/support/tickets": [paginationQuerySchema, supportQueueFilterSchema],
};

function mountPath(layer: Layer): string {
  if (layer.regexp.fast_slash) return "";
  let next = 0;
  return layer.regexp.source
    .replace(/^\^/, "")
    .replace("\\/?(?=\\/|$)", "")
    .replace(/\(\?:\\\/\(\[\^\\?\/\]\+\?\)\)/g, () => `/:${layer.keys[next++]?.name ?? "param"}`)
    .replace(/\\\//g, "/");
}

function metaFrom(handles: Handle[], base: RouteMeta): RouteMeta {
  const meta = { ...base };
  for (const handle of handles) {
    if (handle.openapi?.auth) meta.auth = handle.openapi.auth;
    if (handle.openapi?.permissions) meta.permissions = handle.openapi.permissions;
    if (handle.openapi?.schema) meta.body = handle.openapi.schema;
  }
  return meta;
}

export function discoverRoutes(router: Router, prefix = "", inherited: RouteMeta = {}): DiscoveredRoute[] {
  const found: DiscoveredRoute[] = [];
  let shared = inherited;
  for (const layer of (router as unknown as { stack: Layer[] }).stack) {
    if (layer.route) {
      const meta = metaFrom(layer.route.stack.map((s) => s.handle), shared);
      const path = `${prefix}${layer.route.path === "/" ? "" : layer.route.path}` || "/";
      for (const method of Object.keys(layer.route.methods)) found.push({ ...meta, method, path });
    } else if (layer.handle.stack) {
      found.push(...discoverRoutes(layer.handle as unknown as Router, `${prefix}${mountPath(layer)}`, shared));
    } else {
      // `router.use(authenticate)` applies to every route registered after it.
      shared = metaFrom([layer.handle], shared);
    }
  }
  return found;
}

/** Covers the zod features the validation schemas use. */
export function zodToJsonSchema(schema: ZodTypeAny): Json {
  const def = schema._def;
  switch (def.typeName as z.ZodFirstPartyTypeKind) {
    case z.ZodFirstPartyTypeKind.ZodObject: {
      const shape = (schema as z.AnyZodObject).shape as Record<string, ZodTypeAny>;
      const required = Object.keys(shape).filter((k) => !shape[k].isOptional());
      return {
        type: "object",
        properties: Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, zodToJsonSchema(v)])),
        ...(required.length ? { required } : {}),
      };
    }
    case z.ZodFirstPartyTypeKind.ZodString: {
      const out: Json = { type: "string" };
      for (const check of def.checks) {
        if (check.kind === "min") out.minLength = check.value;
        if (check.kind === "max") out.maxLength = check.value;
        if (check.kind === "uuid" || check.kind === "email") out.format = check.kind;
        if (check.kind === "regex") out.pattern = check.regex.source;
      }
      return out;
    }
    case z.ZodFirstPartyTypeKind.ZodNumber:
      return { type: def.checks.some((c: { kind: string }) => c.kind === "int") ? "integer" : "number" };
    case z.ZodFirstPartyTypeKind.ZodBoolean:
      return { type: "boolean" };
    case z.ZodFirstPartyTypeKind.ZodDate:
      return { type: "string", format: "date-time" };
    case z.ZodFirstPartyTypeKind.ZodEnum:
      return { type: "string", enum: def.values };
    case z.ZodFirstPartyTypeKind.ZodNativeEnum:
      return { type: "string", enum: Object.values(def.values) };
    case z.ZodFirstPartyTypeKind.ZodLiteral:
      return { type: typeof def.value, enum: [def.value] };
    case z.ZodFirstPartyTypeKind.ZodArray:
      return { type: "array", items: zodToJsonSchema(def.type) };
    case z.ZodFirstPartyTypeKind.ZodNullable:
      return { ...zodToJsonSchema(def.innerType), nullable: true };
    case z.ZodFirstPartyTypeKind.ZodOptional:
    case z.ZodFirstPartyTypeKind.ZodDefault:
      return zodToJsonSchema(def.innerType);
    case z.ZodFirstPartyTypeKind.ZodEffects:
      return zodToJsonSchema(def.schema);
    case z.ZodFirstPartyTypeKind.ZodPipeline:
      return zodToJsonSchema(def.in);
    // `x.optional().or(z.literal(""))` — document the meaningful first option.
    case z.ZodFirstPartyTypeKind.ZodUnion:
      return zodToJsonSchema(def.options[0]);
    default:
      return {};
  }
}

function exampleFor(schema: Json): unknown {
  if (Array.isArray(schema.enum)) return schema.enum[0];
  if (schema.type === "object") {
    return Object.fromEntries(Object.entries((schema.properties ?? {}) as Record<string, Json>).map(([k, v]) => [k, exampleFor(v)]));
  }
  if (schema.type === "array") return [exampleFor((schema.items ?? {}) as Json)];
  if (schema.type === "integer" || schema.type === "number") return 1;
  if (schema.type === "boolean") return true;
  if (schema.format === "uuid") return "3f2b6c1e-8d4a-4b7a-9c1e-2a5d7f9b0c11";
  if (schema.format === "email") return "user@example.com";
  if (schema.format === "date-time") return "2027-01-01T00:00:00Z";
  if (schema.pattern) return "2027-01-31";
  return "string";
}

const errorResponse = (description: string, code: string, category: string): Json => ({
  description,
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/Error" },
      example: { success: false, error: { code, category, message: description } },
    },
  },
});

export function buildPaths(router: Router): Record<string, Record<string, Json>> {
  const paths: Record<string, Record<string, Json>> = {};
  for (const route of discoverRoutes(router)) {
    const url = route.path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
    const parameters: Json[] = [...route.path.matchAll(/:([A-Za-z0-9_]+)/g)].map((m) => ({
      in: "path", name: m[1], required: true, schema: { type: "string" },
    }));
    if (route.method === "get") {
      for (const schema of QUERY_SCHEMAS[route.path] ?? []) {
        const json = zodToJsonSchema(schema);
        for (const [name, property] of Object.entries((json.properties ?? {}) as Record<string, Json>)) {
          parameters.push({ in: "query", name, required: false, schema: property });
        }
      }
    }

    const bodyShape = route.body && (route.body as z.AnyZodObject).shape?.body;
    const body = bodyShape ? zodToJsonSchema(bodyShape) : undefined;
    const multipart = /attachments$/.test(route.path) || (route.method === "post" && /^\/(tickets|support\/tickets\/:customerId)$/.test(route.path));

    const permissionText = route.permissions
      ? `Required permission: ${route.permissions.codes.join(route.permissions.mode === "any" ? " or " : " and ")}.`
      : route.auth ? "No specific permission beyond signing in." : "Public endpoint.";

    paths[url] ??= {};
    paths[url][route.method] = {
      tags: [route.path.split("/")[1] || "root"],
      summary: `${route.method.toUpperCase()} ${url}`,
      description: `${route.auth ? `Authentication: ${route.auth} access token. ` : ""}${permissionText}`,
      security: route.auth ? [{ bearerAuth: [] }] : [],
      ...(parameters.length ? { parameters } : {}),
      ...(body || multipart
        ? {
            requestBody: {
              required: true,
              content: {
                [multipart ? "multipart/form-data" : "application/json"]: {
                  schema: body ?? { type: "object", properties: { attachments: { type: "array", items: { type: "string", format: "binary" } } } },
                  ...(body ? { example: exampleFor(body) } : {}),
                },
              },
            },
          }
        : {}),
      responses: {
        "200": {
          description: "Success (creation endpoints return 201)",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Success" }, example: { success: true, data: {} } } },
        },
        "400": errorResponse("Request validation failed", "VALIDATION_ERROR", "VALIDATION_ERROR"),
        ...(route.auth ? { "401": errorResponse("Authentication required", "UNAUTHORIZED", "AUTHENTICATION_ERROR") } : {}),
        ...(route.permissions ? { "403": errorResponse("Missing required permission", "FORBIDDEN", "AUTHORIZATION_ERROR") } : {}),
        ...(route.path.includes(":") ? { "404": errorResponse("Record not found", "NOT_FOUND", "NOT_FOUND") } : {}),
        "429": errorResponse("Too many requests", "RATE_LIMITED", "RATE_LIMITED"),
        "500": errorResponse("An unexpected error occurred", "INTERNAL_ERROR", "INTERNAL_ERROR"),
      },
    };
  }
  return paths;
}
