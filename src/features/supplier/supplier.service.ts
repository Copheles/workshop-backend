import { Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { NotFoundError } from "~/errors/http-errors";

type CreateSupplierInput = {
  name: string;
  phone?: string | null;
  address?: string | null;
  note?: string | null;
  isActive: boolean;
};

type UpdateSupplierInput = Partial<CreateSupplierInput>;

type ListSuppliersInput = {
  search?: string;
  contact?: "WITH_PHONE" | "NO_PHONE";
  isActive: boolean;
  page: number;
  limit: number;
};

const supplierSelect = {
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

function buildWhere(input: ListSuppliersInput): Prisma.SupplierWhereInput {
  const where: Prisma.SupplierWhereInput = {
    isActive: input.isActive,
  };
  const andFilters: Prisma.SupplierWhereInput[] = [];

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

export async function createSupplier(input: CreateSupplierInput) {
  return prisma.supplier.create({
    data: {
      name: input.name,
      phone: normalizeOptionalText(input.phone),
      address: normalizeOptionalText(input.address),
      note: normalizeOptionalText(input.note),
      isActive: input.isActive,
    },
    select: supplierSelect,
  });
}

export async function listSuppliers(input: ListSuppliersInput) {
  const where = buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [items, total] = await Promise.all([
    prisma.supplier.findMany({
      where,
      orderBy: [{ name: "asc" }, { createdAt: "desc" }],
      skip,
      take: input.limit,
      select: supplierSelect,
    }),
    prisma.supplier.count({ where }),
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

export async function getSupplierById(id: string) {
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    select: supplierSelect,
  });
  if (!supplier) {
    throw new NotFoundError("Supplier not found");
  }
  return supplier;
}

export async function updateSupplier(id: string, input: UpdateSupplierInput) {
  await getSupplierById(id);

  return prisma.supplier.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: normalizeOptionalText(input.phone) } : {}),
      ...(input.address !== undefined ? { address: normalizeOptionalText(input.address) } : {}),
      ...(input.note !== undefined ? { note: normalizeOptionalText(input.note) } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    select: supplierSelect,
  });
}

export async function deleteSupplier(id: string): Promise<void> {
  await getSupplierById(id);

  await prisma.supplier.update({
    where: { id },
    data: { isActive: false },
    select: { id: true },
  });
}
