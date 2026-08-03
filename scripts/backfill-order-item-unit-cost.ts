/**
 * Backfill OrderItem.unitCost using chronological FIFO (same order as checkout).
 *
 * Backup first: npm run db:pull-prod or copy prod.db
 *
 *   npx tsx scripts/backfill-order-item-unit-cost.ts
 *   npx tsx scripts/backfill-order-item-unit-cost.ts --apply
 *   npx tsx scripts/backfill-order-item-unit-cost.ts --from-date 2026-07-29 --to-date 2026-07-31
 *
 * Sanity SQL after apply:
 *   SELECT SUM(CASE WHEN unitCost IS NULL THEN 1 END),
 *          SUM(CASE WHEN unitCost = 0 THEN 1 END),
 *          SUM(CASE WHEN CAST(unitCost AS NUMERIC) > 0 THEN 1 END) FROM "OrderItem";
 */
import "dotenv/config";

import { OrderStatus, Prisma, StockMovementType } from "../generated/prisma/client";
import { prisma } from "../src/db/client";
import {
  FifoMovementRow,
  replayFifoUnitCostFromMovements,
} from "../src/features/inventory/fifo-cost.service";

type MovementRow = {
  id: string;
  productId: string;
  type: StockMovementType;
  quantity: number;
  buyPrice: Prisma.Decimal | null;
  note: string | null;
  createdAt: Date;
};

function parseArgs(argv: string[]): {
  apply: boolean;
  fromDate?: Date;
  toDate?: Date;
} {
  let apply = false;
  let fromDate: Date | undefined;
  let toDate: Date | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") {
      apply = true;
    } else if (arg === "--from-date" && argv[i + 1]) {
      fromDate = startOfDay(new Date(argv[i + 1]!));
      i += 1;
    } else if (arg === "--to-date" && argv[i + 1]) {
      toDate = startOfNextDay(new Date(argv[i + 1]!));
      i += 1;
    }
  }

  return { apply, fromDate, toDate };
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

function saleInvoiceFromNote(note: string | null): string | null {
  if (!note?.startsWith("Sale ")) {
    return null;
  }
  return note.slice(5).trim();
}

function toFifoRow(m: MovementRow): FifoMovementRow {
  return {
    type: m.type,
    quantity: m.quantity,
    buyPrice: m.buyPrice,
  };
}

function unitCostValue(fifo: { unitCost: number; lineCost: number }): number | null {
  return fifo.lineCost > 0 ? fifo.unitCost : null;
}

function storedUnitCost(value: Prisma.Decimal | null): number | null {
  if (value == null) {
    return null;
  }
  const n = Number(value);
  return n === 0 ? 0 : n;
}

function costsEqual(a: number | null, b: number | null): boolean {
  if (a == null && b == null) {
    return true;
  }
  if (a == null || b == null) {
    return false;
  }
  return Math.abs(a - b) < 0.005;
}

function isBeforeMovement(a: MovementRow, b: MovementRow): boolean {
  if (a.createdAt.getTime() !== b.createdAt.getTime()) {
    return a.createdAt.getTime() < b.createdAt.getTime();
  }
  return a.id < b.id;
}

