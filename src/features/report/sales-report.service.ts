import { PaymentType, Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";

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

type SalesReportSummaryRow = {
  totalSoldQty: bigint | number | null;
  totalGrossAmount: number | string | null;
  totalDiscountAmount: number | string | null;
  totalNetAmount: number | string | null;
  totalEstimatedProfit: number | string | null;
};

type SalesReportCountRow = {
  total: bigint | number | null;
};

function toNumber(value: bigint | number | string | null | undefined): number {
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "string") {
    return Number(value);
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

function buildWhere(input: SalesReportQuery): Prisma.Sql {
  const conditions: Prisma.Sql[] = [Prisma.sql`o.status = 'COMPLETED'`];

  if (input.fromDate) {
    conditions.push(Prisma.sql`o.createdAt >= ${startOfDay(input.fromDate)}`);
  }
  if (input.toDate) {
    conditions.push(Prisma.sql`o.createdAt < ${startOfNextDay(input.toDate)}`);
  }
  if (input.topCategoryId) {
    conditions.push(Prisma.sql`(p.topCategoryId = ${input.topCategoryId} AND oi.lineType = 'PART')`);
  }
  if (input.subCategoryId) {
    conditions.push(Prisma.sql`(p.subCategoryId = ${input.subCategoryId} AND oi.lineType = 'PART')`);
  }
  if (input.productId) {
    conditions.push(
      Prisma.sql`(oi.productId = ${input.productId} OR oi.serviceCatalogId = ${input.productId})`,
    );
  }
  if (input.paymentType) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "Payment" pay
      WHERE pay.orderId = o.id AND pay.paymentType = ${input.paymentType}
    )`);
  }

  return Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`;
}

function hasOrderDateFilter(input: SalesReportQuery): boolean {
  return input.fromDate != null || input.toDate != null;
}

function buildOrderCreatedAtConditions(
  input: SalesReportQuery,
  alias: "o" | "o2",
): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [];
  if (input.fromDate) {
    conditions.push(
      alias === "o"
        ? Prisma.sql`o.createdAt >= ${startOfDay(input.fromDate)}`
        : Prisma.sql`o2.createdAt >= ${startOfDay(input.fromDate)}`,
    );
  }
  if (input.toDate) {
    conditions.push(
      alias === "o"
        ? Prisma.sql`o.createdAt < ${startOfNextDay(input.toDate)}`
        : Prisma.sql`o2.createdAt < ${startOfNextDay(input.toDate)}`,
    );
  }
  return conditions;
}

function refundItemsJoin(input: SalesReportQuery): Prisma.Sql {
  if (!hasOrderDateFilter(input)) {
    return Prisma.sql`
      LEFT JOIN (
        SELECT
          orderItemId,
          SUM(quantity) AS refundedQty,
          SUM(lineRefundAmount) AS refundedAmount
        FROM "RefundItem"
        GROUP BY orderItemId
      ) ri ON ri.orderItemId = oi.id
    `;
  }

  const orderDateConditions = buildOrderCreatedAtConditions(input, "o");
  return Prisma.sql`
    LEFT JOIN (
      SELECT
        ri2.orderItemId AS orderItemId,
        SUM(ri2.quantity) AS refundedQty,
        SUM(ri2.lineRefundAmount) AS refundedAmount
      FROM "RefundItem" ri2
      INNER JOIN "Refund" r ON r.id = ri2.refundId
      INNER JOIN "Order" o ON o.id = r.orderId
      WHERE ${Prisma.join(orderDateConditions, " AND ")}
      GROUP BY ri2.orderItemId
    ) ri ON ri.orderItemId = oi.id
  `;
}

