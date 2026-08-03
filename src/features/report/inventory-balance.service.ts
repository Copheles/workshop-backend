import { Availability, Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";

type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
type StockStatusFilter = StockStatus | "ALL";
type SortBy = "name" | "code" | "stockQty" | "sellingPrice" | "availability" | "stockStatus" | "createdAt" | "saleOrder";
type SortOrder = "asc" | "desc";

type InventoryBalanceQuery = {
  search?: string;
  topCategoryId?: string;
  subCategoryId?: string;
  availability?: Availability;
  stockStatus: StockStatusFilter;
  page: number;
  limit: number;
  sortBy: SortBy;
  sortOrder: SortOrder;
};

const WAREHOUSE_NAME = "Default Warehouse";

const reportProductSelect = {
  id: true,
  name: true,
  code: true,
  barcode: true,
  stockQty: true,
  sellingPrice: true,
  availability: true,
  createdAt: true,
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
};

type ReportProduct = Awaited<ReturnType<typeof findReportProducts>>[number];

function getStockStatus(stockQty: number): StockStatus {
  if (stockQty <= 0) {
    return "OUT_OF_STOCK";
  }
  if (stockQty <= 5) {
    return "LOW_STOCK";
  }
  return "IN_STOCK";
}

function statusRank(status: StockStatus): number {
  switch (status) {
    case "OUT_OF_STOCK":
      return 0;
    case "LOW_STOCK":
      return 1;
    case "IN_STOCK":
      return 2;
  }
}

function buildWhere(input: InventoryBalanceQuery): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {
    isActive: true,
    ...(input.topCategoryId ? { topCategoryId: input.topCategoryId } : {}),
    ...(input.subCategoryId ? { subCategoryId: input.subCategoryId } : {}),
    ...(input.availability ? { availability: input.availability } : {}),
  };

  if (input.stockStatus === "OUT_OF_STOCK") {
    where.stockQty = { lte: 0 };
  } else if (input.stockStatus === "LOW_STOCK") {
    where.stockQty = { gt: 0, lte: 5 };
  } else if (input.stockStatus === "IN_STOCK") {
    where.stockQty = { gt: 5 };
  }

  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: "insensitive" } },
      { code: { contains: input.search, mode: "insensitive" } },
      { barcode: { contains: input.search, mode: "insensitive" } },
      { description: { contains: input.search, mode: "insensitive" } },
    ];
  }

  return where;
}

function toOrderBy(sortBy: Exclude<SortBy, "stockStatus">, sortOrder: SortOrder): Prisma.ProductOrderByWithRelationInput[] {
  return [{ [sortBy]: sortOrder }, { name: "asc" }, { id: "asc" }];
}

function toReportItem(product: ReportProduct) {
  return {
    productId: product.id,
    name: product.name,
    code: product.code,
    barcode: product.barcode,
    topCategory: product.topCategory,
    subCategory: product.subCategory,
    warehouseName: WAREHOUSE_NAME,
    stockQty: product.stockQty,
    sellingPrice: product.sellingPrice,
    availability: product.availability,
    stockStatus: getStockStatus(product.stockQty),
  };
}

async function findReportProducts(args: {
  where: Prisma.ProductWhereInput;
  orderBy?: Prisma.ProductOrderByWithRelationInput[];
  skip?: number;
  take?: number;
}) {
  return prisma.product.findMany({
    where: args.where,
    ...(args.orderBy ? { orderBy: args.orderBy } : {}),
    ...(args.skip !== undefined ? { skip: args.skip } : {}),
    ...(args.take !== undefined ? { take: args.take } : {}),
    select: reportProductSelect,
  });
}

async function getSummary(where: Prisma.ProductWhereInput) {
  const [totalProducts, stockAggregate, lowStockCount, outOfStockCount] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.aggregate({ where, _sum: { stockQty: true } }),
    prisma.product.count({ where: { ...where, stockQty: { gt: 0, lte: 5 } } }),
    prisma.product.count({ where: { ...where, stockQty: { lte: 0 } } }),
  ]);

  return {
    totalProducts,
    totalStockQty: stockAggregate._sum.stockQty ?? 0,
    lowStockCount,
    outOfStockCount,
  };
}

export async function getInventoryBalance(input: InventoryBalanceQuery) {
  const where = buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [summary, total] = await Promise.all([getSummary(where), prisma.product.count({ where })]);

  let products: ReportProduct[];
  if (input.sortBy === "stockStatus") {
    const allProducts = await findReportProducts({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    allProducts.sort((a, b) => {
      const aRank = statusRank(getStockStatus(a.stockQty));
      const bRank = statusRank(getStockStatus(b.stockQty));
      const rankDelta = input.sortOrder === "asc" ? aRank - bRank : bRank - aRank;
      if (rankDelta !== 0) {
        return rankDelta;
      }
      return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    });
    products = allProducts.slice(skip, skip + input.limit);
  } else {
    products = await findReportProducts({
      where,
      orderBy: toOrderBy(input.sortBy, input.sortOrder),
      skip,
      take: input.limit,
    });
  }

  return {
    items: products.map(toReportItem),
    summary,
    meta: {
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}
