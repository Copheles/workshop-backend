import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as productService from "~/features/product/product.service";
import * as productExcelService from "~/features/product/product-excel.service";
import {
  createProductSchema,
  exportProductsExcelQuerySchema,
  importProductsExcelQuerySchema,
  listProductsQuerySchema,
  productIdParamSchema,
  updateProductSchema,
} from "~/features/product/product.validation";

function validateId(rawId: string): string {
  const { error, value } = productIdParamSchema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createProduct(req: Request, res: Response): Promise<void> {
  const { error, value } = createProductSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const product = await productService.createProduct(value, req.user!);
  res.status(HTTP_STATUS.CREATED).json(product);
}

export async function importProductsExcel(req: Request, res: Response): Promise<void> {
  const { error, value } = importProductsExcelQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  if (!req.file) {
    throw new ValidationError({ file: ["Excel file is required"] });
  }
  if (!req.user) {
    throw new ValidationError({ auth: ["Authenticated user is required"] });
  }

  const result = await productExcelService.importProductsExcel({
    buffer: req.file.buffer,
    dryRun: value.dryRun,
    actor: req.user,
  });
  res.status(value.dryRun ? HTTP_STATUS.OK : HTTP_STATUS.CREATED).json(result);
}

export async function exportProductsExcel(req: Request, res: Response): Promise<void> {
  const { error, value } = exportProductsExcelQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const buffer = await productExcelService.exportProductsExcel(value);
  const filename = `stock-products-${new Date().toISOString().slice(0, 10)}.xlsx`;
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(buffer);
}

export async function listProducts(req: Request, res: Response): Promise<void> {
  const { error, value } = listProductsQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const result = await productService.listProducts(value);
  res.json(result);
}

export async function getProductById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const product = await productService.getProductById(id);
  res.json(product);
}

export async function updateProduct(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateProductSchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const product = await productService.updateProduct(id, value);
  res.json(product);
}

export async function deleteProduct(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  await productService.deleteProduct(id);
  res.status(HTTP_STATUS.NO_CONTENT).send();
}
