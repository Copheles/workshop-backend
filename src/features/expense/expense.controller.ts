import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as expenseService from "~/features/expense/expense.service";
import {
  createExpenseSchema,
  expenseIdParamSchema,
  listExpensesQuerySchema,
  updateExpenseSchema,
} from "~/features/expense/expense.validation";

function validateId(rawId: string): string {
  const { error, value } = expenseIdParamSchema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createExpense(req: Request, res: Response): Promise<void> {
  const { error, value } = createExpenseSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const expense = await expenseService.createExpense(value, req.user!);
  res.status(HTTP_STATUS.CREATED).json(expense);
}

export async function listExpenses(req: Request, res: Response): Promise<void> {
  const { error, value } = listExpensesQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await expenseService.listExpenses(value);
  res.json(result);
}

export async function getExpenseById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const expense = await expenseService.getExpenseById(id);
  res.json(expense);
}

export async function updateExpense(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateExpenseSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const expense = await expenseService.updateExpense(id, value);
  res.json(expense);
}

export async function deleteExpense(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  await expenseService.deleteExpense(id);
  res.status(HTTP_STATUS.NO_CONTENT).send();
}
