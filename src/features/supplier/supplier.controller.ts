import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as supplierService from "~/features/supplier/supplier.service";
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  supplierIdParamSchema,
  updateSupplierSchema,
} from "~/features/supplier/supplier.validation";

function validateId(rawId: string): string {
  const { error, value } = supplierIdParamSchema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createSupplier(req: Request, res: Response): Promise<void> {
  const { error, value } = createSupplierSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const supplier = await supplierService.createSupplier(value);
  res.status(HTTP_STATUS.CREATED).json(supplier);
}

export async function listSuppliers(req: Request, res: Response): Promise<void> {
  const { error, value } = listSuppliersQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await supplierService.listSuppliers(value);
  res.json(result);
}

export async function getSupplierById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const supplier = await supplierService.getSupplierById(id);
  res.json(supplier);
}

export async function updateSupplier(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateSupplierSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const supplier = await supplierService.updateSupplier(id, value);
  res.json(supplier);
}

export async function deleteSupplier(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  await supplierService.deleteSupplier(id);
  res.status(HTTP_STATUS.NO_CONTENT).send();
}
