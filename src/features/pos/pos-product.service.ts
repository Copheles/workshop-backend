import { Availability, Prisma, ProductType } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { toMoney } from "~/utils/money";
import { applyStockStatusFilter, getStockStatus, type StockStatus } from "~/utils/stock-status";

type ListPosProductsInput = {
  search?: string;
  topCategoryId?: string;
  subCategoryId?: string;
  barcode?: string;
  stockStatus?: StockStatus;
  page: number;
  limit: number;
};

const posProductSelect = {
  id: true,
  name: true,
  code: true,
  barcode: true,
  sellingPrice: true,
  discount: true,
  stockQty: true,
  saleOrder: true,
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

type PosProduct = Awaited<ReturnType<typeof findPosProducts>>[number];

function buildWhere(input: ListPosProductsInput): Prisma.ProductWhereInput {
  let where: Prisma.ProductWhereInput = {
    isActive: true,
    availability: Availability.AVAILABLE,
    type: ProductType.STOCK_CONTROL,
    ...(input.topCategoryId ? { topCategoryId: input.topCategoryId } : {}),
    ...(input.subCategoryId ? { subCategoryId: input.subCategoryId } : {}),
    ...(input.barcode ? { barcode: input.barcode } : {}),
  };

  if (input.stockStatus) {
    where = applyStockStatusFilter(where, input.stockStatus);
  }

  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: "insensitive" } },
      { code: { contains: input.search, mode: "insensitive" } },
      { barcode: { contains: input.search, mode: "insensitive" } },
    ];
  }

  return where;
}

function toPosProductItem(product: PosProduct) {
  const sellingPrice = toMoney(product.sellingPrice);
  const discount = toMoney(product.discount);
  const finalPrice = Math.max(sellingPrice - discount, 0);

  return {
    productId: product.id,
    name: product.name,
    code: product.code,
    barcode: product.barcode,
    sellingPrice,
    discount,
    finalPrice,
    wholesaleTiers: product.wholesaleTiers.map((tier) => ({
      minQuantity: tier.minQuantity,
      unitPrice: toMoney(tier.unitPrice),
    })),
    stockQty: product.stockQty,
    stockStatus: getStockStatus(product.stockQty),
    isSellable: product.stockQty > 0,
    topCategory: product.topCategory,
    subCategory: product.subCategory,
  };
}

async function findPosProducts(args: {
  where: Prisma.ProductWhereInput;
  skip: number;
  take: number;
}) {
  return prisma.product.findMany({
    where: args.where,
    orderBy: [{ saleOrder: "asc" }, { name: "asc" }, { id: "asc" }],
    skip: args.skip,
    take: args.take,
    select: posProductSelect,
  });
}

export async function listPosProducts(input: ListPosProductsInput) {
  const where = buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [items, total] = await Promise.all([
    findPosProducts({
      where,
      skip,
      take: input.limit,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items: items.map(toPosProductItem),
    meta: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}
