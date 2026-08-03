import type { Request, Response } from "express";

import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import { listPosProducts } from "~/features/pos/pos-product.service";
import { listPosProductsQuerySchema } from "~/features/pos/pos-product.validation";

export async function listProducts(req: Request, res: Response): Promise<void> {
  const { error, value } = listPosProductsQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await listPosProducts(value);
  res.json(result);
}
