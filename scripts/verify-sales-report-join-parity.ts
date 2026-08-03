/**
 * Compares legacy unbounded JOIN subqueries vs bounded baseFrom in getSalesReport.
 * Run from backend/: npx tsx scripts/verify-sales-report-join-parity.ts
 */
import "dotenv/config";

import { PaymentType, Prisma } from "../generated/prisma/client";
import { getSalesReport } from "../src/features/report/sales-report.service";
import { prisma } from "../src/db/client";

type SalesReportQuery = {
  fromDate?: Date;
  toDate?: Date;
  topCategoryId?: string;
  subCategoryId?: string;
  productId?: string;
  paymentType?: PaymentType;
  page: number;
  limit: number;
};

type SalesReportRow = {
  productId: string;
  productName: string;
  productCode: string;
  categoryName: string | null;
  soldQty: bigint | number | null;
  grossAmount: number | string | null;
  discountAmount: number | string | null;
  netAmount: number | string | null;
  averageBuyPrice: number | string | null;
  estimatedProfit: number | string | null;
};

function toNumber(value: bigint | number | string | null | undefined): number {
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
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

function buildWhere(input: SalesReportQuery): Prisma.Sql {
  const conditions: Prisma.Sql[] = [Prisma.sql`o.status = 'COMPLETED'`];
  if (input.fromDate) {
    conditions.push(Prisma.sql`o.createdAt >= ${startOfDay(input.fromDate)}`);
  }
  if (input.toDate) {
    conditions.push(Prisma.sql`o.createdAt < ${startOfNextDay(input.toDate)}`);
  }
  if (input.topCategoryId) {
    conditions.push(Prisma.sql`p.topCategoryId = ${input.topCategoryId}`);
  }
  if (input.subCategoryId) {
    conditions.push(Prisma.sql`p.subCategoryId = ${input.subCategoryId}`);
  }
  if (input.productId) {
    conditions.push(Prisma.sql`oi.productId = ${input.productId}`);
  }
  if (input.paymentType) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "Payment" pay
      WHERE pay.orderId = o.id AND pay.paymentType = ${input.paymentType}
    )`);
  }
  return Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`;
}

