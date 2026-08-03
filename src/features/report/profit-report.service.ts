import { OrderStatus, Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";

type ProfitReportQuery = {
  fromDate?: Date;
  toDate?: Date;
};

function toNumber(value: unknown): number {
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  if (
    value &&
    typeof value === "object" &&
    "toNumber" in value &&
    typeof value.toNumber === "function"
  ) {
    return (value as { toNumber: () => number }).toNumber();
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

function buildOrderWhere(input: ProfitReportQuery): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {
    status: OrderStatus.COMPLETED,
  };

  if (input.fromDate || input.toDate) {
    where.createdAt = {
      ...(input.fromDate ? { gte: startOfDay(input.fromDate) } : {}),
      ...(input.toDate ? { lt: startOfNextDay(input.toDate) } : {}),
    };
  }

  return where;
}

function buildExpenseWhere(input: ProfitReportQuery): Prisma.ExpenseWhereInput {
  const where: Prisma.ExpenseWhereInput = {};

  if (input.fromDate || input.toDate) {
    where.expenseDate = {
      ...(input.fromDate ? { gte: startOfDay(input.fromDate) } : {}),
      ...(input.toDate ? { lt: startOfNextDay(input.toDate) } : {}),
    };
  }

  return where;
}

export async function getProfitReport(input: ProfitReportQuery) {
  const orderWhere = buildOrderWhere(input);
  const expenseWhere = buildExpenseWhere(input);

  const [orderAggregate, orderCount, cogsRows, expenseAggregate, refundAggregate] =
    await Promise.all([
      prisma.order.aggregate({
        where: orderWhere,
        _sum: {
          netTotal: true,
          subtotal: true,
          itemDiscount: true,
          orderDiscount: true,
          taxAmount: true,
        },
      }),
      prisma.order.count({ where: orderWhere }),
      prisma.$queryRaw<Array<{ cogs: number | string | null }>>`
        SELECT COALESCE(SUM(oi.quantity * COALESCE(oi.unitCost, 0)), 0) AS cogs
        FROM OrderItem oi
        INNER JOIN "Order" o ON o.id = oi.orderId
        WHERE o.status = 'COMPLETED'
        ${
          input.fromDate
            ? Prisma.sql`AND o.createdAt >= ${startOfDay(input.fromDate)}`
            : Prisma.empty
        }
        ${
          input.toDate
            ? Prisma.sql`AND o.createdAt < ${startOfNextDay(input.toDate)}`
            : Prisma.empty
        }
      `,
      prisma.expense.aggregate({
        where: expenseWhere,
        _sum: { amount: true },
      }),
      prisma.refund.aggregate({
        where: {
          order: orderWhere,
        },
        _sum: { amount: true },
      }),
    ]);

  const revenue = roundMoney(toNumber(orderAggregate._sum.netTotal));
  const refunds = roundMoney(toNumber(refundAggregate._sum.amount));
  const netRevenue = roundMoney(Math.max(revenue - refunds, 0));
  const cogs = roundMoney(toNumber(cogsRows[0]?.cogs));
  const expenses = roundMoney(toNumber(expenseAggregate._sum.amount));
  const grossProfit = roundMoney(netRevenue - cogs);
  const netProfit = roundMoney(grossProfit - expenses);

  return {
    fromDate: input.fromDate ?? null,
    toDate: input.toDate ?? null,
    orderCount,
    revenue,
    refunds,
    netRevenue,
    cogs,
    grossProfit,
    expenses,
    netProfit,
    totals: {
      subtotal: roundMoney(toNumber(orderAggregate._sum.subtotal)),
      itemDiscount: roundMoney(toNumber(orderAggregate._sum.itemDiscount)),
      orderDiscount: roundMoney(toNumber(orderAggregate._sum.orderDiscount)),
      taxAmount: roundMoney(toNumber(orderAggregate._sum.taxAmount)),
    },
  };
}
