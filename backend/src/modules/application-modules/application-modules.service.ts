import { AppError } from "../../utils/AppError";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { applicationModulesRepository } from "./application-modules.repository";
import { ApplicationModuleDto, CreateApplicationModuleInput, UpdateApplicationModuleInput } from "./application-modules.types";
import { ApplicationModule } from "../../entities/master/ApplicationModule";
import { logger } from "../../config/logger";

function toDto(module: ApplicationModule): ApplicationModuleDto {
  return {
    id: module.id,
    applicationId: module.application.id,
    name: module.name,
    code: module.code,
    description: module.description ?? null,
    status: module.status,
    createdAt: module.createdAt,
    updatedAt: module.updatedAt,
  };
}

export const applicationModulesService = {
  async list(applicationId: string, query: PaginationQuery): Promise<PaginatedResult<ApplicationModuleDto>> {
    const { items, total } = await applicationModulesRepository.list(applicationId, query);
    return buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize);
  },

  async getById(applicationId: string, id: string): Promise<ApplicationModuleDto> {
    const module = await applicationModulesRepository.findById(applicationId, id);
    if (!module) throw AppError.notFound("APPLICATION_MODULE_NOT_FOUND", "Module not found");
    return toDto(module);
  },

  async create(applicationId: string, input: CreateApplicationModuleInput, actorId: string): Promise<ApplicationModuleDto> {
    const existing = await applicationModulesRepository.findByCode(applicationId, input.code);
    if (existing) {
      throw AppError.conflict("APPLICATION_MODULE_EXISTS", "A module with this code already exists for this application");
    }

    const module = applicationModulesRepository.repo().create({
      application: { id: applicationId } as ApplicationModule["application"],
      name: input.name,
      code: input.code,
      description: input.description ?? null,
      status: "active",
    });
    const saved = await applicationModulesRepository.save(module);
    logger.info("Application module created", { id: saved.id, applicationId, actorId });
    return toDto((await applicationModulesRepository.findById(applicationId, saved.id))!);
  },

  async update(
    applicationId: string,
    id: string,
    input: UpdateApplicationModuleInput,
    actorId: string,
  ): Promise<ApplicationModuleDto> {
    const module = await applicationModulesRepository.findById(applicationId, id);
    if (!module) throw AppError.notFound("APPLICATION_MODULE_NOT_FOUND", "Module not found");

    if (input.code !== undefined && input.code !== module.code) {
      const existing = await applicationModulesRepository.findByCode(applicationId, input.code);
      if (existing) {
        throw AppError.conflict("APPLICATION_MODULE_EXISTS", "A module with this code already exists for this application");
      }
    }

    if (input.name !== undefined) module.name = input.name;
    if (input.code !== undefined) module.code = input.code;
    if (input.description !== undefined) module.description = input.description;
    if (input.status !== undefined) module.status = input.status;

    const saved = await applicationModulesRepository.save(module);
    logger.info("Application module updated", { id, applicationId, actorId });
    return toDto(saved);
  },

  async remove(applicationId: string, id: string, actorId: string): Promise<void> {
    const module = await applicationModulesRepository.findById(applicationId, id);
    if (!module) throw AppError.notFound("APPLICATION_MODULE_NOT_FOUND", "Module not found");
    await applicationModulesRepository.remove(module);
    logger.info("Application module deleted", { id, applicationId, actorId });
  },
};