async function main(): Promise<void> {
  const { apply, fromDate, toDate } = parseArgs(process.argv.slice(2));

  const allCompletedOrders = await prisma.order.findMany({
    where: { status: OrderStatus.COMPLETED },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      invoiceNumber: true,
      createdAt: true,
      items: {
        orderBy: { id: "asc" },
        select: {
          id: true,
          productId: true,
          productName: true,
          quantity: true,
          unitCost: true,
        },
      },
    },
  });

  const ordersInScope = fromDate || toDate
    ? allCompletedOrders.filter((o) => {
        if (fromDate && o.createdAt < fromDate) {
          return false;
        }
        if (toDate && o.createdAt >= toDate) {
          return false;
        }
        return true;
      })
    : allCompletedOrders;

  const productIds = [
    ...new Set(
      allCompletedOrders.flatMap((o) =>
        o.items.map((i) => i.productId).filter((id): id is string => id != null),
      ),
    ),
  ];
  if (productIds.length === 0) {
    console.log("No order items in scope.");
    return;
  }

  const allMovements = await prisma.stockMovement.findMany({
    where: { productId: { in: productIds } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      productId: true,
      type: true,
      quantity: true,
      buyPrice: true,
      note: true,
      createdAt: true,
    },
  });

  const movementsByProduct = new Map<string, MovementRow[]>();
  for (const m of allMovements) {
    const list = movementsByProduct.get(m.productId);
    if (list) {
      list.push(m);
    } else {
      movementsByProduct.set(m.productId, [m]);
    }
  }

  const saleOutByInvoiceProduct = new Map<string, MovementRow[]>();
  for (const m of allMovements) {
    if (m.type !== StockMovementType.OUT) {
      continue;
    }
    const invoice = saleInvoiceFromNote(m.note);
    if (!invoice) {
      continue;
    }
    const key = `${invoice}\0${m.productId}`;
    const list = saleOutByInvoiceProduct.get(key);
    if (list) {
      list.push(m);
    } else {
      saleOutByInvoiceProduct.set(key, [m]);
    }
  }

  const outIndexByKey = new Map<string, number>();
  function takeSaleOut(invoice: string, productId: string): MovementRow | undefined {
    const key = `${invoice}\0${productId}`;
    const queue = saleOutByInvoiceProduct.get(key);
    if (!queue || queue.length === 0) {
      return undefined;
    }
    const index = outIndexByKey.get(key) ?? 0;
    if (index >= queue.length) {
      return undefined;
    }
    outIndexByKey.set(key, index + 1);
    return queue[index];
  }

  type PendingUpdate = {
    orderItemId: string;
    productName: string;
    quantity: number;
    oldCost: number | null;
    newCost: number | null;
  };

  const pending: PendingUpdate[] = [];

  for (const order of ordersInScope) {
    for (const item of order.items) {
      if (!item.productId) {
        continue;
      }
      const outMov = takeSaleOut(order.invoiceNumber, item.productId);

      const productMovements = movementsByProduct.get(item.productId) ?? [];
      const historyRows = outMov
        ? productMovements.filter((m) => isBeforeMovement(m, outMov))
        : productMovements.filter(
            (m) =>
              m.createdAt.getTime() < order.createdAt.getTime() ||
              (m.createdAt.getTime() === order.createdAt.getTime() &&
                m.type !== StockMovementType.OUT),
          );

      const fifo = replayFifoUnitCostFromMovements(historyRows.map(toFifoRow), item.quantity);
      const newCost = unitCostValue(fifo);
      const oldCost = storedUnitCost(item.unitCost);

      if (!costsEqual(oldCost, newCost)) {
        pending.push({
          orderItemId: item.id,
          productName: item.productName,
          quantity: item.quantity,
          oldCost,
          newCost,
        });
      }
    }
  }

  const zeroToPositive = pending.filter(
    (p) => (p.oldCost == null || p.oldCost === 0) && p.newCost != null && p.newCost > 0,
  ).length;

  console.log(
    apply ? "APPLY mode" : "DRY RUN",
    `| itemsInScope=${ordersInScope.reduce((n, o) => n + o.items.length, 0)} | would update=${pending.length} | zero/null→positive=${zeroToPositive}`,
  );

  for (const sample of pending.slice(0, 8)) {
    console.log(
      `  ${sample.productName} qty=${sample.quantity}: ${sample.oldCost ?? "null"} → ${sample.newCost ?? "null"}`,
    );
  }
  if (pending.length > 8) {
    console.log(`  ... and ${pending.length - 8} more`);
  }

  if (!apply) {
    console.log("Re-run with --apply to write changes.");
    return;
  }

  const batchSize = 100;
  for (let i = 0; i < pending.length; i += batchSize) {
    const chunk = pending.slice(i, i + batchSize);
    await prisma.$transaction(
      chunk.map((row) =>
        prisma.orderItem.update({
          where: { id: row.orderItemId },
          data: { unitCost: row.newCost },
        }),
      ),
    );
  }

  console.log(`Updated ${pending.length} order item(s).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
