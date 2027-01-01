import { Request, Response, Router } from "express";
import { EntityTarget, ObjectLiteral } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { AppError } from "../../utils/AppError";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { buildPaginatedResult, PaginatedResult, paginationQuerySchema, PaginationQuery } from "../../utils/pagination";
import { SeedTombstone } from "../../entities/master/SeedTombstone";
import { tombstoneSeed } from "../../utils/seed";
import { logger } from "../../config/logger";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import { PermissionCode } from "../../constants/permissions";
import { AnyZodObject } from "zod";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

/**
 * A generic CRUD module for PRD §26.5's five configurable reference-data
 * tables (Ticket Types, Categories, Priorities, Severities, Statuses) —
 * the development plan's Sprint 4 note calls these "structurally
 * near-identical" and suggests "one generic 'reference data' CRUD module/
 * service driven by a table-config map, rather than five hand-built
 * modules." This factory is that map: each table still gets its own
 * entity/migration (their columns genuinely differ — `level`, `code`,
 * `is_initial`/`is_resolved`/`is_closed` aren't shared), but list/get/
 * create/update/delete, pagination, search, sorting, uniqueness-checking,
 * and seed-tombstoning are written once here instead of five times.
 *
 * What's still per-table, on purpose, at the call site
 * (`ticketTypes.module.ts` etc.): the entity class, its Zod validation
 * schemas (field shapes genuinely differ), and its DTO mapping (so a
 * caller only ever gets back the fields that table actually has).
 */

interface ReferenceEntityBase extends ObjectLiteral {
  id: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReferenceDataConfig<TEntity extends ReferenceEntityBase> {
  entity: EntityTarget<TEntity>;
  /** Human label used in error messages, e.g. "Ticket type". */
  label: string;
  /** e.g. "TICKET_TYPE" -> "TICKET_TYPE_NOT_FOUND" / "TICKET_TYPE_EXISTS". */
  errorPrefix: string;
  /** The seed-tombstone `entityType`, e.g. "ticket_type" — see SeedTombstone.ts. */
  tombstoneType: string;
  /** Entity property names (== DB column names for every field these tables use) allowed in `sortBy`. */
  allowedSortColumns: string[];
  /** Entity property names to search against with a case-insensitive LOWER() match. */
  searchColumns: string[];
  /** Which field must be unique — checked in application code before create, and used as the tombstone key. */
  uniqueField: "name" | "code";
}

export function createReferenceDataModule<TEntity extends ReferenceEntityBase, TDto>(
  config: ReferenceDataConfig<TEntity>,
  toDto: (entity: TEntity) => TDto,
) {
  const alias = "ref";
  const repo = () => AppDataSource.getRepository(config.entity);

  const repository = {
    repo,

    /** See users.repository.ts for why raw WHERE fragments need real column names while `.orderBy()` needs the property name — both happen to be the same string for every field these tables use. */
    async list(query: PaginationQuery) {
      const sortBy = config.allowedSortColumns.includes(query.sortBy ?? "") ? query.sortBy! : "createdAt";
      const qb = repo().createQueryBuilder(alias);

      if (query.search && config.searchColumns.length > 0) {
        const clause = config.searchColumns.map((c) => `LOWER(${alias}.${c}) LIKE LOWER(:search)`).join(" OR ");
        qb.andWhere(`(${clause})`, { search: `%${query.search}%` });
      }

      qb.orderBy(`${alias}.${sortBy}`, query.sortDir)
        .skip((query.page - 1) * query.pageSize)
        .take(query.pageSize);

      const [items, total] = await qb.getManyAndCount();
      return { items, total };
    },

    // These two `where` clauses are built from a config-driven field name
    // (`config.uniqueField`, "name" or "code") rather than a literal
    // property, which is exactly the shape TypeORM's `FindOptionsWhere<T>`
    // can't express statically — the `as never` cast is deliberate and
    // scoped to this one generic factory, not a pattern used anywhere else
    // in the codebase (every other module's `where` clause names a real,
    // typo-checked property).
    findById(id: string) {
      return repo().findOne({ where: { id } as never });
    },

    findByUniqueField(value: string) {
      return repo().findOne({ where: { [config.uniqueField]: value } as never });
    },

    save(entity: TEntity) {
      return repo().save(entity);
    },

    async remove(entity: TEntity) {
      await repo().remove(entity);
    },
  };

  const service = {
    async list(query: PaginationQuery): Promise<PaginatedResult<TDto>> {
      const { items, total } = await repository.list(query);
      return buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize);
    },

    async getById(id: string): Promise<TDto> {
      const entity = await repository.findById(id);
      if (!entity) throw AppError.notFound(`${config.errorPrefix}_NOT_FOUND`, `${config.label} not found`);
      return toDto(entity);
    },

    async create(input: Partial<TEntity>, actorId: string): Promise<TDto> {
      const uniqueValue = input[config.uniqueField] as unknown as string;
      const existing = await repository.findByUniqueField(uniqueValue);
      if (existing) {
        throw AppError.conflict(
          `${config.errorPrefix}_EXISTS`,
          `A ${config.label.toLowerCase()} with this ${config.uniqueField} already exists`,
        );
      }
      const entity = repo().create({ ...input, status: "active" } as unknown as TEntity);
      const saved = await repository.save(entity);
      logger.info(`${config.label} created`, { id: saved.id, actorId });
      return toDto(saved);
    },

    async update(id: string, input: Partial<TEntity>, actorId: string): Promise<TDto> {
      const entity = await repository.findById(id);
      if (!entity) throw AppError.notFound(`${config.errorPrefix}_NOT_FOUND`, `${config.label} not found`);

      const nextUniqueValue = input[config.uniqueField] as unknown as string | undefined;
      if (nextUniqueValue !== undefined && nextUniqueValue !== (entity[config.uniqueField] as unknown as string)) {
        const existing = await repository.findByUniqueField(nextUniqueValue);
        if (existing && existing.id !== id) {
          throw AppError.conflict(
            `${config.errorPrefix}_EXISTS`,
            `A ${config.label.toLowerCase()} with this ${config.uniqueField} already exists`,
          );
        }
      }

      Object.assign(entity, input);
      const saved = await repository.save(entity);
      logger.info(`${config.label} updated`, { id, actorId });
      return toDto(saved);
    },

    async remove(id: string, actorId: string): Promise<void> {
      const entity = await repository.findById(id);
      if (!entity) throw AppError.notFound(`${config.errorPrefix}_NOT_FOUND`, `${config.label} not found`);

      const key = entity[config.uniqueField] as unknown as string;
      await repository.remove(entity);

      // Mirrors seedRolesAndPermissions' role/permission tombstoning
      // (utils/seed.ts): if this row came from the initial seed (Defect,
      // P1 Critical, New, ...) and an admin deletes it, a later re-run of
      // the seed script must not silently bring it back.
      const tombstoneRepo = AppDataSource.getRepository(SeedTombstone);
      await tombstoneSeed(tombstoneRepo, config.tombstoneType, key, actorId);

      logger.info(`${config.label} deleted`, { id, actorId });
    },
  };

