import { Availability, CategoryType, Prisma, ProductType, StockMovementType } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ConflictError, NotFoundError, ValidationError } from "~/errors/http-errors";
import type { AuthUser } from "~/features/auth/auth.types";
import { applyStockStatusFilter, type StockStatus } from "~/utils/stock-status";
import {
  validateWholesaleTiers,
  type WholesaleTierInput,
} from "~/utils/wholesale-price";
import { toMoney } from "~/utils/money";

type CreateProductInput = {
  name: string;
  code: string;
  barcode?: string | null;
  sellingPrice: number;
  discount: number;
  unit?: string | null;
  description?: string | null;
  type: ProductType;
  availability: Availability;
  topCategoryId: string;
  subCategoryId: string;
  saleOrder: number;
  isActive: boolean;
  wholesaleTiers?: WholesaleTierInput[];
  initialStockQty?: number;
  buyPrice?: number | null;
};

type UpdateProductInput = Partial<CreateProductInput>;

type ListProductsInput = {
  search?: string;
  topCategoryId?: string;
  subCategoryId?: string;
  availability?: Availability;
  stockStatus?: StockStatus;
  isActive: boolean;
  page: number;
  limit: number;
};

const productSelect = {
  id: true,
  name: true,
  code: true,
  barcode: true,
  sellingPrice: true,
  discount: true,
  unit: true,
  description: true,
  type: true,
  availability: true,
  topCategoryId: true,
  subCategoryId: true,
  saleOrder: true,
  stockQty: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  topCategory: {
    select: {
      id: true,
      name: true,
      type: true,
    },
  },
  subCategory: {
    select: {
      id: true,
      name: true,
      type: true,
      parentId: true,
    },
  },
  wholesaleTiers: {
    select: {
      minQuantity: true,
      unitPrice: true,
    },
    orderBy: {
      minQuantity: "asc" as const,
    },
  },
};

function productValidationError(field: string, message: string): ValidationError {
  return new ValidationError({ [field]: [message] });
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

function uniqueProductError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    const target = error.meta?.target;
    const fields = Array.isArray(target) ? target : typeof target === "string" ? [target] : [];
    if (fields.includes("code")) {
      throw new ConflictError("Product code already exists");
    }
    if (fields.includes("barcode")) {
      throw new ConflictError("Product barcode already exists");
    }
  }
  throw error;
}

async function assertValidCategoryPair(topCategoryId: string, subCategoryId: string): Promise<void> {
  const [topCategory, subCategory] = await Promise.all([
    prisma.category.findUnique({
      where: { id: topCategoryId },
      select: { id: true, type: true },
    }),
    prisma.category.findUnique({
      where: { id: subCategoryId },
      select: { id: true, type: true, parentId: true },
    }),
  ]);

  if (!topCategory || topCategory.type !== CategoryType.TOP) {
    throw productValidationError("topCategoryId", "topCategoryId must reference a TOP category");
  }

  if (!subCategory || subCategory.type !== CategoryType.SUB) {
    throw productValidationError("subCategoryId", "subCategoryId must reference a SUB category");
  }

  if (subCategory.parentId !== topCategoryId) {
    throw productValidationError("subCategoryId", "subCategoryId must belong to topCategoryId");
  }
}

function assertWholesaleTiers(tiers: WholesaleTierInput[] | undefined): WholesaleTierInput[] {
  const normalized = tiers ?? [];
  const errors = validateWholesaleTiers(normalized);
  if (errors) {
    throw new ValidationError(errors);
  }
  return normalized;
}

function formatProduct<T extends { sellingPrice: unknown; discount: unknown; wholesaleTiers?: { minQuantity: number; unitPrice: unknown }[] }>(
  product: T,
) {
  return {
    ...product,
    sellingPrice: toMoney(product.sellingPrice),
    discount: toMoney(product.discount),
    wholesaleTiers: (product.wholesaleTiers ?? []).map((tier) => ({
      minQuantity: tier.minQuantity,
      unitPrice: toMoney(tier.unitPrice),
    })),
  };
}

function resolveCreatedById(actor: AuthUser): string | null {
  return actor.role === "staff" && actor.staffId ? actor.staffId : null;
}

