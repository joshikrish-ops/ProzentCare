import { AppError } from "../../utils/AppError";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { applicationsRepository } from "./applications.repository";
import { usersRepository } from "../users/users.repository";
import { ApplicationDto, CreateApplicationInput, UpdateApplicationInput, UpdateApplicationStatusInput } from "./applications.types";
import { Application } from "../../entities/master/Application";
import { logger } from "../../config/logger";

function toDto(application: Application, createdByName: string | null = null): ApplicationDto {
  return {
    id: application.id,
    name: application.name,
    code: application.code,
    description: application.description ?? null,
    version: application.version ?? null,
    logo: application.logo ?? null,
    owner: application.owner ?? null,
    status: application.status,
    createdBy: application.createdBy ?? null,
    createdByName,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
  };
}

/** Round-2 gap-fix (Tier 3 #6) — one batch lookup for a page of applications instead of resolving each creator's name with its own query. */
async function resolveCreatorNames(applications: Application[]): Promise<Map<string, string>> {
  const ids = [...new Set(applications.map((a) => a.createdBy).filter((id): id is string => Boolean(id)))];
  const users = await usersRepository.findByIds(ids);
  return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
}

/** Single-application counterpart to `resolveCreatorNames` — used wherever only one row's DTO is being built (create/update/getById), so those don't need the list's batch machinery. */
async function resolveCreatorName(application: Application): Promise<string | null> {
  if (!application.createdBy) return null;
  const creator = await usersRepository.findById(application.createdBy);
  return creator ? `${creator.firstName} ${creator.lastName}` : null;
}

export const applicationsService = {
  async list(query: PaginationQuery): Promise<PaginatedResult<ApplicationDto>> {
    const { items, total } = await applicationsRepository.list(query);
    const names = await resolveCreatorNames(items);
    return buildPaginatedResult(
      items.map((a) => toDto(a, a.createdBy ? (names.get(a.createdBy) ?? null) : null)),
      total,
      query.page,
      query.pageSize,
    );
  },

  async getById(id: string): Promise<ApplicationDto> {
    const application = await applicationsRepository.findById(id);
    if (!application) throw AppError.notFound("APPLICATION_NOT_FOUND", "Application not found");
    return toDto(application, await resolveCreatorName(application));
  },

  async create(input: CreateApplicationInput, actorId: string): Promise<ApplicationDto> {
    const existing = await applicationsRepository.findByCode(input.code);
    if (existing) throw AppError.conflict("APPLICATION_EXISTS", "An application with this code already exists");

    const application = applicationsRepository.repo().create({
      name: input.name,
      code: input.code,
      description: input.description ?? null,
      version: input.version ?? null,
      logo: input.logo ?? null,
      owner: input.owner ?? null,
      status: "active",
      createdBy: actorId,
    });
    const saved = await applicationsRepository.save(application);
    logger.info("Application created", { id: saved.id, actorId });
    return toDto(saved, await resolveCreatorName(saved));
  },

  async update(id: string, input: UpdateApplicationInput, actorId: string): Promise<ApplicationDto> {
    const application = await applicationsRepository.findById(id);
    if (!application) throw AppError.notFound("APPLICATION_NOT_FOUND", "Application not found");

    if (input.code !== undefined && input.code !== application.code) {
      const existing = await applicationsRepository.findByCode(input.code);
      if (existing) throw AppError.conflict("APPLICATION_EXISTS", "An application with this code already exists");
    }

    if (input.name !== undefined) application.name = input.name;
    if (input.code !== undefined) application.code = input.code;
    if (input.description !== undefined) application.description = input.description;
    if (input.version !== undefined) application.version = input.version;
    if (input.logo !== undefined) application.logo = input.logo;
    if (input.owner !== undefined) application.owner = input.owner;

    const saved = await applicationsRepository.save(application);
    logger.info("Application updated", { id, actorId });
    return toDto(saved, await resolveCreatorName(saved));
  },

  async updateStatus(id: string, input: UpdateApplicationStatusInput, actorId: string): Promise<ApplicationDto> {
    const application = await applicationsRepository.findById(id);
    if (!application) throw AppError.notFound("APPLICATION_NOT_FOUND", "Application not found");
    application.status = input.status;
    const saved = await applicationsRepository.save(application);
    logger.info("Application status changed", { id, status: input.status, actorId });
    return toDto(saved, await resolveCreatorName(saved));
  },

  async remove(id: string, actorId: string): Promise<void> {
    const application = await applicationsRepository.findById(id);
    if (!application) throw AppError.notFound("APPLICATION_NOT_FOUND", "Application not found");

    // Pre-check rather than letting the FK's RESTRICT_ON_DELETE (see
    // ApplicationModule.ts) surface as a raw, engine-specific constraint
    // error — same reasoning as Customer's tenant-provisioning failure
    // handling: a clean, predictable AppError beats translating a driver
    // error message that differs per engine.
    const moduleCount = await applicationsRepository.countModules(id);
    if (moduleCount > 0) {
      throw AppError.conflict(
        "APPLICATION_HAS_MODULES",
        "This application still has modules. Delete or reassign them before deleting the application.",
      );
    }

    await applicationsRepository.remove(application);
    logger.info("Application deleted", { id, actorId });
  },
};
