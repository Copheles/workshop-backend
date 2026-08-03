import { JobCardItemType, OrderStatus, PaymentType, Prisma, StockMovementType } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ConflictError, NotFoundError, ValidationError } from "~/errors/http-errors";
import { isStaffRole } from "~/features/auth/auth.roles";
import type { AuthUser } from "~/features/auth/auth.types";
import { computeFifoUnitCostsForCheckout } from "~/features/inventory/fifo-cost.service";
import { toMoney } from "~/utils/money";
import { resolveUnitPrice } from "~/utils/wholesale-price";

type CheckoutItemInput = {
  productId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
};

type CheckoutInput = {
  customerId?: string | null;
  items: CheckoutItemInput[];
  status?: "COMPLETED" | "PROCESSING";
  paymentType: PaymentType;
  paidAmount: number;
  orderDiscount: number;
  deliveryFee: number;
  taxAmount: number;
  notes?: string | null;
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
  createdById: true,
  createdAt: true,
  updatedAt: true,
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
    orderBy: { createdAt: "asc" as const },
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
    orderBy: { createdAt: "asc" as const },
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
    orderBy: { createdAt: "asc" as const },
  },
};

function resolveCreatedById(actor: AuthUser): string | null {
  return actor.role === "staff" && actor.staffId ? actor.staffId : null;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatInvoiceDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function getDuplicateProductId(items: CheckoutItemInput[]): string | null {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.productId)) {
      return item.productId;
    }
    seen.add(item.productId);
  }
  return null;
}

async function generateInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
  const prefix = `POS-${formatInvoiceDate(new Date())}-`;
  const latestOrder = await tx.order.findFirst({
    where: {
      invoiceNumber: {
        startsWith: prefix,
      },
    },
    orderBy: {
      invoiceNumber: "desc",
    },
    select: {
      invoiceNumber: true,
    },
  });

  const latestSequence = latestOrder ? Number(latestOrder.invoiceNumber.slice(prefix.length)) : 0;
  const nextSequence = Number.isFinite(latestSequence) ? latestSequence + 1 : 1;
  return `${prefix}${String(nextSequence).padStart(4, "0")}`;
}

export async function checkout(input: CheckoutInput, actor: AuthUser) {
  const duplicateProductId = getDuplicateProductId(input.items);
  if (duplicateProductId) {
    throw new ValidationError({ items: [`Duplicate productId is not allowed: ${duplicateProductId}`] });
  }

  const customerId = normalizeOptionalText(input.customerId);
  const staffCheckout = isStaffRole(actor.role);

  return prisma.$transaction(async (tx) => {
    if (customerId) {
      const customer = await tx.customer.findFirst({
        where: {
          id: customerId,
          isActive: true,
        },
        select: {
          id: true,
        },
      });
      if (!customer) {
        throw new ValidationError({ customerId: ["customerId must reference an active customer"] });
      }
    }

    const productIds = input.items.map((item) => item.productId);
    const products = await tx.product.findMany({
      where: {
        id: {
          in: productIds,
        },
      },
      select: {
        id: true,
        name: true,
        code: true,
        stockQty: true,
        sellingPrice: true,
        wholesaleTiers: {
          select: {
            minQuantity: true,
            unitPrice: true,
          },
          orderBy: {
            minQuantity: "asc",
          },
        },
      },
    });

    const productById = new Map(products.map((product) => [product.id, product]));
    const pricedItems = input.items.map((item) => {
      const product = productById.get(item.productId);
      if (!product) {
        throw new NotFoundError("Product not found");
      }
      if (product.stockQty < item.quantity) {
        throw new ConflictError("Insufficient stock quantity");
      }

      if (!staffCheckout) {
        return item;
      }

      const catalogUnitPrice = resolveUnitPrice(
        toMoney(product.sellingPrice),
        product.wholesaleTiers.map((tier) => ({
          minQuantity: tier.minQuantity,
          unitPrice: toMoney(tier.unitPrice),
        })),
        item.quantity,
      ).unitPrice;

      return {
        ...item,
        unitPrice: catalogUnitPrice,
      };
    });

    const subtotal = roundMoney(
      pricedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    );
    const itemDiscount = roundMoney(
      pricedItems.reduce((sum, item) => sum + item.discount * item.quantity, 0),
    );
    const netTotal = roundMoney(
      Math.max(
        subtotal - itemDiscount - input.orderDiscount + input.deliveryFee + input.taxAmount,
        0,
      ),
    );

    if (input.paidAmount < netTotal) {
      if (!customerId) {
        throw new ValidationError({ customerId: ["customerId is required for credit sales"] });
      }
    }

    const invoiceNumber = await generateInvoiceNumber(tx);
    const createdById = resolveCreatedById(actor);

    const fifoByProduct = await computeFifoUnitCostsForCheckout(
      tx,
      pricedItems.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      })),
    );
    const order = await tx.order.create({
      data: {
        invoiceNumber,
        customerId,
        status: input.status === "PROCESSING" ? OrderStatus.PROCESSING : OrderStatus.COMPLETED,
        subtotal,
        itemDiscount,
        orderDiscount: input.orderDiscount,
        deliveryFee: input.deliveryFee,
        taxAmount: input.taxAmount,
        netTotal,
        notes: normalizeOptionalText(input.notes),
        createdById,
        items: {
          create: pricedItems.map((item) => {
            const product = productById.get(item.productId)!;
            const lineTotal = roundMoney(
              Math.max(item.quantity * item.unitPrice - item.quantity * item.discount, 0),
            );
            const fifo = fifoByProduct.get(item.productId);
            const unitCost =
              fifo && fifo.lineCost > 0 ? fifo.unitCost : null;
            return {
              lineType: JobCardItemType.PART,
              productId: item.productId,
              productName: product.name,
              productCode: product.code,
              unitPrice: item.unitPrice,
              discount: item.discount,
              quantity: item.quantity,
              lineTotal,
              unitCost,
            };
          }),
        },
      },
      select: {
        id: true,
      },
    });

    await tx.payment.create({
      data: {
        orderId: order.id,
        paymentType: input.paymentType,
        paidAmount: input.paidAmount,
        changeAmount: roundMoney(Math.max(input.paidAmount - netTotal, 0)),
        createdById,
      },
      select: {
        id: true,
      },
    });

    const saleMovementAt = new Date();

    for (const item of input.items) {
      await tx.product.update({
        where: {
          id: item.productId,
        },
        data: {
          stockQty: {
            decrement: item.quantity,
          },
        },
        select: {
          id: true,
        },
      });
    }

    if (input.items.length > 0) {
      await tx.stockMovement.createMany({
        data: input.items.map((item) => ({
          productId: item.productId,
          type: StockMovementType.OUT,
          quantity: item.quantity,
          note: `Sale ${invoiceNumber}`,
          purchaseDate: saleMovementAt,
          createdById,
        })),
      });
    }

    return toCheckoutOrder(
      await tx.order.findUniqueOrThrow({
        where: {
          id: order.id,
        },
        select: orderDetailSelect,
      }),
    );
  });
}

