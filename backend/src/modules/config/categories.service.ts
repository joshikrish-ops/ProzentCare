import { AppError } from "../../utils/AppError";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { categoriesRepository } from "./categories.repository";
import { CategoryDto, CreateCategoryInput, UpdateCategoryInput } from "./categories.types";
import { Category } from "../../entities/master/Category";
import { AppDataSource } from "../../database/data-source";
import { SeedTombstone } from "../../entities/master/SeedTombstone";
import { tombstoneSeed } from "../../utils/seed";
import { logger } from "../../config/logger";

function toDto(category: Category): CategoryDto {
  return {
    id: category.id,
    name: category.name,
    description: category.description ?? null,
    status: category.status,
    application: category.application ? { id: category.application.id, name: category.application.name } : null,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt,
  };
}

export const categoriesService = {
  async list(query: PaginationQuery): Promise<PaginatedResult<CategoryDto>> {
    const { items, total } = await categoriesRepository.list(query);
    return buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize);
  },

  async getById(id: string): Promise<CategoryDto> {
    const category = await categoriesRepository.findById(id);
    if (!category) throw AppError.notFound("CATEGORY_NOT_FOUND", "Category not found");
    return toDto(category);
  },

  async create(input: CreateCategoryInput, actorId: string): Promise<CategoryDto> {
    const applicationId = input.applicationId ?? null;
    const existing = await categoriesRepository.findByNameInScope(input.name, applicationId);
    if (existing) {
      throw AppError.conflict("CATEGORY_EXISTS", "A category with this name already exists in this scope");
    }

    const category = categoriesRepository.repo().create({
      name: input.name,
      description: input.description ?? null,
      application: applicationId ? ({ id: applicationId } as Category["application"]) : null,
      status: "active",
    });
    const saved = await categoriesRepository.save(category);
    const withApp = await categoriesRepository.findById(saved.id);
    logger.info("Category created", { id: saved.id, actorId });
    return toDto(withApp!);
  },

  async update(id: string, input: UpdateCategoryInput, actorId: string): Promise<CategoryDto> {
    const category = await categoriesRepository.findById(id);
    if (!category) throw AppError.notFound("CATEGORY_NOT_FOUND", "Category not found");

    if (input.name !== undefined || input.applicationId !== undefined) {
      const nextName = input.name ?? category.name;
      const nextApplicationId = input.applicationId !== undefined ? input.applicationId : (category.application?.id ?? null);
      const existing = await categoriesRepository.findByNameInScope(nextName, nextApplicationId);
      if (existing && existing.id !== id) {
        throw AppError.conflict("CATEGORY_EXISTS", "A category with this name already exists in this scope");
      }
    }

    if (input.name !== undefined) category.name = input.name;
    if (input.description !== undefined) category.description = input.description;
    if (input.applicationId !== undefined) {
      category.application = input.applicationId ? ({ id: input.applicationId } as Category["application"]) : null;
    }
    if (input.status !== undefined) category.status = input.status;

    const saved = await categoriesRepository.save(category);
    const withApp = await categoriesRepository.findById(saved.id);
    logger.info("Category updated", { id, actorId });
    return toDto(withApp!);
  },

  async remove(id: string, actorId: string): Promise<void> {
    const category = await categoriesRepository.findById(id);
    if (!category) throw AppError.notFound("CATEGORY_NOT_FOUND", "Category not found");
    await categoriesRepository.remove(category);

    const tombstoneRepo = AppDataSource.getRepository(SeedTombstone);
    await tombstoneSeed(tombstoneRepo, "category", category.name, actorId);
    logger.info("Category deleted", { id, actorId });
  },
};
