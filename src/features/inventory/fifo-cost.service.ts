import { Prisma, StockMovementType } from "../../../generated/prisma/client";

type CostLayer = {
  quantity: number;
  unitCost: number;
};

export type FifoCostResult = {
  unitCost: number;
  lineCost: number;
};

export type FifoMovementRow = {
  type: StockMovementType;
  quantity: number;
  buyPrice: Prisma.Decimal | null;
};

function toNumber(value: unknown): number {
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  if (value != null && typeof value === "object") {
    const n = Number(value);
    if (!Number.isNaN(n)) {
      return n;
    }
  }
  return 0;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function consumeLayers(
  layers: CostLayer[],
  quantity: number,
): { lineCost: number; remaining: number } {
  let remaining = quantity;
  let lineCost = 0;

  while (remaining > 0 && layers.length > 0) {
    const layer = layers[0];
    const take = Math.min(remaining, layer.quantity);
    lineCost += take * layer.unitCost;
    layer.quantity -= take;
    remaining -= take;
    if (layer.quantity <= 0) {
      layers.shift();
    }
  }

  return { lineCost, remaining };
}

/** Replays movement history in memory, then prices sale quantity with FIFO. */
export function replayFifoUnitCostFromMovements(
  movements: FifoMovementRow[],
  quantity: number,
): FifoCostResult {
  if (quantity <= 0) {
    return { unitCost: 0, lineCost: 0 };
  }

  const layers: CostLayer[] = [];

  for (const movement of movements) {
    if (
      movement.type === StockMovementType.IN ||
      movement.type === StockMovementType.OUT_RETURN
    ) {
      layers.push({
        quantity: movement.quantity,
        unitCost: movement.buyPrice == null ? 0 : toNumber(movement.buyPrice),
      });
      continue;
    }

    if (movement.type === StockMovementType.OUT) {
      consumeLayers(layers, movement.quantity);
    }
  }

  const { lineCost, remaining } = consumeLayers(layers, quantity);
  const pricedQty = quantity - remaining;
  const unitCost = pricedQty > 0 ? roundMoney(lineCost / pricedQty) : 0;

  return {
    unitCost,
    lineCost: roundMoney(lineCost),
  };
}

/**
 * Replays existing stock movements for a product, then prices a new OUT qty with FIFO.
 * Call before creating the sale OUT movement for this product.
 */
export async function computeFifoUnitCost(
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: number,
): Promise<FifoCostResult> {
  if (quantity <= 0) {
    return { unitCost: 0, lineCost: 0 };
  }

  const movements = await tx.stockMovement.findMany({
    where: { productId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      type: true,
      quantity: true,
      buyPrice: true,
    },
  });

  return replayFifoUnitCostFromMovements(movements, quantity);
}

/**
 * Batched FIFO costing for checkout (one StockMovement query for all cart products).
 */
export async function computeFifoUnitCostsForCheckout(
  tx: Prisma.TransactionClient,
  items: Array<{ productId: string; quantity: number }>,
): Promise<Map<string, FifoCostResult>> {
  const result = new Map<string, FifoCostResult>();
  if (items.length === 0) {
    return result;
  }

  const quantityByProductId = new Map<string, number>();
  for (const item of items) {
    quantityByProductId.set(item.productId, item.quantity);
  }

  const productIdsNeedingHistory: string[] = [];
  for (const [productId, quantity] of quantityByProductId) {
    if (quantity <= 0) {
      result.set(productId, { unitCost: 0, lineCost: 0 });
    } else {
      productIdsNeedingHistory.push(productId);
    }
  }

  if (productIdsNeedingHistory.length === 0) {
    return result;
  }

  const rows = await tx.stockMovement.findMany({
    where: { productId: { in: productIdsNeedingHistory } },
    orderBy: [{ productId: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: {
      productId: true,
      type: true,
      quantity: true,
      buyPrice: true,
    },
  });

  const movementsByProductId = new Map<string, FifoMovementRow[]>();
  for (const row of rows) {
    const list = movementsByProductId.get(row.productId);
    const movement: FifoMovementRow = {
      type: row.type,
      quantity: row.quantity,
      buyPrice: row.buyPrice,
    };
    if (list) {
      list.push(movement);
    } else {
      movementsByProductId.set(row.productId, [movement]);
    }
  }

  for (const productId of productIdsNeedingHistory) {
    const quantity = quantityByProductId.get(productId)!;
    const movements = movementsByProductId.get(productId) ?? [];
    result.set(productId, replayFifoUnitCostFromMovements(movements, quantity));
  }

  return result;
}
