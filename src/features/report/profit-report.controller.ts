import type { Request, Response } from "express";

import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import { getProfitReport } from "~/features/report/profit-report.service";
import { profitReportQuerySchema } from "~/features/report/profit-report.validation";

export async function profitReport(req: Request, res: Response): Promise<void> {
  const { error, value } = profitReportQuerySchema.validate(req.query, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const report = await getProfitReport(value);
  res.json(report);
}
