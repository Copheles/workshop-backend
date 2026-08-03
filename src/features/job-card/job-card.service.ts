import {
  JobCardItemType,
  JobCardStatus,
  OrderStatus,
  PaymentType,
  Prisma,
  ProductType,
  StockMovementType,
} from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ConflictError, NotFoundError, ValidationError } from "~/errors/http-errors";
import type { AuthUser } from "~/features/auth/auth.types";
import { computeFifoUnitCost } from "~/features/inventory/fifo-cost.service";
import { toMoney } from "~/utils/money";

type CreateJobCardInput = {
  customerId: string;
  vehicleId: string;
  complaint: string;
  diagnosis?: string | null;
  notes?: string | null;
  odometerIn?: number | null;
  status: JobCardStatus;
};

type CreateJobCardIntakeInput = {
  plateNumber: string;
  customerName: string;
  customerPhone?: string | null;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  color?: string | null;
  vin?: string | null;
  complaint: string;
  diagnosis?: string | null;
  notes?: string | null;
  odometerIn?: number | null;
  status: JobCardStatus;
};

type UpdateJobCardInput = {
  complaint?: string;
  diagnosis?: string | null;
  notes?: string | null;
  odometerIn?: number | null;
  odometerOut?: number | null;
  orderDiscount?: number;
  taxAmount?: number;
  status?: Exclude<JobCardStatus, "INVOICED">;
};

type ListJobCardsInput = {
  search?: string;
  customerId?: string;
  vehicleId?: string;
  status?: JobCardStatus;
  fromDate?: Date;
  toDate?: Date;
  historyOnly: boolean;
  page: number;
  limit: number;
};

type AddJobCardItemInput = {
  itemType: JobCardItemType;
  productId?: string;
  serviceCatalogId?: string;
  quantity: number;
  unitPrice?: number;
  discount: number;
};

type UpdateJobCardItemInput = {
  quantity?: number;
  unitPrice?: number;
  discount?: number;
};

type InvoiceJobCardInput = {
  paymentType: PaymentType;
  paidAmount: number;
  orderDiscount?: number;
  taxAmount?: number;
  notes?: string | null;
  status: "COMPLETED" | "PROCESSING";
};

const jobCardItemSelect = {
  id: true,
  jobCardId: true,
  itemType: true,
  productId: true,
  serviceCatalogId: true,
  name: true,
  code: true,
  unitPrice: true,
  discount: true,
  quantity: true,
  lineTotal: true,
  unitCost: true,
  createdAt: true,
};

const jobCardSelect = {
  id: true,
  jobNumber: true,
  customerId: true,
  vehicleId: true,
  status: true,
  complaint: true,
  diagnosis: true,
  notes: true,
  odometerIn: true,
  odometerOut: true,
  subtotal: true,
  itemDiscount: true,
  orderDiscount: true,
  taxAmount: true,
  netTotal: true,
  orderId: true,
  openedAt: true,
  completedAt: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
  vehicle: {
    select: {
      id: true,
      plateNumber: true,
      make: true,
      model: true,
      year: true,
      color: true,
    },
  },
  order: {
    select: {
      id: true,
      invoiceNumber: true,
      netTotal: true,
      status: true,
      createdAt: true,
    },
  },
  items: {
    select: jobCardItemSelect,
    orderBy: { createdAt: "asc" as const },
  },
  createdBy: {
    select: {
      id: true,
      username: true,
      role: true,
    },
  },
};

