import type { Prisma } from '../../generated/prisma/client';

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type StockStatusFilter = StockStatus | 'ALL';

export function getStockStatus(stockQty: number): StockStatus {
  if (stockQty <= 0) {
    return 'OUT_OF_STOCK';
  }
  if (stockQty <= 5) {
    return 'LOW_STOCK';
  }
  return 'IN_STOCK';
}

function stockQtyFilter(stockStatus: StockStatus): Prisma.IntFilter {
  if (stockStatus === 'OUT_OF_STOCK') {
    return { lte: 0 };
  }
  if (stockStatus === 'LOW_STOCK') {
    return { gt: 0, lte: 5 };
  }
  return { gt: 5 };
}

export function applyStockStatusFilter(
  where: Prisma.ProductWhereInput,
  stockStatus: StockStatusFilter
): Prisma.ProductWhereInput {
  if (stockStatus === 'ALL') {
    return where;
  }

  return {
    AND: [where, { stockQty: stockQtyFilter(stockStatus) }]
  };
}
