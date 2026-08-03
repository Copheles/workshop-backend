import type { Request, Response } from "express";

import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import { getSalesReport } from "~/features/report/sales-report.service";
import { salesReportQuerySchema } from "~/features/report/sales-report.validation";

export async function salesReport(req: Request, res: Response): Promise<void> {
  const { error, value } = salesReportQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const report = await getSalesReport(value);
  res.json(report);
}
