import type { Request, Response } from "express";

import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import { getInventoryBalance } from "~/features/report/inventory-balance.service";
import { inventoryBalanceQuerySchema } from "~/features/report/inventory-balance.validation";

export async function inventoryBalance(req: Request, res: Response): Promise<void> {
  const { error, value } = inventoryBalanceQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const report = await getInventoryBalance(value);
  res.json(report);
}
