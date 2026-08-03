import type { Request, Response } from "express";

import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import { getCashSummary } from "~/features/report/cash-summary.service";
import { cashSummaryQuerySchema } from "~/features/report/cash-summary.validation";

export async function cashSummary(req: Request, res: Response): Promise<void> {
  const { error, value } = cashSummaryQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const report = await getCashSummary(value);
  res.json(report);
}
