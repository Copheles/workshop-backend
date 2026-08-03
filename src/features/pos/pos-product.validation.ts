import Joi from "joi";

export const listPosProductsQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  topCategoryId: Joi.string().trim().min(1),
  subCategoryId: Joi.string().trim().min(1),
  barcode: Joi.string().trim().min(1).max(255),
  stockStatus: Joi.string().valid("IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
