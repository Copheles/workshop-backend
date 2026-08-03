import { Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { NotFoundError } from "~/errors/http-errors";

type CreateCustomerInput = {
  name: string;
  phone?: string | null;
  address?: string | null;
  note?: string | null;
  isActive: boolean;
};

type UpdateCustomerInput = Partial<CreateCustomerInput>;

type ListCustomersInput = {
  search?: string;
  contact?: "WITH_PHONE" | "NO_PHONE";
  isActive: boolean;
  page: number;
  limit: number;
};

type ListOutstandingCustomersInput = {
  search?: string;
  page: number;
  limit: number;
};

type OutstandingOrderRow = {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  netTotal: number | string | null;
  paidTotal: number | string | null;
  refundedTotal: number | string | null;
  balanceDue: number | string | null;
  createdAt: Date | string;
};

type OutstandingCountRow = {
  total: bigint | number | null;
};

const customerSelect = {
  id: true,
  name: true,
  phone: true,
  address: true,
  note: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

function normalizeOptionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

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

function buildWhere(input: ListCustomersInput): Prisma.CustomerWhereInput {
  const where: Prisma.CustomerWhereInput = {
    isActive: input.isActive,
  };
  const andFilters: Prisma.CustomerWhereInput[] = [];

  if (input.search) {
    andFilters.push({
      OR: [{ name: { contains: input.search, mode: "insensitive" } }, { phone: { contains: input.search, mode: "insensitive" } }],
    });
  }

  if (input.contact === "WITH_PHONE") {
    andFilters.push({ phone: { not: null } }, { NOT: { phone: "" } });
  } else if (input.contact === "NO_PHONE") {
    andFilters.push({ OR: [{ phone: null }, { phone: "" }] });
  }

  if (andFilters.length > 0) {
    where.AND = andFilters;
  }

  return where;
}

export async function createCustomer(input: CreateCustomerInput) {
  return prisma.customer.create({
    data: {
      name: input.name,
      phone: normalizeOptionalText(input.phone),
      address: normalizeOptionalText(input.address),
      note: normalizeOptionalText(input.note),
      isActive: input.isActive,
    },
    select: customerSelect,
  });
}

export async function listCustomers(input: ListCustomersInput) {
  const where = buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [items, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: [{ name: "asc" }, { createdAt: "desc" }],
      skip,
      take: input.limit,
      select: customerSelect,
    }),
    prisma.customer.count({ where }),
  ]);

  return {
    items,
    meta: {
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}

function outstandingBase(input: ListOutstandingCustomersInput): Prisma.Sql {
  const filters: Prisma.Sql[] = [Prisma.sql`o.status = 'COMPLETED'`, Prisma.sql`o.customerId IS NOT NULL`];
  if (input.search) {
    filters.push(Prisma.sql`(c.name ILIKE ${`%${input.search}%`} OR c.phone ILIKE ${`%${input.search}%`} OR o.invoiceNumber ILIKE ${`%${input.search}%`})`);
  }

  return Prisma.sql`
    FROM "Order" o
    INNER JOIN "Customer" c ON c.id = o.customerId
    LEFT JOIN (
      SELECT orderId, SUM(paidAmount - changeAmount) AS paidTotal
      FROM "Payment"
      GROUP BY orderId
    ) p ON p.orderId = o.id
    LEFT JOIN (
      SELECT orderId, SUM(amount) AS refundedTotal
      FROM "Refund"
      GROUP BY orderId
    ) r ON r.orderId = o.id
    WHERE ${Prisma.join(filters, " AND ")}
      AND (o.netTotal - COALESCE(p.paidTotal, 0) - COALESCE(r.refundedTotal, 0)) > 0
  `;
}

export async function listOutstandingCustomers(input: ListOutstandingCustomersInput) {
  const skip = (input.page - 1) * input.limit;
  const base = outstandingBase(input);

  const [orders, countRows] = await Promise.all([
    prisma.$queryRaw<OutstandingOrderRow[]>`
      SELECT
        o.id AS id,
        o.invoiceNumber AS invoiceNumber,
        o.customerId AS customerId,
        c.name AS customerName,
        c.phone AS customerPhone,
        o.netTotal AS netTotal,
        COALESCE(p.paidTotal, 0) AS paidTotal,
        COALESCE(r.refundedTotal, 0) AS refundedTotal,
        (o.netTotal - COALESCE(p.paidTotal, 0) - COALESCE(r.refundedTotal, 0)) AS balanceDue,
        o.createdAt AS createdAt
      ${base}
      ORDER BY o.createdAt DESC, o.invoiceNumber DESC
      LIMIT ${input.limit} OFFSET ${skip}
    `,
    prisma.$queryRaw<OutstandingCountRow[]>`
      SELECT COUNT(*) AS total
      ${base}
    `,
  ]);

  const total = toNumber(countRows[0]?.total);
  return {
    items: orders.map((order) => ({
      customer: {
        id: order.customerId,
        name: order.customerName,
        phone: order.customerPhone,
      },
      order: {
        id: order.id,
        invoiceNumber: order.invoiceNumber,
        netTotal: roundMoney(toNumber(order.netTotal)),
        paidTotal: roundMoney(toNumber(order.paidTotal)),
        refundedTotal: roundMoney(toNumber(order.refundedTotal)),
        balanceDue: roundMoney(toNumber(order.balanceDue)),
        createdAt: order.createdAt,
      },
    })),
    meta: {
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    },
  };
}

export async function getCustomerById(id: string) {
  const customer = await prisma.customer.findUnique({
    where: { id },
    select: customerSelect,
  });
  if (!customer) {
    throw new NotFoundError("Customer not found");
  }
  return customer;
}

export async function updateCustomer(id: string, input: UpdateCustomerInput) {
  await getCustomerById(id);

  return prisma.customer.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: normalizeOptionalText(input.phone) } : {}),
      ...(input.address !== undefined ? { address: normalizeOptionalText(input.address) } : {}),
      ...(input.note !== undefined ? { note: normalizeOptionalText(input.note) } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    select: customerSelect,
  });
}

export async function deleteCustomer(id: string): Promise<void> {
  await getCustomerById(id);

  await prisma.customer.update({
    where: { id },
    data: { isActive: false },
    select: { id: true },
  });
}
