import { JobCardItemType, OrderStatus, PaymentType, Prisma, StockMovementType } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ConflictError, NotFoundError, ValidationError } from "~/errors/http-errors";
import type { AuthUser } from "~/features/auth/auth.types";
import { toMoney } from "~/utils/money";

type ListOrdersInput = {
  search?: string;
  fromDate?: Date;
  toDate?: Date;
  paymentType?: PaymentType;
  status?: OrderStatus;
  customerId?: string;
  page: number;
  limit: number;
};

type AddOrderPaymentInput = {
  paymentType: PaymentType;
  paidAmount: number;
  note?: string | null;
};

type RefundOrderInput = {
  paymentType: PaymentType;
  note?: string | null;
  items: Array<{
    orderItemId: string;
    quantity: number;
    restock: boolean;
  }>;
};

const orderSummarySelect = {
  id: true,
  invoiceNumber: true,
  customerId: true,
  subtotal: true,
  itemDiscount: true,
  orderDiscount: true,
  deliveryFee: true,
  taxAmount: true,
  netTotal: true,
  notes: true,
  status: true,
  createdAt: true,
  payments: {
    select: {
      paymentType: true,
      paidAmount: true,
      changeAmount: true,
    },
  },
  refunds: {
    select: {
      amount: true,
    },
  },
};

const orderDetailSelect = {
  id: true,
  invoiceNumber: true,
  customerId: true,
  status: true,
  subtotal: true,
  itemDiscount: true,
  orderDiscount: true,
  deliveryFee: true,
  taxAmount: true,
  netTotal: true,
  notes: true,
  createdAt: true,
  createdBy: {
    select: {
      id: true,
      username: true,
      role: true,
    },
  },
  items: {
    select: {
      id: true,
      productId: true,
      productName: true,
      productCode: true,
      unitPrice: true,
      discount: true,
      quantity: true,
      lineTotal: true,
    },
    orderBy: {
      createdAt: "asc" as const,
    },
  },
  payments: {
    select: {
      id: true,
      paymentType: true,
      paidAmount: true,
      changeAmount: true,
      note: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "asc" as const,
    },
  },
  refunds: {
    select: {
      id: true,
      paymentType: true,
      amount: true,
      note: true,
      createdAt: true,
      items: {
        select: {
          id: true,
          orderItemId: true,
          productId: true,
          quantity: true,
          unitRefundAmount: true,
          lineRefundAmount: true,
          restock: true,
        },
      },
    },
    orderBy: {
      createdAt: "asc" as const,
    },
  },
};

type OrderSummary = Awaited<ReturnType<typeof findOrderSummaries>>[number];
type OrderDetail = NonNullable<Awaited<ReturnType<typeof findOrderDetail>>>;
type OrderCustomer = {
  id: string | null;
  name: string;
  phone: string | null;
};

const SHOP_INFO = {
  name: "Cloud POS",
  address: null,
  phone: null,
};

const WALK_IN_CUSTOMER: OrderCustomer = {
  id: null,
  name: "Walk-in Customer",
  phone: null,
};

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

async function findMatchingCustomerIds(search: string): Promise<string[]> {
  const customers = await prisma.customer.findMany({
    where: {
      OR: [{ name: { contains: search, mode: "insensitive" } }, { phone: { contains: search, mode: "insensitive" } }],
    },
    select: {
      id: true,
    },
    take: 100,
  });
  return customers.map((customer) => customer.id);
}

async function getCustomerMap(customerIds: string[]): Promise<Map<string, { id: string; name: string; phone: string | null }>> {
  const uniqueCustomerIds = Array.from(new Set(customerIds.filter(Boolean)));
  if (uniqueCustomerIds.length === 0) {
    return new Map();
  }

  const customers = await prisma.customer.findMany({
    where: {
      id: {
        in: uniqueCustomerIds,
      },
    },
    select: {
      id: true,
      name: true,
      phone: true,
    },
  });

  return new Map(customers.map((customer) => [customer.id, customer]));
}

function getOrderCustomer(customerId: string | null, customerMap: Map<string, { id: string; name: string; phone: string | null }>): OrderCustomer {
  if (!customerId) {
    return WALK_IN_CUSTOMER;
  }

  const customer = customerMap.get(customerId);
  if (!customer) {
    return WALK_IN_CUSTOMER;
  }

  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
  };
}

