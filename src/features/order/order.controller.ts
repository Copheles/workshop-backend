import type { Request, Response } from "express";

import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as orderService from "~/features/order/order.service";
import {
  addOrderPaymentSchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
  refundOrderSchema,
  updateOrderStatusSchema,
} from "~/features/order/order.validation";

function validateId(rawId: string): string {
  const { error, value } = orderIdParamSchema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function listOrders(req: Request, res: Response): Promise<void> {
  const { error, value } = listOrdersQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await orderService.listOrders(value);
  res.json(result);
}

export async function getOrderById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const order = await orderService.getOrderById(id);
  res.json(order);
}

export async function getOrderReceipt(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const receipt = await orderService.getOrderReceipt(id);
  res.json(receipt);
}

export async function updateOrderStatus(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateOrderStatusSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const order = await orderService.updateOrderStatus(id, value.status, req.user!);
  res.json(order);
}

export async function addOrderPayment(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = addOrderPaymentSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const order = await orderService.addOrderPayment(id, value, req.user!);
  res.status(201).json(order);
}

export async function refundOrder(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = refundOrderSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const order = await orderService.refundOrder(id, value, req.user!);
  res.status(201).json(order);
}
