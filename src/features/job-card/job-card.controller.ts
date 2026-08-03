import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as jobCardService from "~/features/job-card/job-card.service";
import {
  addJobCardItemSchema,
  createJobCardIntakeSchema,
  createJobCardSchema,
  invoiceJobCardSchema,
  jobCardIdParamSchema,
  jobCardItemIdParamSchema,
  listJobCardsQuerySchema,
  updateJobCardItemSchema,
  updateJobCardSchema,
} from "~/features/job-card/job-card.validation";

function validateId(rawId: string, schema = jobCardIdParamSchema): string {
  const { error, value } = schema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createJobCard(req: Request, res: Response): Promise<void> {
  const { error, value } = createJobCardSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const jobCard = await jobCardService.createJobCard(value, req.user!);
  res.status(HTTP_STATUS.CREATED).json(jobCard);
}

export async function createJobCardIntake(req: Request, res: Response): Promise<void> {
  const { error, value } = createJobCardIntakeSchema.validate(req.body, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const jobCard = await jobCardService.createJobCardIntake(value, req.user!);
  res.status(HTTP_STATUS.CREATED).json(jobCard);
}

export async function listJobCards(req: Request, res: Response): Promise<void> {
  const { error, value } = listJobCardsQuerySchema.validate(req.query, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await jobCardService.listJobCards(value);
  res.json(result);
}

export async function getJobCardById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const jobCard = await jobCardService.getJobCardById(id);
  res.json(jobCard);
}

export async function updateJobCard(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateJobCardSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const jobCard = await jobCardService.updateJobCard(id, value, req.user!);
  res.json(jobCard);
}

export async function addJobCardItem(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = addJobCardItemSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const jobCard = await jobCardService.addJobCardItem(id, value, req.user!);
  res.status(HTTP_STATUS.CREATED).json(jobCard);
}

export async function updateJobCardItem(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const itemId = validateId(req.params.itemId, jobCardItemIdParamSchema);
  const { error, value } = updateJobCardItemSchema.validate(req.body, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const jobCard = await jobCardService.updateJobCardItem(id, itemId, value, req.user!);
  res.json(jobCard);
}

export async function removeJobCardItem(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const itemId = validateId(req.params.itemId, jobCardItemIdParamSchema);
  const jobCard = await jobCardService.removeJobCardItem(id, itemId, req.user!);
  res.json(jobCard);
}

export async function invoiceJobCard(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = invoiceJobCardSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await jobCardService.invoiceJobCard(id, value, req.user!);
  res.status(HTTP_STATUS.CREATED).json(result);
}
