import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as stockMovementService from "~/features/stock-movement/stock-movement.service";
import {
  createStockMovementSchema,
  listStockMovementsQuerySchema,
  stockMovementIdParamSchema,
} from "~/features/stock-movement/stock-movement.validation";

function validateId(rawId: string): string {
  const { error, value } = stockMovementIdParamSchema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createStockMovement(req: Request, res: Response): Promise<void> {
  const { error, value } = createStockMovementSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const movement = await stockMovementService.createStockMovement(value, req.user!);
  res.status(HTTP_STATUS.CREATED).json(movement);
}

export async function listStockMovements(req: Request, res: Response): Promise<void> {
  const { error, value } = listStockMovementsQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await stockMovementService.listStockMovements(value);
  res.json(result);
}

export async function getStockMovementById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const movement = await stockMovementService.getStockMovementById(id);
  res.json(movement);
}