  const controller = {
    list: asyncHandler(async (req: Request, res: Response) => {
      const query = paginationQuerySchema.parse(req.query);
      sendSuccess(res, await service.list(query));
    }),
    getById: asyncHandler(async (req: Request, res: Response) => {
      sendSuccess(res, await service.getById(req.params.id));
    }),
    // PRD §33's "Configuration changes" — this one factory backs four of
    // the PRD §26.5 five reference tables (Ticket Types, Priorities,
    // Severities, Statuses; Categories is its own bespoke module, audited
    // separately in categories.controller.ts), so wiring it once here
    // covers all four rather than repeating the same three call sites per
    // table.
    create: asyncHandler(async (req: Request, res: Response) => {
      if (!req.user) throw AppError.unauthorized();
      const dto = await service.create(req.body, req.user.id);
      await auditLogService.record({
        actor: auditActorFrom(req),
        action: AUDIT_ACTIONS.CONFIG_CREATED,
        entityType: config.label,
        entityId: (dto as { id: string }).id,
        newValue: dto,
        context: auditContextFrom(req),
      });
      sendSuccess(res, dto, 201);
    }),
    update: asyncHandler(async (req: Request, res: Response) => {
      if (!req.user) throw AppError.unauthorized();
      const dto = await service.update(req.params.id, req.body, req.user.id);
      await auditLogService.record({
        actor: auditActorFrom(req),
        action: AUDIT_ACTIONS.CONFIG_UPDATED,
        entityType: config.label,
        entityId: (dto as { id: string }).id,
        newValue: dto,
        context: auditContextFrom(req),
      });
      sendSuccess(res, dto);
    }),
    remove: asyncHandler(async (req: Request, res: Response) => {
      if (!req.user) throw AppError.unauthorized();
      await service.remove(req.params.id, req.user.id);
      await auditLogService.record({
        actor: auditActorFrom(req),
        action: AUDIT_ACTIONS.CONFIG_DELETED,
        entityType: config.label,
        entityId: req.params.id,
        context: auditContextFrom(req),
      });
      sendSuccess(res, { message: `${config.label} deleted` });
    }),
  };

  function routes(opts: {
    createSchema: AnyZodObject;
    updateSchema: AnyZodObject;
    permissions: { view: PermissionCode; create: PermissionCode; update: PermissionCode; remove: PermissionCode };
  }) {
    const router = Router();
    router.use(authenticate);
    router.get("/", requirePermission(opts.permissions.view), controller.list);
    router.get("/:id", requirePermission(opts.permissions.view), controller.getById);
    router.post("/", requirePermission(opts.permissions.create), validate(opts.createSchema), controller.create);
    router.put("/:id", requirePermission(opts.permissions.update), validate(opts.updateSchema), controller.update);
    router.delete("/:id", requirePermission(opts.permissions.remove), controller.remove);
    return router;
  }

  return { repository, service, controller, routes };
}
