import { Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ConflictError, NotFoundError } from "~/errors/http-errors";
import { toMoney } from "~/utils/money";

type CreateServiceCatalogInput = {
  name: string;
  code: string;
  sellingPrice: number;
  description?: string | null;
  estimatedMinutes?: number | null;
  isActive: boolean;
};

type UpdateServiceCatalogInput = Partial<CreateServiceCatalogInput>;

type ListServiceCatalogInput = {
  search?: string;
  isActive: boolean;
  page: number;
  limit: number;
};

const catalogSelect = {
  id: true,
  name: true,
  code: true,
  sellingPrice: true,
  description: true,
  estimatedMinutes: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

function normalizeOptionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function toCatalogItem(row: {
  id: string;
  name: string;
  code: string;
  sellingPrice: unknown;
  description: string | null;
  estimatedMinutes: number | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...row,
    sellingPrice: toMoney(row.sellingPrice),
  };
}

function buildWhere(input: ListServiceCatalogInput): Prisma.ServiceCatalogWhereInput {
  const where: Prisma.ServiceCatalogWhereInput = {
    isActive: input.isActive,
  };
  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: "insensitive" } },
      { code: { contains: input.search, mode: "insensitive" } },
      { description: { contains: input.search, mode: "insensitive" } },
    ];
  }
  return where;
}

export async function createServiceCatalog(input: CreateServiceCatalogInput) {
  const code = normalizeCode(input.code);

  try {
    const created = await prisma.serviceCatalog.create({
      data: {
        name: input.name,
        code,
        sellingPrice: input.sellingPrice,
        description: normalizeOptionalText(input.description),
        estimatedMinutes: input.estimatedMinutes ?? null,
        isActive: input.isActive,
      },
      select: catalogSelect,
    });

    return toCatalogItem(created);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictError("Service code already exists");
    }
    throw error;
  }
}

export async function listServiceCatalog(input: ListServiceCatalogInput) {
  const where = buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [items, total] = await Promise.all([
    prisma.serviceCatalog.findMany({
      where,
      orderBy: [{ name: "asc" }, { createdAt: "desc" }],
      skip,
      take: input.limit,
      select: catalogSelect,
    }),
    prisma.serviceCatalog.count({ where }),
  ]);

  return {
    items: items.map(toCatalogItem),
    meta: {
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}

export async function getServiceCatalogById(id: string) {
  const item = await prisma.serviceCatalog.findUnique({
    where: { id },
    select: catalogSelect,
  });
  if (!item) {
    throw new NotFoundError("Service catalog item not found");
  }
  return toCatalogItem(item);
}

export async function updateServiceCatalog(id: string, input: UpdateServiceCatalogInput) {
  await getServiceCatalogById(id);

  try {
    const data: Prisma.ServiceCatalogUpdateInput = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.code !== undefined ? { code: normalizeCode(input.code) } : {}),
      ...(input.sellingPrice !== undefined ? { sellingPrice: input.sellingPrice } : {}),
      ...(input.description !== undefined
        ? { description: normalizeOptionalText(input.description) }
        : {}),
      ...(input.estimatedMinutes !== undefined
        ? { estimatedMinutes: input.estimatedMinutes ?? null }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };

    const updated = await prisma.serviceCatalog.update({
      where: { id },
      data,
      select: catalogSelect,
    });

    return toCatalogItem(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictError("Service code already exists");
    }
    throw error;
  }
}

export async function deleteServiceCatalog(id: string): Promise<void> {
  await getServiceCatalogById(id);

  await prisma.serviceCatalog.update({
    where: { id },
    data: { isActive: false },
    select: { id: true },
  });
}