function resolveCreatedById(actor: AuthUser): string | null {
  return actor.role === "staff" && actor.staffId ? actor.staffId : null;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

function normalizePlate(plate: string): string {
  return plate.trim().toUpperCase();
}

function normalizePhone(phone: string | null | undefined): string | null {
  const trimmed = phone?.trim();
  return trimmed ? trimmed : null;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatDatePrefix(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function lineTotalOf(quantity: number, unitPrice: number, discount: number): number {
  return roundMoney(Math.max(quantity * unitPrice - quantity * discount, 0));
}

function mapItem(item: {
  id: string;
  jobCardId: string;
  itemType: JobCardItemType;
  productId: string | null;
  serviceCatalogId: string | null;
  name: string;
  code: string;
  unitPrice: unknown;
  discount: unknown;
  quantity: number;
  lineTotal: unknown;
  unitCost: unknown;
  createdAt: Date;
}) {
  return {
    ...item,
    unitPrice: toMoney(item.unitPrice),
    discount: toMoney(item.discount),
    lineTotal: toMoney(item.lineTotal),
    unitCost: item.unitCost == null ? null : toMoney(item.unitCost),
  };
}

function mapJobCard(job: {
  id: string;
  jobNumber: string;
  customerId: string;
  vehicleId: string;
  status: JobCardStatus;
  complaint: string;
  diagnosis: string | null;
  notes: string | null;
  odometerIn: number | null;
  odometerOut: number | null;
  subtotal: unknown;
  itemDiscount: unknown;
  orderDiscount: unknown;
  taxAmount: unknown;
  netTotal: unknown;
  orderId: string | null;
  openedAt: Date;
  completedAt: Date | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
  customer: { id: string; name: string; phone: string | null };
  vehicle: {
    id: string;
    plateNumber: string;
    make: string;
    model: string;
    year: number | null;
    color: string | null;
  };
  order: {
    id: string;
    invoiceNumber: string;
    netTotal: unknown;
    status: OrderStatus;
    createdAt: Date;
  } | null;
  items: Array<Parameters<typeof mapItem>[0]>;
  createdBy: { id: string; username: string; role: string } | null;
}) {
  return {
    ...job,
    subtotal: toMoney(job.subtotal),
    itemDiscount: toMoney(job.itemDiscount),
    orderDiscount: toMoney(job.orderDiscount),
    taxAmount: toMoney(job.taxAmount),
    netTotal: toMoney(job.netTotal),
    items: job.items.map(mapItem),
    order: job.order
      ? {
          ...job.order,
          netTotal: toMoney(job.order.netTotal),
        }
      : null,
  };
}

async function generateJobNumber(tx: Prisma.TransactionClient): Promise<string> {
  const prefix = `JC-${formatDatePrefix(new Date())}-`;
  const latest = await tx.jobCard.findFirst({
    where: { jobNumber: { startsWith: prefix } },
    orderBy: { jobNumber: "desc" },
    select: { jobNumber: true },
  });
  const latestSequence = latest ? Number(latest.jobNumber.slice(prefix.length)) : 0;
  const nextSequence = Number.isFinite(latestSequence) ? latestSequence + 1 : 1;
  return `${prefix}${String(nextSequence).padStart(4, "0")}`;
}

async function generateInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
  const prefix = `POS-${formatDatePrefix(new Date())}-`;
  const latestOrder = await tx.order.findFirst({
    where: { invoiceNumber: { startsWith: prefix } },
    orderBy: { invoiceNumber: "desc" },
    select: { invoiceNumber: true },
  });
  const latestSequence = latestOrder
    ? Number(latestOrder.invoiceNumber.slice(prefix.length))
    : 0;
  const nextSequence = Number.isFinite(latestSequence) ? latestSequence + 1 : 1;
  return `${prefix}${String(nextSequence).padStart(4, "0")}`;
}

async function recalculateTotals(
  tx: Prisma.TransactionClient,
  jobCardId: string,
  orderDiscount?: number,
  taxAmount?: number,
) {
  const job = await tx.jobCard.findUniqueOrThrow({
    where: { id: jobCardId },
    select: {
      orderDiscount: true,
      taxAmount: true,
      items: {
        select: {
          unitPrice: true,
          discount: true,
          quantity: true,
          lineTotal: true,
        },
      },
    },
  });

  const subtotal = roundMoney(
    job.items.reduce((sum, item) => sum + toMoney(item.unitPrice) * item.quantity, 0),
  );
  const itemDiscount = roundMoney(
    job.items.reduce((sum, item) => sum + toMoney(item.discount) * item.quantity, 0),
  );
  const nextOrderDiscount =
    orderDiscount !== undefined ? orderDiscount : toMoney(job.orderDiscount);
  const nextTaxAmount = taxAmount !== undefined ? taxAmount : toMoney(job.taxAmount);
  const netTotal = roundMoney(
    Math.max(subtotal - itemDiscount - nextOrderDiscount + nextTaxAmount, 0),
  );

  await tx.jobCard.update({
    where: { id: jobCardId },
    data: {
      subtotal,
      itemDiscount,
      orderDiscount: nextOrderDiscount,
      taxAmount: nextTaxAmount,
      netTotal,
    },
    select: { id: true },
  });
}

function assertEditable(status: JobCardStatus): void {
  if (status === JobCardStatus.INVOICED || status === JobCardStatus.CANCELLED) {
    throw new ConflictError("Job card can no longer be edited");
  }
}

function buildWhere(input: ListJobCardsInput): Prisma.JobCardWhereInput {
  const where: Prisma.JobCardWhereInput = {
    ...(input.customerId ? { customerId: input.customerId } : {}),
    ...(input.vehicleId ? { vehicleId: input.vehicleId } : {}),
    ...(input.status ? { status: input.status } : {}),
  };

  if (input.historyOnly) {
    where.status = { in: [JobCardStatus.COMPLETED, JobCardStatus.INVOICED] };
  }

  if (input.fromDate || input.toDate) {
    where.openedAt = {
      ...(input.fromDate ? { gte: input.fromDate } : {}),
      ...(input.toDate ? { lte: input.toDate } : {}),
    };
  }

  if (input.search) {
    where.OR = [
      { jobNumber: { contains: input.search, mode: "insensitive" } },
      { complaint: { contains: input.search, mode: "insensitive" } },
      { customer: { name: { contains: input.search, mode: "insensitive" } } },
      { vehicle: { plateNumber: { contains: input.search, mode: "insensitive" } } },
      { vehicle: { make: { contains: input.search, mode: "insensitive" } } },
      { vehicle: { model: { contains: input.search, mode: "insensitive" } } },
    ];
  }

  return where;
}

export async function createJobCard(input: CreateJobCardInput, actor: AuthUser) {
  const customer = await prisma.customer.findFirst({
    where: { id: input.customerId, isActive: true },
    select: { id: true },
  });
  if (!customer) {
    throw new ValidationError({ customerId: ["customerId must reference an active customer"] });
  }

  const vehicle = await prisma.vehicle.findFirst({
    where: {
      id: input.vehicleId,
      customerId: input.customerId,
      isActive: true,
    },
    select: { id: true },
  });
  if (!vehicle) {
    throw new ValidationError({
      vehicleId: ["vehicleId must reference an active vehicle for this customer"],
    });
  }

  const created = await prisma.$transaction(async (tx) => {
    const jobNumber = await generateJobNumber(tx);
    return tx.jobCard.create({
      data: {
        jobNumber,
        customerId: input.customerId,
        vehicleId: input.vehicleId,
        complaint: input.complaint,
        diagnosis: normalizeOptionalText(input.diagnosis),
        notes: normalizeOptionalText(input.notes),
        odometerIn: input.odometerIn ?? null,
        status: input.status,
        createdById: resolveCreatedById(actor),
      },
      select: jobCardSelect,
    });
  });

  return mapJobCard(created);
}

export async function createJobCardIntake(
  input: CreateJobCardIntakeInput,
  actor: AuthUser,
) {
  const plateNumber = normalizePlate(input.plateNumber);
  const createdById = resolveCreatedById(actor);

  const created = await prisma.$transaction(async (tx) => {
    const existingVehicle = await tx.vehicle.findUnique({
      where: { plateNumber },
      select: { id: true, customerId: true, isActive: true },
    });

    let customerId: string;
    let vehicleId: string;

    if (existingVehicle) {
      if (!existingVehicle.isActive) {
        throw new ConflictError(
          "Vehicle with this plate is inactive. Reactivate it in Vehicles admin.",
        );
      }
      customerId = existingVehicle.customerId;
      vehicleId = existingVehicle.id;
      if (input.odometerIn != null && input.odometerIn > 0) {
        await tx.vehicle.update({
          where: { id: vehicleId },
          data: { odometer: input.odometerIn },
          select: { id: true },
        });
      }
    } else {
      const make = input.make?.trim() ?? "";
      const model = input.model?.trim() ?? "";
      const fieldErrors: Record<string, string[]> = {};
      if (!make) {
        fieldErrors.make = ["make is required for a new vehicle"];
      }
      if (!model) {
        fieldErrors.model = ["model is required for a new vehicle"];
      }
      if (Object.keys(fieldErrors).length > 0) {
        throw new ValidationError(fieldErrors);
      }

      const phone = normalizePhone(input.customerPhone);
      let customer = phone
        ? await tx.customer.findFirst({
            where: { isActive: true, phone },
            select: { id: true },
          })
        : null;

      if (!customer) {
        customer = await tx.customer.create({
          data: {
            name: input.customerName.trim(),
            phone,
            isActive: true,
          },
          select: { id: true },
        });
      }

      customerId = customer.id;

      try {
        const vehicle = await tx.vehicle.create({
          data: {
            customerId,
            plateNumber,
            make,
            model,
            year: input.year ?? null,
            color: normalizeOptionalText(input.color),
            vin: normalizeOptionalText(input.vin),
            odometer: input.odometerIn ?? null,
            isActive: true,
          },
          select: { id: true },
        });
        vehicleId = vehicle.id;
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          throw new ConflictError("Plate number already exists");
        }
        throw error;
      }
    }

    const jobNumber = await generateJobNumber(tx);
    return tx.jobCard.create({
      data: {
        jobNumber,
        customerId,
        vehicleId,
        complaint: input.complaint,
        diagnosis: normalizeOptionalText(input.diagnosis),
        notes: normalizeOptionalText(input.notes),
        odometerIn: input.odometerIn ?? null,
        status: input.status,
        createdById,
      },
      select: jobCardSelect,
    });
  });

  return mapJobCard(created);
}

export async function listJobCards(input: ListJobCardsInput) {
  const where = buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [items, total] = await Promise.all([
    prisma.jobCard.findMany({
      where,
      orderBy: [{ openedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: input.limit,
      select: jobCardSelect,
    }),
    prisma.jobCard.count({ where }),
  ]);

  return {
    items: items.map(mapJobCard),
    meta: {
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}

export async function getJobCardById(id: string) {
  const job = await prisma.jobCard.findUnique({
    where: { id },
    select: jobCardSelect,
  });
  if (!job) {
    throw new NotFoundError("Job card not found");
  }
  return mapJobCard(job);
}

export async function updateJobCard(
  id: string,
  input: UpdateJobCardInput,
  actor?: AuthUser,
) {
  const existing = await prisma.jobCard.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) {
    throw new NotFoundError("Job card not found");
  }
  assertEditable(existing.status);

  if (input.status === JobCardStatus.CANCELLED) {
    await cancelJobCard(id, actor);
    return getJobCardById(id);
  }

  const completedAt =
    input.status === JobCardStatus.COMPLETED ? new Date() : undefined;

  await prisma.$transaction(async (tx) => {
    await tx.jobCard.update({
      where: { id },
      data: {
        ...(input.complaint !== undefined ? { complaint: input.complaint } : {}),
        ...(input.diagnosis !== undefined
          ? { diagnosis: normalizeOptionalText(input.diagnosis) }
          : {}),
        ...(input.notes !== undefined ? { notes: normalizeOptionalText(input.notes) } : {}),
        ...(input.odometerIn !== undefined ? { odometerIn: input.odometerIn ?? null } : {}),
        ...(input.odometerOut !== undefined
          ? { odometerOut: input.odometerOut ?? null }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(completedAt ? { completedAt } : {}),
      },
      select: { id: true },
    });

    if (input.orderDiscount !== undefined || input.taxAmount !== undefined) {
      await recalculateTotals(tx, id, input.orderDiscount, input.taxAmount);
    }
  });

  return getJobCardById(id);
}

async function returnPartStock(
  tx: Prisma.TransactionClient,
  item: {
    productId: string | null;
    quantity: number;
    unitCost: unknown;
    name: string;
  },
  jobNumber: string,
  createdById: string | null,
) {
  if (!item.productId) {
    return;
  }

  await tx.product.update({
    where: { id: item.productId },
    data: { stockQty: { increment: item.quantity } },
    select: { id: true },
  });

  await tx.stockMovement.create({
    data: {
      productId: item.productId,
      type: StockMovementType.OUT_RETURN,
      quantity: item.quantity,
      buyPrice: item.unitCost == null ? null : toMoney(item.unitCost),
      note: `Job ${jobNumber} cancel/remove: ${item.name}`,
      createdById,
    },
    select: { id: true },
  });
}

export async function cancelJobCard(id: string, actor?: AuthUser) {
  const job = await prisma.jobCard.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      jobNumber: true,
      items: {
        select: {
          itemType: true,
          productId: true,
          quantity: true,
          unitCost: true,
          name: true,
        },
      },
    },
  });
  if (!job) {
    throw new NotFoundError("Job card not found");
  }
  if (job.status === JobCardStatus.INVOICED) {
    throw new ConflictError("Invoiced job cards cannot be cancelled");
  }
  if (job.status === JobCardStatus.CANCELLED) {
    return getJobCardById(id);
  }

  const createdById = actor ? resolveCreatedById(actor) : null;

  await prisma.$transaction(async (tx) => {
    for (const item of job.items) {
      if (item.itemType === JobCardItemType.PART) {
        await returnPartStock(tx, item, job.jobNumber, createdById);
      }
    }

    await tx.jobCard.update({
      where: { id },
      data: { status: JobCardStatus.CANCELLED },
      select: { id: true },
    });
  });

  return getJobCardById(id);
}

export async function addJobCardItem(
  jobCardId: string,
  input: AddJobCardItemInput,
  actor: AuthUser,
) {
  const job = await prisma.jobCard.findUnique({
    where: { id: jobCardId },
    select: { id: true, status: true, jobNumber: true },
  });
  if (!job) {
    throw new NotFoundError("Job card not found");
  }
  assertEditable(job.status);

  const createdById = resolveCreatedById(actor);

  await prisma.$transaction(async (tx) => {
    if (input.itemType === JobCardItemType.PART) {
      const product = await tx.product.findFirst({
        where: { id: input.productId, isActive: true },
        select: {
          id: true,
          name: true,
          code: true,
          sellingPrice: true,
          stockQty: true,
          type: true,
          discount: true,
        },
      });
      if (!product) {
        throw new NotFoundError("Product not found");
      }
      if (product.type === ProductType.STOCK_CONTROL && product.stockQty < input.quantity) {
        throw new ConflictError("Insufficient stock quantity");
      }

      const unitPrice =
        input.unitPrice !== undefined ? input.unitPrice : toMoney(product.sellingPrice);
      const discount = input.discount;
      const fifo = await computeFifoUnitCost(tx, product.id, input.quantity);
      const unitCost = fifo.lineCost > 0 ? fifo.unitCost : null;

      await tx.jobCardItem.create({
        data: {
          jobCardId,
          itemType: JobCardItemType.PART,
          productId: product.id,
          name: product.name,
          code: product.code,
          unitPrice,
          discount,
          quantity: input.quantity,
          lineTotal: lineTotalOf(input.quantity, unitPrice, discount),
          unitCost,
        },
        select: { id: true },
      });

      await tx.product.update({
        where: { id: product.id },
        data: { stockQty: { decrement: input.quantity } },
        select: { id: true },
      });

      await tx.stockMovement.create({
        data: {
          productId: product.id,
          type: StockMovementType.OUT,
          quantity: input.quantity,
          note: `Job ${job.jobNumber}`,
          createdById,
        },
        select: { id: true },
      });
    } else {
      const catalog = await tx.serviceCatalog.findFirst({
        where: { id: input.serviceCatalogId, isActive: true },
        select: {
          id: true,
          name: true,
          code: true,
          sellingPrice: true,
        },
      });
      if (!catalog) {
        throw new NotFoundError("Service catalog item not found");
      }

      const unitPrice =
        input.unitPrice !== undefined ? input.unitPrice : toMoney(catalog.sellingPrice);
      const discount = input.discount;

      await tx.jobCardItem.create({
        data: {
          jobCardId,
          itemType: JobCardItemType.LABOR,
          productId: null,
          serviceCatalogId: catalog.id,
          name: catalog.name,
          code: catalog.code,
          unitPrice,
          discount,
          quantity: input.quantity,
          lineTotal: lineTotalOf(input.quantity, unitPrice, discount),
          unitCost: 0,
        },
        select: { id: true },
      });
    }

    await recalculateTotals(tx, jobCardId);
  });

  return getJobCardById(jobCardId);
}

export async function updateJobCardItem(
  jobCardId: string,
  itemId: string,
  input: UpdateJobCardItemInput,
  actor: AuthUser,
) {
  const job = await prisma.jobCard.findUnique({
    where: { id: jobCardId },
    select: { id: true, status: true, jobNumber: true },
  });
  if (!job) {
    throw new NotFoundError("Job card not found");
  }
  assertEditable(job.status);

  const item = await prisma.jobCardItem.findFirst({
    where: { id: itemId, jobCardId },
    select: {
      id: true,
      itemType: true,
      productId: true,
      quantity: true,
      unitPrice: true,
      discount: true,
      unitCost: true,
      name: true,
    },
  });
  if (!item) {
    throw new NotFoundError("Job card item not found");
  }

  const nextQuantity = input.quantity ?? item.quantity;
  const nextUnitPrice =
    input.unitPrice !== undefined ? input.unitPrice : toMoney(item.unitPrice);
  const nextDiscount =
    input.discount !== undefined ? input.discount : toMoney(item.discount);
  const createdById = resolveCreatedById(actor);

  await prisma.$transaction(async (tx) => {
    if (
      item.itemType === JobCardItemType.PART &&
      item.productId &&
      nextQuantity !== item.quantity
    ) {
      const delta = nextQuantity - item.quantity;
      if (delta > 0) {
        const product = await tx.product.findUniqueOrThrow({
          where: { id: item.productId },
          select: { stockQty: true },
        });
        if (product.stockQty < delta) {
          throw new ConflictError("Insufficient stock quantity");
        }
        const fifo = await computeFifoUnitCost(tx, item.productId, delta);
        await tx.product.update({
          where: { id: item.productId },
          data: { stockQty: { decrement: delta } },
          select: { id: true },
        });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            type: StockMovementType.OUT,
            quantity: delta,
            note: `Job ${job.jobNumber} qty increase`,
            createdById,
          },
          select: { id: true },
        });
        const prevCost = item.unitCost == null ? 0 : toMoney(item.unitCost) * item.quantity;
        const addedCost = fifo.lineCost;
        const blendedUnitCost =
          nextQuantity > 0 ? roundMoney((prevCost + addedCost) / nextQuantity) : null;
        await tx.jobCardItem.update({
          where: { id: itemId },
          data: {
            quantity: nextQuantity,
            unitPrice: nextUnitPrice,
            discount: nextDiscount,
            lineTotal: lineTotalOf(nextQuantity, nextUnitPrice, nextDiscount),
            unitCost: blendedUnitCost,
          },
          select: { id: true },
        });
      } else {
        const returnQty = Math.abs(delta);
        await returnPartStock(
          tx,
          {
            productId: item.productId,
            quantity: returnQty,
            unitCost: item.unitCost,
            name: item.name,
          },
          job.jobNumber,
          createdById,
        );
        await tx.jobCardItem.update({
          where: { id: itemId },
          data: {
            quantity: nextQuantity,
            unitPrice: nextUnitPrice,
            discount: nextDiscount,
            lineTotal: lineTotalOf(nextQuantity, nextUnitPrice, nextDiscount),
          },
          select: { id: true },
        });
      }
    } else {
      await tx.jobCardItem.update({
        where: { id: itemId },
        data: {
          quantity: nextQuantity,
          unitPrice: nextUnitPrice,
          discount: nextDiscount,
          lineTotal: lineTotalOf(nextQuantity, nextUnitPrice, nextDiscount),
        },
        select: { id: true },
      });
    }

    await recalculateTotals(tx, jobCardId);
  });

  return getJobCardById(jobCardId);
}