export async function createProduct(input: CreateProductInput, actor: AuthUser) {
  await assertValidCategoryPair(input.topCategoryId, input.subCategoryId);
  const wholesaleTiers = assertWholesaleTiers(input.wholesaleTiers);
  const initialStockQty = input.initialStockQty ?? 0;
  const buyPrice =
    input.buyPrice != null && input.buyPrice > 0 ? input.buyPrice : null;
  const createdById = resolveCreatedById(actor);

  try {
    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          name: input.name,
          code: input.code,
          barcode: normalizeOptionalText(input.barcode),
          sellingPrice: input.sellingPrice,
          discount: input.discount,
          unit: normalizeOptionalText(input.unit),
          description: normalizeOptionalText(input.description),
          type: input.type,
          availability: input.availability,
          topCategoryId: input.topCategoryId,
          subCategoryId: input.subCategoryId,
          saleOrder: input.saleOrder,
          isActive: input.isActive,
          stockQty: initialStockQty,
          wholesaleTiers: {
            create: wholesaleTiers.map((tier) => ({
              minQuantity: tier.minQuantity,
              unitPrice: tier.unitPrice,
            })),
          },
        },
        select: productSelect,
      });

      if (initialStockQty > 0) {
        await tx.stockMovement.create({
          data: {
            productId: created.id,
            type: StockMovementType.IN,
            quantity: initialStockQty,
            buyPrice,
            note: "Initial stock on product create",
            purchaseDate: new Date(),
            createdById,
          },
        });
      }

      return created;
    });

    return formatProduct(product);
  } catch (error: unknown) {
    uniqueProductError(error);
  }
}

export async function listProducts(input: ListProductsInput) {
  let where: Prisma.ProductWhereInput = {
    isActive: input.isActive,
    type: ProductType.STOCK_CONTROL,
    ...(input.topCategoryId ? { topCategoryId: input.topCategoryId } : {}),
    ...(input.subCategoryId ? { subCategoryId: input.subCategoryId } : {}),
    ...(input.availability ? { availability: input.availability } : {}),
  };

  if (input.stockStatus) {
    where = applyStockStatusFilter(where, input.stockStatus);
  }

  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: "insensitive" } },
      { code: { contains: input.search, mode: "insensitive" } },
      { barcode: { contains: input.search, mode: "insensitive" } },
      { description: { contains: input.search, mode: "insensitive" } },
    ];
  }

  const skip = (input.page - 1) * input.limit;
  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ saleOrder: "asc" }, { createdAt: "desc" }],
      skip,
      take: input.limit,
      select: productSelect,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items: items.map(formatProduct),
    meta: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}

export async function getProductById(id: string) {
  const product = await prisma.product.findUnique({
    where: { id },
    select: productSelect,
  });
  if (!product) {
    throw new NotFoundError("Product not found");
  }
  return formatProduct(product);
}

export async function updateProduct(id: string, input: UpdateProductInput) {
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { id: true, topCategoryId: true, subCategoryId: true },
  });
  if (!existing) {
    throw new NotFoundError("Product not found");
  }

  const nextTopCategoryId = input.topCategoryId ?? existing.topCategoryId;
  const nextSubCategoryId = input.subCategoryId ?? existing.subCategoryId;
  await assertValidCategoryPair(nextTopCategoryId, nextSubCategoryId);

  const wholesaleTiers =
    input.wholesaleTiers !== undefined
      ? assertWholesaleTiers(input.wholesaleTiers)
      : undefined;

  try {
    const product = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.barcode !== undefined ? { barcode: normalizeOptionalText(input.barcode) } : {}),
          ...(input.sellingPrice !== undefined ? { sellingPrice: input.sellingPrice } : {}),
          ...(input.discount !== undefined ? { discount: input.discount } : {}),
          ...(input.unit !== undefined ? { unit: normalizeOptionalText(input.unit) } : {}),
          ...(input.description !== undefined ? { description: normalizeOptionalText(input.description) } : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.availability !== undefined ? { availability: input.availability } : {}),
          ...(input.topCategoryId !== undefined ? { topCategoryId: input.topCategoryId } : {}),
          ...(input.subCategoryId !== undefined ? { subCategoryId: input.subCategoryId } : {}),
          ...(input.saleOrder !== undefined ? { saleOrder: input.saleOrder } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      if (wholesaleTiers !== undefined) {
        await tx.productWholesaleTier.deleteMany({ where: { productId: id } });
        if (wholesaleTiers.length > 0) {
          await tx.productWholesaleTier.createMany({
            data: wholesaleTiers.map((tier) => ({
              productId: id,
              minQuantity: tier.minQuantity,
              unitPrice: tier.unitPrice,
            })),
          });
        }
      }

      return tx.product.findUniqueOrThrow({
        where: { id },
        select: productSelect,
      });
    });

    return formatProduct(product);
  } catch (error: unknown) {
    uniqueProductError(error);
  }
}

export async function deleteProduct(id: string): Promise<void> {
  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!product) {
    throw new NotFoundError("Product not found");
  }

  await prisma.product.update({
    where: { id },
    data: { isActive: false },
    select: { id: true },
  });
}
