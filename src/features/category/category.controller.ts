import type { Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as categoryService from "~/features/category/category.service";
import {
  categoryIdParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from "~/features/category/category.validation";

function validateId(rawId: string): string {
  const { error, value } = categoryIdParamSchema.validate(rawId, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }
  return value;
}

export async function createCategory(req: Request, res: Response): Promise<void> {
  const { error, value } = createCategorySchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const category = await categoryService.createCategory(value);
  res.status(HTTP_STATUS.CREATED).json(category);
}

export async function listCategories(_req: Request, res: Response): Promise<void> {
  const categories = await categoryService.listCategories();
  res.json(categories);
}

export async function getCategoryById(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const category = await categoryService.getCategoryById(id);
  res.json(category);
}

export async function updateCategory(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  const { error, value } = updateCategorySchema.validate(req.body, { abortEarly: false });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const category = await categoryService.updateCategory(id, value);
  res.json(category);
}

export async function deleteCategory(req: Request, res: Response): Promise<void> {
  const id = validateId(req.params.id);
  await categoryService.deleteCategory(id);
  res.status(HTTP_STATUS.NO_CONTENT).send();
}
