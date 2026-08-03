/**
 * Compares legacy payment findMany+merge vs payment.groupBy aggregation.
 * Run from backend/: npx tsx scripts/verify-cash-summary-payment-parity.ts
 */
import "dotenv/config";

import { OrderStatus, Prisma } from "../generated/prisma/client";
import { prisma } from "../src/db/client";

function toNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string") return Number(value);
  if (value && typeof value === "object" && "toNumber" in value && typeof value.toNumber === "function") {
    return value.toNumber();
  }
  return 0;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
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

type Query = {
  date?: Date;
  fromDate?: Date;
  toDate?: Date;
};

function buildPaymentWhere(input: Query): Prisma.PaymentWhereInput {
  const where: Prisma.PaymentWhereInput = {
    order: { status: OrderStatus.COMPLETED },
  };
  if (input.date) {
    where.createdAt = { gte: startOfDay(input.date), lt: startOfNextDay(input.date) };
    return where;
  }
  if (input.fromDate || input.toDate) {
    where.createdAt = {
      ...(input.fromDate ? { gte: input.fromDate } : {}),
      ...(input.toDate ? { lte: input.toDate } : {}),
    };
  }
  return where;
}

type PaymentItem = { paymentType: string; amount: number; count: number };

function mergePaymentItemsLegacy(items: PaymentItem[]): PaymentItem[] {
  const byPaymentType = new Map<string, PaymentItem>();
  for (const item of items) {
    const existing = byPaymentType.get(item.paymentType);
    if (existing) {
      existing.amount = roundMoney(existing.amount + item.amount);
      existing.count += item.count;
    } else {
      byPaymentType.set(item.paymentType, { ...item });
    }
  }
  return Array.from(byPaymentType.values()).sort((a, b) => a.paymentType.localeCompare(b.paymentType));
}

async function legacyPaymentItems(where: Prisma.PaymentWhereInput): Promise<PaymentItem[]> {
  const rows = await prisma.payment.findMany({
    where,
    select: { paymentType: true, paidAmount: true, changeAmount: true },
    orderBy: { paymentType: "asc" },
  });
  return mergePaymentItemsLegacy(
    rows.map((row) => ({
      paymentType: row.paymentType,
      amount: roundMoney(toNumber(row.paidAmount) - toNumber(row.changeAmount)),
      count: 1,
    })),
  );
}

async function groupByPaymentItems(where: Prisma.PaymentWhereInput): Promise<PaymentItem[]> {
  const rows = await prisma.payment.groupBy({
    by: ["paymentType"],
    where,
    _sum: { paidAmount: true, changeAmount: true },
    _count: { _all: true },
    orderBy: { paymentType: "asc" },
  });
  return rows.map((row) => ({
    paymentType: row.paymentType,
    amount: roundMoney(toNumber(row._sum.paidAmount) - toNumber(row._sum.changeAmount)),
    count: row._count._all,
  }));
}

function assertEqual(a: PaymentItem[], b: PaymentItem[], label: string): void {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`${label} mismatch\nlegacy: ${JSON.stringify(a)}\ngroupBy: ${JSON.stringify(b)}`);
  }
}

async function main(): Promise<void> {
  const cases: Array<{ label: string; query: Query }> = [
    { label: "all-time", query: {} },
    { label: "jul-2026", query: { fromDate: new Date("2026-07-01"), toDate: new Date("2026-07-31T23:59:59") } },
    { label: "jul-31", query: { date: new Date("2026-07-31") } },
    { label: "empty-day", query: { date: new Date("2020-01-01") } },
  ];

  for (const { label, query } of cases) {
    const where = buildPaymentWhere(query);
    const [legacy, grouped] = await Promise.all([
      legacyPaymentItems(where),
      groupByPaymentItems(where),
    ]);
    assertEqual(legacy, grouped, label);
    console.log(`OK ${label} (${grouped.length} payment types)`);
  }

  console.log("Payment aggregation parity OK.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
