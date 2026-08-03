import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as customerService from "~/features/customer/customer.service";
import {
  createCustomerSchema,
  customerIdParamSchema,
  listCustomersQuerySchema,
  listOutstandingCustomersQuerySchema,
  updateCustomerSchema,
} from "~/features/customer/customer.validation";

function validateId(rawId: string): string {
  const { error, value } = customerIdParamSchema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createCustomer(req: Request, res: Response): Promise<void> {
  const { error, value } = createCustomerSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const customer = await customerService.createCustomer(value);
  res.status(HTTP_STATUS.CREATED).json(customer);
}

export async function listCustomers(req: Request, res: Response): Promise<void> {
  const { error, value } = listCustomersQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await customerService.listCustomers(value);
  res.json(result);
}

export async function listOutstandingCustomers(req: Request, res: Response): Promise<void> {
  const { error, value } = listOutstandingCustomersQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await customerService.listOutstandingCustomers(value);
  res.json(result);
}

export async function getCustomerById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const customer = await customerService.getCustomerById(id);
  res.json(customer);
}

export async function updateCustomer(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateCustomerSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const customer = await customerService.updateCustomer(id, value);
  res.json(customer);
}

export async function deleteCustomer(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  await customerService.deleteCustomer(id);
  res.status(HTTP_STATUS.NO_CONTENT).send();
}
