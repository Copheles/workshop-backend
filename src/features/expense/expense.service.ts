import { PaymentType, Prisma } from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { NotFoundError } from "~/errors/http-errors";
import type { AuthUser } from "~/features/auth/auth.types";

type CreateExpenseInput = {
  name: string;
  amount: number;
  category?: string | null;
  paymentType: PaymentType;
  expenseDate: Date;
  note?: string | null;
};

type UpdateExpenseInput = Partial<CreateExpenseInput>;

type ListExpensesInput = {
  fromDate?: Date;
  toDate?: Date;
  paymentType?: PaymentType;
  category?: string;
  search?: string;
  page: number;
  limit: number;
};

const expenseSelect = {
  id: true,
  name: true,
  amount: true,
  category: true,
  paymentType: true,
  expenseDate: true,
  note: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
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

function buildWhere(input: ListExpensesInput): Prisma.ExpenseWhereInput {
  const where: Prisma.ExpenseWhereInput = {
    ...(input.paymentType ? { paymentType: input.paymentType } : {}),
    ...(input.category ? { category: input.category } : {}),
  };

  if (input.fromDate || input.toDate) {
    where.expenseDate = {
      ...(input.fromDate ? { gte: input.fromDate } : {}),
      ...(input.toDate ? { lte: input.toDate } : {}),
    };
  }

  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: "insensitive" } },
      { category: { contains: input.search, mode: "insensitive" } },
      { note: { contains: input.search, mode: "insensitive" } },
    ];
  }

  return where;
}

export async function createExpense(input: CreateExpenseInput, actor: AuthUser) {
  return prisma.expense.create({
    data: {
      name: input.name,
      amount: input.amount,
      category: normalizeOptionalText(input.category),
      paymentType: input.paymentType,
      expenseDate: input.expenseDate,
      note: normalizeOptionalText(input.note),
      createdById: resolveCreatedById(actor),
    },
    select: expenseSelect,
  });
}

export async function listExpenses(input: ListExpensesInput) {
  const where = buildWhere(input);
  const skip = (input.page - 1) * input.limit;

  const [items, total] = await Promise.all([
    prisma.expense.findMany({
      where,
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      skip,
      take: input.limit,
      select: expenseSelect,
    }),
    prisma.expense.count({ where }),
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

export async function getExpenseById(id: string) {
  const expense = await prisma.expense.findUnique({
    where: { id },
    select: expenseSelect,
  });
  if (!expense) {
    throw new NotFoundError("Expense not found");
  }
  return expense;
}

export async function updateExpense(id: string, input: UpdateExpenseInput) {
  await getExpenseById(id);

  return prisma.expense.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(input.category !== undefined ? { category: normalizeOptionalText(input.category) } : {}),
      ...(input.paymentType !== undefined ? { paymentType: input.paymentType } : {}),
      ...(input.expenseDate !== undefined ? { expenseDate: input.expenseDate } : {}),
      ...(input.note !== undefined ? { note: normalizeOptionalText(input.note) } : {}),
    },
    select: expenseSelect,
  });
}

export async function deleteExpense(id: string): Promise<void> {
  await getExpenseById(id);

  await prisma.expense.delete({
    where: { id },
    select: { id: true },
  });
}