async function buildWhere(input: ListOrdersInput): Promise<Prisma.OrderWhereInput> {
  const where: Prisma.OrderWhereInput = {
    ...(input.customerId ? { customerId: input.customerId } : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.paymentType ? { payments: { some: { paymentType: input.paymentType } } } : {}),
  };

  if (input.fromDate || input.toDate) {
    where.createdAt = {
      ...(input.fromDate ? { gte: startOfDay(input.fromDate) } : {}),
      ...(input.toDate ? { lt: startOfNextDay(input.toDate) } : {}),
    };
  }

  if (input.search) {
    const matchingCustomerIds = await findMatchingCustomerIds(input.search);
    where.OR = [
      { invoiceNumber: { contains: input.search, mode: "insensitive" } },
      ...(matchingCustomerIds.length > 0 ? [{ customerId: { in: matchingCustomerIds } }] : []),
    ];
  }

  return where;
}

function toSummaryItem(order: OrderSummary, customerMap: Map<string, { id: string; name: string; phone: string | null }>) {
  const customer = getOrderCustomer(order.customerId, customerMap);
  const paymentTotals = getPaymentTotals(order);

  return {
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    customerName: customer.name,
    subtotal: toMoney(order.subtotal),
    itemDiscount: toMoney(order.itemDiscount),
    orderDiscount: toMoney(order.orderDiscount),
    deliveryFee: toMoney(order.deliveryFee),
    taxAmount: toMoney(order.taxAmount),
    netTotal: toMoney(order.netTotal),
    paymentType: order.payments[0]?.paymentType ?? null,
    status: order.status,
    notes: order.notes,
    createdAt: order.createdAt,
    paidTotal: paymentTotals.paidTotal,
    refundedTotal: paymentTotals.refundedTotal,
    balanceDue: paymentTotals.balanceDue,
    paymentStatus: paymentTotals.paymentStatus,
  };
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getPaymentTotals(order: {
  netTotal: unknown;
  payments: Array<{ paidAmount: unknown; changeAmount: unknown }>;
  refunds: Array<{ amount: unknown }>;
}) {
  const paidTotal = roundMoney(
    order.payments.reduce(
      (sum, payment) => sum + toMoney(payment.paidAmount) - toMoney(payment.changeAmount),
      0,
    ),
  );
  const refundedTotal = roundMoney(order.refunds.reduce((sum, refund) => sum + toMoney(refund.amount), 0));
  const balanceDue = roundMoney(Math.max(toMoney(order.netTotal) - paidTotal - refundedTotal, 0));

  return {
    paidTotal,
    refundedTotal,
    balanceDue,
    paymentStatus: balanceDue <= 0 ? "PAID" : paidTotal > 0 ? "PARTIAL" : "UNPAID",
  };
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

function toDetail(order: OrderDetail, customerMap: Map<string, { id: string; name: string; phone: string | null }>) {
  const paymentTotals = getPaymentTotals(order);
  const payments = order.payments.map((payment) => ({
    id: payment.id,
    paymentType: payment.paymentType,
    paidAmount: toMoney(payment.paidAmount),
    changeAmount: toMoney(payment.changeAmount),
    note: payment.note,
    createdAt: payment.createdAt,
  }));
  const refunds = order.refunds.map((refund) => ({
    id: refund.id,
    paymentType: refund.paymentType,
    amount: toMoney(refund.amount),
    note: refund.note,
    createdAt: refund.createdAt,
    items: refund.items.map((item) => ({
      id: item.id,
      orderItemId: item.orderItemId,
      productId: item.productId,
      quantity: item.quantity,
      unitRefundAmount: toMoney(item.unitRefundAmount),
      lineRefundAmount: toMoney(item.lineRefundAmount),
      restock: item.restock,
    })),
  }));

  return {
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    date: order.createdAt,
    cashier: order.createdBy
      ? {
          id: order.createdBy.id,
          username: order.createdBy.username,
          role: order.createdBy.role,
        }
      : null,
    customer: getOrderCustomer(order.customerId, customerMap),
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      productCode: item.productCode,
      unitPrice: toMoney(item.unitPrice),
      discount: toMoney(item.discount),
      quantity: item.quantity,
      lineTotal: toMoney(item.lineTotal),
    })),
    payments,
    payment: payments[0] ?? null,
    refunds,
    ...paymentTotals,
    totals: {
      subtotal: toMoney(order.subtotal),
      itemDiscount: toMoney(order.itemDiscount),
      orderDiscount: toMoney(order.orderDiscount),
      deliveryFee: toMoney(order.deliveryFee),
      taxAmount: toMoney(order.taxAmount),
      netTotal: toMoney(order.netTotal),
    },
    notes: order.notes,
    status: order.status,
  };
}

