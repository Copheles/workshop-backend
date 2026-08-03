import { OrderStatus, Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";

type CashSummaryQuery = {
  date?: Date;
  fromDate?: Date;
  toDate?: Date;
  cashierId?: string;
};

type PaymentGroupByRow = {
  paymentType: string;
  _sum: {
    paidAmount: Prisma.Decimal | null;
    changeAmount: Prisma.Decimal | null;
  };
  _count: {
    _all: number;
  };
};

type ExpenseSummaryRow = {
  paymentType: string;
  _sum: {
    amount: Prisma.Decimal | null;
  };
  _count: {
    _all: number;
  };
};

type RefundSummaryRow = {
  paymentType: string;
  _sum: {
    amount: Prisma.Decimal | null;
  };
  _count: {
    _all: number;
  };
};

function toNumber(value: unknown): number {
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "string") {
    return Number(value);
  }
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

function buildOrderWhere(input: CashSummaryQuery): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {
    status: OrderStatus.COMPLETED,
    ...(input.cashierId ? { createdById: input.cashierId } : {}),
  };

  if (input.date) {
    where.createdAt = {
      gte: startOfDay(input.date),
      lt: startOfNextDay(input.date),
    };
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

function buildExpenseWhere(input: CashSummaryQuery): Prisma.ExpenseWhereInput {
  const where: Prisma.ExpenseWhereInput = {
    ...(input.cashierId ? { createdById: input.cashierId } : {}),
  };

  if (input.date) {
    where.expenseDate = {
      gte: startOfDay(input.date),
      lt: startOfNextDay(input.date),
    };
    return where;
  }

  if (input.fromDate || input.toDate) {
    where.expenseDate = {
      ...(input.fromDate ? { gte: input.fromDate } : {}),
      ...(input.toDate ? { lte: input.toDate } : {}),
    };
  }

  return where;
}

function buildPaymentWhere(input: CashSummaryQuery): Prisma.PaymentWhereInput {
  const where: Prisma.PaymentWhereInput = {
    order: {
      status: OrderStatus.COMPLETED,
    },
    ...(input.cashierId ? { createdById: input.cashierId } : {}),
  };

  if (input.date) {
    where.createdAt = {
      gte: startOfDay(input.date),
      lt: startOfNextDay(input.date),
    };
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

function buildRefundWhere(input: CashSummaryQuery): Prisma.RefundWhereInput {
  const where: Prisma.RefundWhereInput = {
    order: {
      status: OrderStatus.COMPLETED,
    },
    ...(input.cashierId ? { createdById: input.cashierId } : {}),
  };

  if (input.date) {
    where.createdAt = {
      gte: startOfDay(input.date),
      lt: startOfNextDay(input.date),
    };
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

function toPaymentGroupSummary(row: PaymentGroupByRow) {
  return {
    paymentType: row.paymentType,
    amount: roundMoney(toNumber(row._sum.paidAmount) - toNumber(row._sum.changeAmount)),
    count: row._count._all,
  };
}

function toExpenseSummary(row: ExpenseSummaryRow) {
  return {
    paymentType: row.paymentType,
    amount: roundMoney(toNumber(row._sum.amount)),
    count: row._count._all,
  };
}

function toRefundSummary(row: RefundSummaryRow) {
  return {
    paymentType: row.paymentType,
    amount: roundMoney(toNumber(row._sum.amount)),
    count: row._count._all,
  };
}

export async function getCashSummary(input: CashSummaryQuery) {
  const orderWhere = buildOrderWhere(input);
  const expenseWhere = buildExpenseWhere(input);
  const paymentWhere = buildPaymentWhere(input);
  const refundWhere = buildRefundWhere(input);

  const [
    orderAggregate,
    orderCount,
    itemAggregate,
    paymentSummary,
    refundAggregate,
    refundSummary,
    expenseAggregate,
    expenseSummary,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: orderWhere,
      _sum: {
        subtotal: true,
        itemDiscount: true,
        orderDiscount: true,
        deliveryFee: true,
        taxAmount: true,
        netTotal: true,
      },
    }),
    prisma.order.count({
      where: orderWhere,
    }),
    prisma.orderItem.aggregate({
      where: {
        order: orderWhere,
      },
      _sum: {
        quantity: true,
      },
    }),
    prisma.payment.groupBy({
      by: ["paymentType"],
      where: paymentWhere,
      _sum: {
        paidAmount: true,
        changeAmount: true,
      },
      _count: {
        _all: true,
      },
      orderBy: {
        paymentType: "asc",
      },
    }),
    prisma.refund.aggregate({
      where: refundWhere,
      _sum: {
        amount: true,
      },
    }),
    prisma.refund.groupBy({
      by: ["paymentType"],
      where: refundWhere,
      _sum: {
        amount: true,
      },
      _count: {
        _all: true,
      },
      orderBy: {
        paymentType: "asc",
      },
    }),
    prisma.expense.aggregate({
      where: expenseWhere,
      _sum: {
        amount: true,
      },
    }),
    prisma.expense.groupBy({
      by: ["paymentType"],
      where: expenseWhere,
      _sum: {
        amount: true,
      },
      _count: {
        _all: true,
      },
      orderBy: {
        paymentType: "asc",
      },
    }),
  ]);

  const paymentItems = paymentSummary.map(toPaymentGroupSummary);
  const refundItems = refundSummary.map(toRefundSummary);
  const expenseItems = expenseSummary.map(toExpenseSummary);
  const cashSales = paymentItems.find((item) => item.paymentType === "CASH")?.amount ?? 0;
  const cashRefunds = refundItems.find((item) => item.paymentType === "CASH")?.amount ?? 0;
  const cashExpenses = expenseItems.find((item) => item.paymentType === "CASH")?.amount ?? 0;

  return {
    salesTotal: roundMoney(toNumber(orderAggregate._sum.subtotal)),
    itemDiscount: roundMoney(toNumber(orderAggregate._sum.itemDiscount)),
    orderDiscount: roundMoney(toNumber(orderAggregate._sum.orderDiscount)),
    deliveryFee: roundMoney(toNumber(orderAggregate._sum.deliveryFee)),
    taxAmount: roundMoney(toNumber(orderAggregate._sum.taxAmount)),
    netSalesTotal: roundMoney(toNumber(orderAggregate._sum.netTotal)),
    orderCount,
    soldItemQty: toNumber(itemAggregate._sum.quantity),
    totalRefunds: roundMoney(toNumber(refundAggregate._sum.amount)),
    refundSummary: refundItems,
    totalExpenses: roundMoney(toNumber(expenseAggregate._sum.amount)),
    expenseSummary: expenseItems,
    totalServiceFees: 0,
    cashInHand: roundMoney(cashSales - cashRefunds - cashExpenses),
    paymentSummary: paymentItems,
  };
}
