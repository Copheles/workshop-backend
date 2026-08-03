import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as vehicleService from "~/features/vehicle/vehicle.service";
import {
  createVehicleSchema,
  listVehiclesQuerySchema,
  updateVehicleSchema,
  vehicleIdParamSchema,
} from "~/features/vehicle/vehicle.validation";

function validateId(rawId: string): string {
  const { error, value } = vehicleIdParamSchema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createVehicle(req: Request, res: Response): Promise<void> {
  const { error, value } = createVehicleSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const vehicle = await vehicleService.createVehicle(value);
  res.status(HTTP_STATUS.CREATED).json(vehicle);
}

export async function listVehicles(req: Request, res: Response): Promise<void> {
  const { error, value } = listVehiclesQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await vehicleService.listVehicles(value);
  res.json(result);
}

export async function getVehicleById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const vehicle = await vehicleService.getVehicleById(id);
  res.json(vehicle);
}

export async function updateVehicle(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateVehicleSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const vehicle = await vehicleService.updateVehicle(id, value);
  res.json(vehicle);
}

export async function deleteVehicle(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  await vehicleService.deleteVehicle(id);
  res.status(HTTP_STATUS.NO_CONTENT).send();
}