function toReceipt(order: OrderDetail, customerMap: Map<string, { id: string; name: string; phone: string | null }>) {
  const paymentTotals = getPaymentTotals(order);
  const payments = order.payments.map((payment) => ({
    id: payment.id,
    paymentType: payment.paymentType,
    paidAmount: toMoney(payment.paidAmount),
    changeAmount: toMoney(payment.changeAmount),
    note: payment.note,
    createdAt: payment.createdAt,
  }));
  const refunds = order.refunds.map((refund) => ({
    id: refund.id,
    paymentType: refund.paymentType,
    amount: toMoney(refund.amount),
    note: refund.note,
    createdAt: refund.createdAt,
    items: refund.items.map((item) => ({
      id: item.id,
      orderItemId: item.orderItemId,
      productId: item.productId,
      quantity: item.quantity,
      unitRefundAmount: toMoney(item.unitRefundAmount),
      lineRefundAmount: toMoney(item.lineRefundAmount),
      restock: item.restock,
    })),
  }));

  return {
    shopInfo: SHOP_INFO,
    invoiceNumber: order.invoiceNumber,
    date: order.createdAt,
    cashier: order.createdBy
      ? {
          id: order.createdBy.id,
          username: order.createdBy.username,
          role: order.createdBy.role,
        }
      : null,
    customer: getOrderCustomer(order.customerId, customerMap),
    items: order.items.map((item) => ({
      productName: item.productName,
      productCode: item.productCode,
      quantity: item.quantity,
      unitPrice: toMoney(item.unitPrice),
      discount: toMoney(item.discount),
      totalAmount: toMoney(item.lineTotal),
    })),
    totals: {
      subtotal: toMoney(order.subtotal),
      itemDiscount: toMoney(order.itemDiscount),
      orderDiscount: toMoney(order.orderDiscount),
      deliveryFee: toMoney(order.deliveryFee),
      taxAmount: toMoney(order.taxAmount),
      netTotal: toMoney(order.netTotal),
    },
    payments,
    refunds,
    ...paymentTotals,
    notes: order.notes,
  };
}

async function findOrderSummaries(args: { where: Prisma.OrderWhereInput; skip: number; take: number }) {
  return prisma.order.findMany({
    where: args.where,
    orderBy: { createdAt: "desc" },
    skip: args.skip,
    take: args.take,
    select: orderSummarySelect,
  });
}

async function findOrderDetail(id: string) {
  return prisma.order.findUnique({
    where: { id },
    select: orderDetailSelect,
  });
}

export async function listOrders(input: ListOrdersInput) {
  const where = await buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [items, total] = await Promise.all([
    findOrderSummaries({
      where,
      skip,
      take: input.limit,
    }),
    prisma.order.count({ where }),
  ]);
  const customerMap = await getCustomerMap(items.map((item) => item.customerId).filter((id): id is string => Boolean(id)));

  return {
    items: items.map((item) => toSummaryItem(item, customerMap)),
    meta: {
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}

export async function getOrderById(id: string) {
  const order = await findOrderDetail(id);
  if (!order) {
    throw new NotFoundError("Order not found");
  }
  const customerMap = await getCustomerMap(order.customerId ? [order.customerId] : []);
  return toDetail(order, customerMap);
}

export async function getOrderReceipt(id: string) {
  const order = await findOrderDetail(id);
  if (!order) {
    throw new NotFoundError("Order not found");
  }
  const customerMap = await getCustomerMap(order.customerId ? [order.customerId] : []);
  return toReceipt(order, customerMap);
}

function resolveCreatedById(actor: AuthUser): string | null {
  return actor.role === "staff" && actor.staffId ? actor.staffId : null;
}

export async function updateOrderStatus(
  id: string,
  status: "COMPLETED" | "CANCELLED",
  actor: AuthUser,
) {
  const existing = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      items: {
        select: {
          productId: true,
          quantity: true,
        },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError("Order not found");
  }

  if (existing.status !== OrderStatus.PROCESSING) {
    throw new ConflictError("Only processing orders can be updated");
  }

  if (status === "COMPLETED") {
    await prisma.order.update({
      where: { id },
      data: { status: OrderStatus.COMPLETED },
      select: { id: true },
    });
  } else {
    await prisma.$transaction(async (tx) => {
      for (const item of existing.items) {
        if (!item.productId) {
          continue;
        }
        await tx.product.update({
          where: { id: item.productId },
          data: { stockQty: { increment: item.quantity } },
          select: { id: true },
        });
      }

      await tx.order.update({
        where: { id },
        data: { status: OrderStatus.CANCELLED },
        select: { id: true },
      });
    });
  }

  return getOrderById(id);
}

export async function addOrderPayment(id: string, input: AddOrderPaymentInput, actor: AuthUser) {
  const existing = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      netTotal: true,
      payments: {
        select: {
          paidAmount: true,
          changeAmount: true,
        },
      },
      refunds: {
        select: {
          amount: true,
        },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError("Order not found");
  }
  if (existing.status !== OrderStatus.COMPLETED) {
    throw new ConflictError("Only completed orders can receive payments");
  }

  const totals = getPaymentTotals(existing);
  if (totals.balanceDue <= 0) {
    throw new ConflictError("Order has no balance due");
  }
  if (input.paidAmount > totals.balanceDue) {
    throw new ValidationError({ paidAmount: ["paidAmount must not exceed balanceDue"] });
  }

  await prisma.payment.create({
    data: {
      orderId: id,
      paymentType: input.paymentType,
      paidAmount: input.paidAmount,
      changeAmount: 0,
      note: normalizeOptionalText(input.note),
      createdById: resolveCreatedById(actor),
    },
    select: {
      id: true,
    },
  });

  return getOrderById(id);
}

function getDuplicateOrderItemId(items: RefundOrderInput["items"]): string | null {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.orderItemId)) {
      return item.orderItemId;
    }
    seen.add(item.orderItemId);
  }
  return null;
}

