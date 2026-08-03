import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as serviceCatalogService from "~/features/service-catalog/service-catalog.service";
import {
  createServiceCatalogSchema,
  listServiceCatalogQuerySchema,
  serviceCatalogIdParamSchema,
  updateServiceCatalogSchema,
} from "~/features/service-catalog/service-catalog.validation";

function validateId(rawId: string): string {
  const { error, value } = serviceCatalogIdParamSchema.validate(rawId, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createServiceCatalog(req: Request, res: Response): Promise<void> {
  const { error, value } = createServiceCatalogSchema.validate(req.body, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const item = await serviceCatalogService.createServiceCatalog(value);
  res.status(HTTP_STATUS.CREATED).json(item);
}

export async function listServiceCatalog(req: Request, res: Response): Promise<void> {
  const { error, value } = listServiceCatalogQuerySchema.validate(req.query, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await serviceCatalogService.listServiceCatalog(value);
  res.json(result);
}

export async function getServiceCatalogById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const item = await serviceCatalogService.getServiceCatalogById(id);
  res.json(item);
}

export async function updateServiceCatalog(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateServiceCatalogSchema.validate(req.body, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const item = await serviceCatalogService.updateServiceCatalog(id, value);
  res.json(item);
}

export async function deleteServiceCatalog(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  await serviceCatalogService.deleteServiceCatalog(id);
  res.status(HTTP_STATUS.NO_CONTENT).send();
}
