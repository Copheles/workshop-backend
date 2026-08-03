import { CategoryType, type Category } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ConflictError, NotFoundError, ValidationError } from "~/errors/http-errors";

type CreateCategoryInput = {
  name: string;
  type: CategoryType;
  parentId?: string | null;
};

type UpdateCategoryInput = Partial<CreateCategoryInput>;

const categorySelect = {
  id: true,
  name: true,
  type: true,
  parentId: true,
  createdAt: true,
  updatedAt: true,
  parent: {
    select: {
      id: true,
      name: true,
      type: true,
    },
  },
  children: {
    select: {
      id: true,
      name: true,
      type: true,
      parentId: true,
    },
    orderBy: { createdAt: "desc" as const },
  },
};

function categoryValidationError(field: string, message: string): ValidationError {
  return new ValidationError({ [field]: [message] });
}

async function assertValidHierarchy(type: CategoryType, parentId: string | null, categoryId?: string): Promise<void> {
  if (type === CategoryType.TOP) {
    if (parentId !== null) {
      throw categoryValidationError("parentId", "TOP category parentId must be null");
    }
    return;
  }

  if (!parentId) {
    throw categoryValidationError("parentId", "SUB category parentId is required");
  }

  if (categoryId && parentId === categoryId) {
    throw categoryValidationError("parentId", "Category cannot be its own parent");
  }

  const parent = await prisma.category.findUnique({
    where: { id: parentId },
    select: { id: true, type: true },
  });
  if (!parent || parent.type !== CategoryType.TOP) {
    throw categoryValidationError("parentId", "SUB category parent must be a TOP category");
  }
}

export async function createCategory(input: CreateCategoryInput) {
  const parentId = input.parentId ?? null;
  await assertValidHierarchy(input.type, parentId);

  return prisma.category.create({
    data: {
      name: input.name,
      type: input.type,
      parentId,
    },
    select: categorySelect,
  });
}

export async function listCategories() {
  return prisma.category.findMany({
    orderBy: { createdAt: "desc" },
    select: categorySelect,
  });
}

export async function getCategoryById(id: string) {
  const category = await prisma.category.findUnique({
    where: { id },
    select: categorySelect,
  });
  if (!category) {
    throw new NotFoundError("Category not found");
  }
  return category;
}

export async function updateCategory(id: string, input: UpdateCategoryInput) {
  const existing = await prisma.category.findUnique({
    where: { id },
    select: { id: true, name: true, type: true, parentId: true },
  });
  if (!existing) {
    throw new NotFoundError("Category not found");
  }

  const nextType = input.type ?? existing.type;
  const nextParentId = input.parentId === undefined ? existing.parentId : input.parentId;

  await assertValidHierarchy(nextType, nextParentId, id);

  if (nextType === CategoryType.SUB) {
    const childCount = await prisma.category.count({ where: { parentId: id } });
    if (childCount > 0) {
      throw new ConflictError("Cannot convert category with subcategories to SUB");
    }
  }

  return prisma.category.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.parentId !== undefined || input.type === CategoryType.TOP ? { parentId: nextParentId } : {}),
    },
    select: categorySelect,
  });
}

export async function deleteCategory(id: string): Promise<void> {
  const category = await prisma.category.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!category) {
    throw new NotFoundError("Category not found");
  }

  const childCount = await prisma.category.count({ where: { parentId: id } });
  if (childCount > 0) {
    throw new ConflictError("Cannot delete category with subcategories");
  }

  await prisma.category.delete({ where: { id } });
}