export async function refundOrder(id: string, input: RefundOrderInput, actor: AuthUser) {
  const duplicateOrderItemId = getDuplicateOrderItemId(input.items);
  if (duplicateOrderItemId) {
    throw new ValidationError({ items: [`Duplicate orderItemId is not allowed: ${duplicateOrderItemId}`] });
  }

  const createdById = resolveCreatedById(actor);

  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id },
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        items: {
          select: {
            id: true,
            lineType: true,
            productId: true,
            quantity: true,
            lineTotal: true,
            unitCost: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundError("Order not found");
    }
    if (order.status !== OrderStatus.COMPLETED) {
      throw new ConflictError("Only completed orders can be refunded");
    }

    const orderItemIds = input.items.map((item) => item.orderItemId);
    const refundedRows = await tx.refundItem.groupBy({
      by: ["orderItemId"],
      where: {
        orderItemId: {
          in: orderItemIds,
        },
      },
      _sum: {
        quantity: true,
      },
    });

    const refundedQtyByItemId = new Map(refundedRows.map((row) => [row.orderItemId, row._sum.quantity ?? 0]));
    const orderItemById = new Map(order.items.map((item) => [item.id, item]));
    const refundItems = input.items.map((item) => {
      const orderItem = orderItemById.get(item.orderItemId);
      if (!orderItem) {
        throw new ValidationError({ items: [`orderItemId does not belong to this order: ${item.orderItemId}`] });
      }

      const alreadyRefundedQty = refundedQtyByItemId.get(item.orderItemId) ?? 0;
      const refundableQty = orderItem.quantity - alreadyRefundedQty;
      if (item.quantity > refundableQty) {
        throw new ValidationError({
          items: [`Refund quantity for ${item.orderItemId} must not exceed ${refundableQty}`],
        });
      }

      if (item.restock && (orderItem.lineType === JobCardItemType.LABOR || !orderItem.productId)) {
        throw new ValidationError({
          items: [`Restock is not allowed for labor line: ${item.orderItemId}`],
        });
      }

      const unitRefundAmount = roundMoney(toMoney(orderItem.lineTotal) / orderItem.quantity);
      const lineRefundAmount = roundMoney(unitRefundAmount * item.quantity);
      return {
        orderItem,
        quantity: item.quantity,
        unitRefundAmount,
        lineRefundAmount,
        restock: item.restock,
      };
    });

    const amount = roundMoney(refundItems.reduce((sum, item) => sum + item.lineRefundAmount, 0));
    if (amount <= 0) {
      throw new ValidationError({ items: ["Refund amount must be greater than 0"] });
    }

    const refund = await tx.refund.create({
      data: {
        orderId: id,
        paymentType: input.paymentType,
        amount,
        note: normalizeOptionalText(input.note),
        createdById,
        items: {
          create: refundItems.map((item) => ({
            orderItemId: item.orderItem.id,
            productId: item.orderItem.productId,
            quantity: item.quantity,
            unitRefundAmount: item.unitRefundAmount,
            lineRefundAmount: item.lineRefundAmount,
            restock: item.restock,
          })),
        },
      },
      select: {
        id: true,
      },
    });

    for (const item of refundItems) {
      if (!item.restock || !item.orderItem.productId) {
        continue;
      }
      await tx.product.update({
        where: { id: item.orderItem.productId },
        data: { stockQty: { increment: item.quantity } },
        select: { id: true },
      });
      await tx.stockMovement.create({
        data: {
          productId: item.orderItem.productId,
          type: StockMovementType.OUT_RETURN,
          quantity: item.quantity,
          buyPrice:
            item.orderItem.unitCost == null
              ? null
              : toMoney(item.orderItem.unitCost),
          note: `Refund ${order.invoiceNumber} ${refund.id}`,
          purchaseDate: new Date(),
          createdById,
        },
        select: { id: true },
      });
    }
  });

  return getOrderById(id);
}