function productCostJoin(input: SalesReportQuery): Prisma.Sql {
  if (!hasOrderDateFilter(input)) {
    return Prisma.sql`
      LEFT JOIN (
        SELECT
          productId,
          SUM(CAST(buyPrice AS NUMERIC) * quantity) / SUM(quantity) AS averageBuyPrice
        FROM "StockMovement"
        WHERE type = 'IN' AND buyPrice IS NOT NULL
        GROUP BY productId
      ) productCost ON productCost.productId = oi.productId
    `;
  }

  const soldProductConditions: Prisma.Sql[] = [
    Prisma.sql`o2.status = 'COMPLETED'`,
    ...buildOrderCreatedAtConditions(input, "o2"),
  ];

  return Prisma.sql`
    LEFT JOIN (
      SELECT
        productId,
        SUM(CAST(buyPrice AS NUMERIC) * quantity) / SUM(quantity) AS averageBuyPrice
      FROM "StockMovement"
      WHERE type = 'IN' AND buyPrice IS NOT NULL
        AND productId IN (
          SELECT DISTINCT oi2.productId
          FROM "OrderItem" oi2
          INNER JOIN "Order" o2 ON o2.id = oi2.orderId
          WHERE oi2.productId IS NOT NULL
            AND ${Prisma.join(soldProductConditions, " AND ")}
        )
      GROUP BY productId
    ) productCost ON productCost.productId = oi.productId
  `;
}

function baseFrom(where: Prisma.Sql, input: SalesReportQuery): Prisma.Sql {
  return Prisma.sql`
    FROM "OrderItem" oi
    INNER JOIN "Order" o ON o.id = oi.orderId
    LEFT JOIN "Product" p ON p.id = oi.productId
    LEFT JOIN "Category" subCategory ON subCategory.id = p.subCategoryId
    ${refundItemsJoin(input)}
    ${productCostJoin(input)}
    ${where}
  `;
}

function toItem(row: SalesReportRow) {
  const soldQty = toNumber(row.soldQty);
  const grossAmount = roundMoney(toNumber(row.grossAmount));
  const discountAmount = roundMoney(toNumber(row.discountAmount));
  const netAmount = roundMoney(toNumber(row.netAmount));
  const averageBuyPrice = roundMoney(toNumber(row.averageBuyPrice));
  const estimatedProfit = roundMoney(toNumber(row.estimatedProfit));

  return {
    productId: row.productId,
    productName: row.productName,
    productCode: row.productCode,
    categoryName: row.categoryName,
    soldQty,
    grossAmount,
    discountAmount,
    netAmount,
    averageBuyPrice,
    estimatedProfit,
  };
}

function toSummary(row: SalesReportSummaryRow | undefined) {
  return {
    soldQty: toNumber(row?.totalSoldQty),
    grossAmount: roundMoney(toNumber(row?.totalGrossAmount)),
    discountAmount: roundMoney(toNumber(row?.totalDiscountAmount)),
    netAmount: roundMoney(toNumber(row?.totalNetAmount)),
    estimatedProfit: roundMoney(toNumber(row?.totalEstimatedProfit)),
  };
}

export async function getSalesReport(input: SalesReportQuery) {
  const where = buildWhere(input);
  const from = baseFrom(where, input);
  const skip = (input.page - 1) * input.limit;

  const groupedSelect = Prisma.sql`
    SELECT
      COALESCE(oi.productId, oi.serviceCatalogId) AS productId,
      oi.productName AS productName,
      oi.productCode AS productCode,
      CASE WHEN oi.lineType = 'LABOR' THEN 'Labor' ELSE subCategory.name END AS categoryName,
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
    GROUP BY COALESCE(oi.productId, oi.serviceCatalogId), oi.productName, oi.productCode, oi.lineType, subCategory.name
  `;

  const [items, countRows, summaryRows] = await Promise.all([
    prisma.$queryRaw<SalesReportRow[]>`
      ${groupedSelect}
      ORDER BY netAmount DESC, productName ASC, productId ASC
      LIMIT ${input.limit} OFFSET ${skip}
    `,
    prisma.$queryRaw<SalesReportCountRow[]>`
      SELECT COUNT(*) AS total
      FROM (${groupedSelect}) groupedSales
    `,
    prisma.$queryRaw<SalesReportSummaryRow[]>`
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

  return {
    items: items.map(toItem),
    summary: toSummary(summaryRows[0]),
    meta: {
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}