export async function removeJobCardItem(
  jobCardId: string,
  itemId: string,
  actor: AuthUser,
) {
  const job = await prisma.jobCard.findUnique({
    where: { id: jobCardId },
    select: { id: true, status: true, jobNumber: true },
  });
  if (!job) {
    throw new NotFoundError("Job card not found");
  }
  assertEditable(job.status);

  const item = await prisma.jobCardItem.findFirst({
    where: { id: itemId, jobCardId },
    select: {
      id: true,
      itemType: true,
      productId: true,
      quantity: true,
      unitCost: true,
      name: true,
    },
  });
  if (!item) {
    throw new NotFoundError("Job card item not found");
  }

  const createdById = resolveCreatedById(actor);

  await prisma.$transaction(async (tx) => {
    if (item.itemType === JobCardItemType.PART) {
      await returnPartStock(tx, item, job.jobNumber, createdById);
    }
    await tx.jobCardItem.delete({
      where: { id: itemId },
      select: { id: true },
    });
    await recalculateTotals(tx, jobCardId);
  });

  return getJobCardById(jobCardId);
}

export async function invoiceJobCard(
  jobCardId: string,
  input: InvoiceJobCardInput,
  actor: AuthUser,
) {
  const createdById = resolveCreatedById(actor);

  return prisma.$transaction(async (tx) => {
    const job = await tx.jobCard.findUnique({
      where: { id: jobCardId },
      select: {
        id: true,
        jobNumber: true,
        customerId: true,
        status: true,
        orderId: true,
        orderDiscount: true,
        taxAmount: true,
        notes: true,
        items: {
          select: {
            productId: true,
            serviceCatalogId: true,
            itemType: true,
            name: true,
            code: true,
            unitPrice: true,
            discount: true,
            quantity: true,
            lineTotal: true,
            unitCost: true,
          },
        },
      },
    });

    if (!job) {
      throw new NotFoundError("Job card not found");
    }
    if (job.status === JobCardStatus.INVOICED || job.orderId) {
      throw new ConflictError("Job card is already invoiced");
    }
    if (job.status === JobCardStatus.CANCELLED) {
      throw new ConflictError("Cancelled job cards cannot be invoiced");
    }
    if (job.items.length === 0) {
      throw new ValidationError({ items: ["Add at least one part or labor item before invoicing"] });
    }

    for (const item of job.items) {
      if (item.itemType === JobCardItemType.PART && !item.productId) {
        throw new ConflictError(`Part line "${item.name}" is missing a product link`);
      }
      if (item.itemType === JobCardItemType.LABOR && !item.serviceCatalogId) {
        throw new ConflictError(`Labor line "${item.name}" is missing a service catalog link`);
      }
    }

    const orderDiscount =
      input.orderDiscount !== undefined ? input.orderDiscount : toMoney(job.orderDiscount);
    const taxAmount = input.taxAmount !== undefined ? input.taxAmount : toMoney(job.taxAmount);

    const subtotal = roundMoney(
      job.items.reduce((sum, item) => sum + toMoney(item.unitPrice) * item.quantity, 0),
    );
    const itemDiscount = roundMoney(
      job.items.reduce((sum, item) => sum + toMoney(item.discount) * item.quantity, 0),
    );
    const netTotal = roundMoney(
      Math.max(subtotal - itemDiscount - orderDiscount + taxAmount, 0),
    );

    if (input.paidAmount < netTotal && !job.customerId) {
      throw new ValidationError({ customerId: ["customerId is required for credit sales"] });
    }

    const invoiceNumber = await generateInvoiceNumber(tx);
    const notes =
      normalizeOptionalText(input.notes) ??
      `Invoice for job ${job.jobNumber}${job.notes ? ` — ${job.notes}` : ""}`;

    const order = await tx.order.create({
      data: {
        invoiceNumber,
        customerId: job.customerId,
        status:
          input.status === "PROCESSING" ? OrderStatus.PROCESSING : OrderStatus.COMPLETED,
        subtotal,
        itemDiscount,
        orderDiscount,
        deliveryFee: 0,
        taxAmount,
        netTotal,
        notes,
        createdById,
        items: {
          create: job.items.map((item) => {
            const isLabor = item.itemType === JobCardItemType.LABOR;
            return {
              lineType: item.itemType,
              productId: isLabor ? null : item.productId,
              serviceCatalogId: isLabor ? item.serviceCatalogId : null,
              productName: item.name,
              productCode: item.code,
              unitPrice: toMoney(item.unitPrice),
              discount: toMoney(item.discount),
              quantity: item.quantity,
              lineTotal: toMoney(item.lineTotal),
              unitCost: isLabor
                ? 0
                : item.unitCost == null
                  ? null
                  : toMoney(item.unitCost),
            };
          }),
        },
      },
      select: {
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
        },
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
      select: { id: true },
    });

    await tx.jobCard.update({
      where: { id: jobCardId },
      data: {
        status: JobCardStatus.INVOICED,
        orderId: order.id,
        orderDiscount,
        taxAmount,
        subtotal,
        itemDiscount,
        netTotal,
        completedAt: new Date(),
      },
      select: { id: true },
    });

    const refreshed = await tx.order.findUniqueOrThrow({
      where: { id: order.id },
      select: {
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
          orderBy: { createdAt: "asc" },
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
          orderBy: { createdAt: "asc" },
        },
      },
    });

    const payments = refreshed.payments.map((payment) => ({
      id: payment.id,
      paymentType: payment.paymentType,
      paidAmount: toMoney(payment.paidAmount),
      changeAmount: toMoney(payment.changeAmount),
      note: payment.note,
      createdAt: payment.createdAt,
    }));
    const paidTotal = roundMoney(
      payments.reduce((sum, payment) => sum + payment.paidAmount - payment.changeAmount, 0),
    );
    const balanceDue = roundMoney(Math.max(toMoney(refreshed.netTotal) - paidTotal, 0));

    return {
      order: {
        id: refreshed.id,
        invoiceNumber: refreshed.invoiceNumber,
        date: refreshed.createdAt,
        createdAt: refreshed.createdAt,
        customerId: refreshed.customerId,
        status: refreshed.status,
        subtotal: toMoney(refreshed.subtotal),
        itemDiscount: toMoney(refreshed.itemDiscount),
        orderDiscount: toMoney(refreshed.orderDiscount),
        deliveryFee: toMoney(refreshed.deliveryFee),
        taxAmount: toMoney(refreshed.taxAmount),
        netTotal: toMoney(refreshed.netTotal),
        notes: refreshed.notes,
        items: refreshed.items.map((item) => ({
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
        paidTotal,
        refundedTotal: 0,
        balanceDue,
        paymentStatus: balanceDue <= 0 ? "PAID" : paidTotal > 0 ? "PARTIAL" : "UNPAID",
      },
    };
  }).then(async (result) => ({
    jobCard: await getJobCardById(jobCardId),
    order: result.order,
  }));
}