function toCheckoutOrder(order: {
  id: string;
  invoiceNumber: string;
  customerId: string | null;
  status: OrderStatus;
  subtotal: unknown;
  itemDiscount: unknown;
  orderDiscount: unknown;
  deliveryFee: unknown;
  taxAmount: unknown;
  netTotal: unknown;
  notes: string | null;
  createdAt: Date;
  items: Array<{
    id: string;
    productId: string | null;
    productName: string;
    productCode: string;
    unitPrice: unknown;
    discount: unknown;
    quantity: number;
    lineTotal: unknown;
  }>;
  payments: Array<{
    id: string;
    paymentType: PaymentType;
    paidAmount: unknown;
    changeAmount: unknown;
    note: string | null;
    createdAt: Date;
  }>;
  refunds: Array<{
    id: string;
    paymentType: PaymentType;
    amount: unknown;
    note: string | null;
    createdAt: Date;
    items: Array<{
      id: string;
      orderItemId: string;
      productId: string | null;
      quantity: number;
      unitRefundAmount: unknown;
      lineRefundAmount: unknown;
      restock: boolean;
    }>;
  }>;
}) {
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
  const paidTotal = roundMoney(payments.reduce((sum, payment) => sum + payment.paidAmount - payment.changeAmount, 0));
  const refundedTotal = roundMoney(refunds.reduce((sum, refund) => sum + refund.amount, 0));
  const balanceDue = roundMoney(Math.max(toMoney(order.netTotal) - paidTotal - refundedTotal, 0));

  return {
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    date: order.createdAt,
    createdAt: order.createdAt,
    customerId: order.customerId,
    status: order.status,
    subtotal: toMoney(order.subtotal),
    itemDiscount: toMoney(order.itemDiscount),
    orderDiscount: toMoney(order.orderDiscount),
    deliveryFee: toMoney(order.deliveryFee),
    taxAmount: toMoney(order.taxAmount),
    netTotal: toMoney(order.netTotal),
    notes: order.notes,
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
    payment: payments[0] ?? null,
    payments,
    refunds,
    paidTotal,
    refundedTotal,
    balanceDue,
    paymentStatus: balanceDue <= 0 ? "PAID" : paidTotal > 0 ? "PARTIAL" : "UNPAID",
    totals: {
      subtotal: toMoney(order.subtotal),
      itemDiscount: toMoney(order.itemDiscount),
      orderDiscount: toMoney(order.orderDiscount),
      deliveryFee: toMoney(order.deliveryFee),
      taxAmount: toMoney(order.taxAmount),
      netTotal: toMoney(order.netTotal),
    },
  };
}
