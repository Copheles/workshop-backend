import { Prisma, StockMovementType } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ConflictError, NotFoundError, ValidationError } from "~/errors/http-errors";
import type { AuthUser } from "~/features/auth/auth.types";

type CreateStockMovementInput = {
  productId: string;
  type: StockMovementType;
  quantity: number;
  buyPrice?: number | null;
  purchaseDate?: Date | null;
  supplierId?: string | null;
  note?: string | null;
};

type ListStockMovementsInput = {
  productId?: string;
  type?: StockMovementType;
  intakeOnly?: boolean;
  fromDate?: Date;
  toDate?: Date;
  search?: string;
  page: number;
  limit: number;
};

const stockMovementSelect = {
  id: true,
  productId: true,
  type: true,
  quantity: true,
  buyPrice: true,
  note: true,
  purchaseDate: true,
  supplierId: true,
  createdById: true,
  createdAt: true,
  product: {
    select: {
      id: true,
      name: true,
      code: true,
      barcode: true,
      stockQty: true,
    },
  },
  supplier: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      username: true,
      role: true,
    },
  },
};

function resolveCreatedById(actor: AuthUser): string | null {
  return actor.role === "staff" && actor.staffId ? actor.staffId : null;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

function normalizeOptionalDecimal(value: number | null | undefined): number | null {
  return value ?? null;
}

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function startOfNextDay(date: Date): Date {
  const next = startOfDay(date);
  next.setDate(next.getDate() + 1);
  return next;
}

export async function createStockMovement(input: CreateStockMovementInput, actor: AuthUser) {
  const createdById = resolveCreatedById(actor);
  const supplierId =
    input.type === StockMovementType.IN ? (input.supplierId ?? null) : null;

  if (supplierId) {
    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
      select: { id: true, isActive: true },
    });
    if (!supplier) {
      throw new NotFoundError("Supplier not found");
    }
    if (!supplier.isActive) {
      throw new ValidationError({ supplierId: ["Supplier is inactive"] });
    }
  }

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: input.productId },
      select: { id: true, stockQty: true },
    });
    if (!product) {
      throw new NotFoundError("Product not found");
    }

    let nextStockQty = product.stockQty;
    if (input.type === StockMovementType.IN || input.type === StockMovementType.OUT_RETURN) {
      nextStockQty += input.quantity;
    } else if (input.type === StockMovementType.OUT) {
      if (product.stockQty < input.quantity) {
        throw new ConflictError("Insufficient stock quantity");
      }
      nextStockQty -= input.quantity;
    }

    const movement = await tx.stockMovement.create({
      data: {
        productId: input.productId,
        type: input.type,
        quantity: input.quantity,
        buyPrice: normalizeOptionalDecimal(input.buyPrice),
        note: normalizeOptionalText(input.note),
        purchaseDate: input.purchaseDate ?? new Date(),
        supplierId,
        createdById,
      },
      select: stockMovementSelect,
    });

    if (input.type === StockMovementType.REPACK) {
      return movement;
    }

    const updatedProduct = await tx.product.update({
      where: { id: input.productId },
      data: { stockQty: nextStockQty },
      select: { stockQty: true },
    });

    return {
      ...movement,
      product: {
        ...movement.product,
        stockQty: updatedProduct.stockQty,
      },
    };
  });
}

export async function listStockMovements(input: ListStockMovementsInput) {
  const intakeOnly = input.intakeOnly ?? true;
  const where: Prisma.StockMovementWhereInput = {
    ...(input.productId ? { productId: input.productId } : {}),
    ...(intakeOnly ? { type: StockMovementType.IN } : input.type ? { type: input.type } : {}),
  };

  if (input.fromDate || input.toDate) {
    where.purchaseDate = {
      ...(input.fromDate ? { gte: startOfDay(input.fromDate) } : {}),
      ...(input.toDate ? { lt: startOfNextDay(input.toDate) } : {}),
    };
  }

  if (input.search) {
    where.OR = [
      { note: { contains: input.search, mode: "insensitive" } },
      { product: { name: { contains: input.search, mode: "insensitive" } } },
      { product: { code: { contains: input.search, mode: "insensitive" } } },
      { product: { barcode: { contains: input.search, mode: "insensitive" } } },
      { supplier: { name: { contains: input.search, mode: "insensitive" } } },
    ];
  }

  const skip = (input.page - 1) * input.limit;
  const [items, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: input.limit,
      select: stockMovementSelect,
    }),
    prisma.stockMovement.count({ where }),
  ]);

  return {
    items,
    meta: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}

export async function getStockMovementById(id: string) {
  const movement = await prisma.stockMovement.findUnique({
    where: { id },
    select: stockMovementSelect,
  });
  if (!movement) {
    throw new NotFoundError("Stock movement not found");
  }
  return movement;
}
