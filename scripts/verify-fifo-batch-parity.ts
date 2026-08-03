/**
 * Compares computeFifoUnitCost vs computeFifoUnitCostsForCheckout on sample products.
 * Run from backend/: npx tsx scripts/verify-fifo-batch-parity.ts
 */
import "dotenv/config";

import { prisma } from "../src/db/client";
import {
  computeFifoUnitCost,
  computeFifoUnitCostsForCheckout,
} from "../src/features/inventory/fifo-cost.service";

function assertEqual(a: unknown, b: unknown, label: string): void {
  if (a !== b) {
    throw new Error(`${label}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
  }
}

async function main(): Promise<void> {
  const products = await prisma.product.findMany({
    where: { stockQty: { gt: 0 } },
    select: { id: true, name: true, stockQty: true },
    take: 15,
    orderBy: { updatedAt: "desc" },
  });

  if (products.length === 0) {
    console.log("No products with stock; nothing to verify.");
    return;
  }

  const samples = products.flatMap((p) => {
    const qtys = [1, Math.min(2, p.stockQty), p.stockQty].filter(
      (q, i, arr) => q >= 1 && arr.indexOf(q) === i,
    );
    return qtys.map((quantity) => ({ productId: p.id, name: p.name, quantity }));
  });

  let checked = 0;
  for (const sample of samples) {
    const single = await computeFifoUnitCost(prisma, sample.productId, sample.quantity);
    const batch = await computeFifoUnitCostsForCheckout(prisma, [
      { productId: sample.productId, quantity: sample.quantity },
    ]);
    const batched = batch.get(sample.productId);
    if (!batched) {
      throw new Error(`Batch map missing product ${sample.productId}`);
    }
    assertEqual(single.unitCost, batched.unitCost, `${sample.name} qty=${sample.quantity} unitCost`);
    assertEqual(single.lineCost, batched.lineCost, `${sample.name} qty=${sample.quantity} lineCost`);
    checked += 1;
  }

  const seenMulti = new Set<string>();
  const multiItems = samples
    .filter((s) => {
      if (seenMulti.has(s.productId)) {
        return false;
      }
      seenMulti.add(s.productId);
      return true;
    })
    .slice(0, 5)
    .map((s) => ({
      productId: s.productId,
      quantity: s.quantity,
    }));
  const multiBatch = await computeFifoUnitCostsForCheckout(prisma, multiItems);
  for (const item of multiItems) {
    const single = await computeFifoUnitCost(prisma, item.productId, item.quantity);
    const batched = multiBatch.get(item.productId)!;
    assertEqual(single.unitCost, batched.unitCost, `multi batch ${item.productId} unitCost`);
    assertEqual(single.lineCost, batched.lineCost, `multi batch ${item.productId} lineCost`);
  }

  console.log(`FIFO batch parity OK (${checked} single + ${multiItems.length} multi-batch checks).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
