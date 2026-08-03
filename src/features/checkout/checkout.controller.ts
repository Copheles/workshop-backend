import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as checkoutService from "~/features/checkout/checkout.service";
import { checkoutSchema } from "~/features/checkout/checkout.validation";

export async function checkout(req: Request, res: Response): Promise<void> {
  const { error, value } = checkoutSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const order = await checkoutService.checkout(value, req.user!);
  res.status(HTTP_STATUS.CREATED).json(order);
}
