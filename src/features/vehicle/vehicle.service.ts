import { Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ConflictError, NotFoundError, ValidationError } from "~/errors/http-errors";

type CreateVehicleInput = {
  customerId: string;
  plateNumber: string;
  make: string;
  model: string;
  year?: number | null;
  color?: string | null;
  vin?: string | null;
  odometer?: number | null;
  note?: string | null;
  isActive: boolean;
};

type UpdateVehicleInput = Partial<CreateVehicleInput>;

type ListVehiclesInput = {
  search?: string;
  customerId?: string;
  isActive: boolean;
  page: number;
  limit: number;
};

const vehicleSelect = {
  id: true,
  customerId: true,
  plateNumber: true,
  make: true,
  model: true,
  year: true,
  color: true,
  vin: true,
  odometer: true,
  note: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
};

function normalizeOptionalText(value: string | null | undefined): string | null {
  return value ?? null;
}

function normalizePlate(plate: string): string {
  return plate.trim().toUpperCase();
}

async function assertActiveCustomer(customerId: string): Promise<void> {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, isActive: true },
    select: { id: true },
  });
  if (!customer) {
    throw new ValidationError({ customerId: ["customerId must reference an active customer"] });
  }
}

function buildWhere(input: ListVehiclesInput): Prisma.VehicleWhereInput {
  const where: Prisma.VehicleWhereInput = {
    isActive: input.isActive,
    ...(input.customerId ? { customerId: input.customerId } : {}),
  };

  if (input.search) {
    where.OR = [
      { plateNumber: { contains: input.search, mode: "insensitive" } },
      { make: { contains: input.search, mode: "insensitive" } },
      { model: { contains: input.search, mode: "insensitive" } },
      { vin: { contains: input.search, mode: "insensitive" } },
      { customer: { name: { contains: input.search, mode: "insensitive" } } },
    ];
  }

  return where;
}

export async function createVehicle(input: CreateVehicleInput) {
  await assertActiveCustomer(input.customerId);
  const plateNumber = normalizePlate(input.plateNumber);

  try {
    return await prisma.vehicle.create({
      data: {
        customerId: input.customerId,
        plateNumber,
        make: input.make,
        model: input.model,
        year: input.year ?? null,
        color: normalizeOptionalText(input.color),
        vin: normalizeOptionalText(input.vin),
        odometer: input.odometer ?? null,
        note: normalizeOptionalText(input.note),
        isActive: input.isActive,
      },
      select: vehicleSelect,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictError("Plate number already exists");
    }
    throw error;
  }
}

export async function listVehicles(input: ListVehiclesInput) {
  const where = buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [items, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      orderBy: [{ plateNumber: "asc" }, { createdAt: "desc" }],
      skip,
      take: input.limit,
      select: vehicleSelect,
    }),
    prisma.vehicle.count({ where }),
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

export async function getVehicleById(id: string) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    select: vehicleSelect,
  });
  if (!vehicle) {
    throw new NotFoundError("Vehicle not found");
  }
  return vehicle;
}

export async function updateVehicle(id: string, input: UpdateVehicleInput) {
  await getVehicleById(id);
  if (input.customerId) {
    await assertActiveCustomer(input.customerId);
  }

  try {
    return await prisma.vehicle.update({
      where: { id },
      data: {
        ...(input.customerId !== undefined ? { customerId: input.customerId } : {}),
        ...(input.plateNumber !== undefined
          ? { plateNumber: normalizePlate(input.plateNumber) }
          : {}),
        ...(input.make !== undefined ? { make: input.make } : {}),
        ...(input.model !== undefined ? { model: input.model } : {}),
        ...(input.year !== undefined ? { year: input.year ?? null } : {}),
        ...(input.color !== undefined ? { color: normalizeOptionalText(input.color) } : {}),
        ...(input.vin !== undefined ? { vin: normalizeOptionalText(input.vin) } : {}),
        ...(input.odometer !== undefined ? { odometer: input.odometer ?? null } : {}),
        ...(input.note !== undefined ? { note: normalizeOptionalText(input.note) } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      select: vehicleSelect,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ConflictError("Plate number already exists");
    }
    throw error;
  }
}

export async function deleteVehicle(id: string): Promise<void> {
  await getVehicleById(id);
  await prisma.vehicle.update({
    where: { id },
    data: { isActive: false },
    select: { id: true },
  });
}