function legacyBaseFrom(where: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    FROM "OrderItem" oi
    INNER JOIN "Order" o ON o.id = oi.orderId
    INNER JOIN "Product" p ON p.id = oi.productId
    LEFT JOIN "Category" subCategory ON subCategory.id = p.subCategoryId
    LEFT JOIN (
      SELECT
        orderItemId,
        SUM(quantity) AS refundedQty,
        SUM(lineRefundAmount) AS refundedAmount
      FROM "RefundItem"
      GROUP BY orderItemId
    ) ri ON ri.orderItemId = oi.id
    LEFT JOIN (
      SELECT
        productId,
        SUM(CAST(buyPrice AS NUMERIC) * quantity) / SUM(quantity) AS averageBuyPrice
      FROM "StockMovement"
      WHERE type = 'IN' AND buyPrice IS NOT NULL
      GROUP BY productId
    ) productCost ON productCost.productId = oi.productId
    ${where}
  `;
}

async function getSalesReportLegacy(input: SalesReportQuery) {
  const where = buildWhere(input);
  const from = legacyBaseFrom(where);
  const skip = (input.page - 1) * input.limit;

  const groupedSelect = Prisma.sql`
    SELECT
      oi.productId AS productId,
      oi.productName AS productName,
      oi.productCode AS productCode,
      subCategory.name AS categoryName,
      SUM(oi.quantity - COALESCE(ri.refundedQty, 0)) AS soldQty,
      SUM((oi.quantity - COALESCE(ri.refundedQty, 0)) * oi.unitPrice) AS grossAmount,
      SUM((oi.quantity - COALESCE(ri.refundedQty, 0)) * oi.discount) AS discountAmount,
      SUM(oi.lineTotal - COALESCE(ri.refundedAmount, 0)) AS netAmount,
      CASE
        WHEN SUM(oi.quantity - COALESCE(ri.refundedQty, 0)) = 0 THEN 0
        ELSE SUM(
          (oi.quantity - COALESCE(ri.refundedQty, 0)) *
          COALESCE(
            NULLIF(CAST(oi.unitCost AS NUMERIC), 0),
            productCost.averageBuyPrice,
            0
          )
        ) / SUM(oi.quantity - COALESCE(ri.refundedQty, 0))
      END AS averageBuyPrice,
      SUM(oi.lineTotal - COALESCE(ri.refundedAmount, 0))
        - SUM(
          (oi.quantity - COALESCE(ri.refundedQty, 0)) *
          COALESCE(
            NULLIF(CAST(oi.unitCost AS NUMERIC), 0),
            productCost.averageBuyPrice,
            0
          )
        ) AS estimatedProfit
    ${from}
    GROUP BY oi.productId, oi.productName, oi.productCode, subCategory.name
  `;

  const [items, countRows, summaryRows] = await Promise.all([
    prisma.$queryRaw<SalesReportRow[]>`
      ${groupedSelect}
      ORDER BY netAmount DESC, productName ASC, productId ASC
      LIMIT ${input.limit} OFFSET ${skip}
    `,
    prisma.$queryRaw<{ total: bigint | number | null }[]>`
      SELECT COUNT(*) AS total
      FROM (${groupedSelect}) groupedSales
    `,
    prisma.$queryRaw<
      {
        totalSoldQty: bigint | number | null;
        totalGrossAmount: number | string | null;
        totalDiscountAmount: number | string | null;
        totalNetAmount: number | string | null;
        totalEstimatedProfit: number | string | null;
      }[]
    >`
      SELECT
        COALESCE(SUM(soldQty), 0) AS totalSoldQty,
        COALESCE(SUM(grossAmount), 0) AS totalGrossAmount,
        COALESCE(SUM(discountAmount), 0) AS totalDiscountAmount,
        COALESCE(SUM(netAmount), 0) AS totalNetAmount,
        COALESCE(SUM(estimatedProfit), 0) AS totalEstimatedProfit
      FROM (${groupedSelect}) groupedSales
    `,
  ]);

  const total = toNumber(countRows[0]?.total);
  const summaryRow = summaryRows[0];

  return {
    items: items.map((row) => ({
      productId: row.productId,
      productName: row.productName,
      productCode: row.productCode,
      categoryName: row.categoryName,
      soldQty: toNumber(row.soldQty),
      grossAmount: roundMoney(toNumber(row.grossAmount)),
      discountAmount: roundMoney(toNumber(row.discountAmount)),
      netAmount: roundMoney(toNumber(row.netAmount)),
      averageBuyPrice: roundMoney(toNumber(row.averageBuyPrice)),
      estimatedProfit: roundMoney(toNumber(row.estimatedProfit)),
    })),
    summary: {
      soldQty: toNumber(summaryRow?.totalSoldQty),
      grossAmount: roundMoney(toNumber(summaryRow?.totalGrossAmount)),
      discountAmount: roundMoney(toNumber(summaryRow?.totalDiscountAmount)),
      netAmount: roundMoney(toNumber(summaryRow?.totalNetAmount)),
      estimatedProfit: roundMoney(toNumber(summaryRow?.totalEstimatedProfit)),
    },
    meta: {
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}

function assertEqual(a: unknown, b: unknown, label: string): void {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`${label} mismatch\nlegacy: ${JSON.stringify(a)}\nnew: ${JSON.stringify(b)}`);
  }
}

async function main(): Promise<void> {
  const base = { page: 1, limit: 5000 };
  const cases: Array<{ label: string; input: SalesReportQuery }> = [
    { label: "all-time", input: { ...base } },
    {
      label: "jul-2026",
      input: { ...base, fromDate: new Date("2026-07-01"), toDate: new Date("2026-07-31") },
    },
    { label: "jul-31", input: { ...base, fromDate: new Date("2026-07-31"), toDate: new Date("2026-07-31") } },
    { label: "empty-day", input: { ...base, fromDate: new Date("2020-01-01"), toDate: new Date("2020-01-01") } },
  ];

  for (const { label, input } of cases) {
    const [legacy, current] = await Promise.all([
      getSalesReportLegacy(input),
      getSalesReport(input),
    ]);
    assertEqual(legacy, current, label);
    console.log(`OK ${label} (${current.meta.total} products)`);
  }

  console.log("Sales report JOIN bounds parity OK.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
