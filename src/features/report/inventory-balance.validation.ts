import Joi from "joi";

export const inventoryBalanceQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  topCategoryId: Joi.string().trim().min(1),
  subCategoryId: Joi.string().trim().min(1),
  availability: Joi.string().valid("AVAILABLE", "UNAVAILABLE"),
  stockStatus: Joi.string().valid("ALL", "IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK").default("ALL"),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sortBy: Joi.string()
    .valid("name", "code", "stockQty", "sellingPrice", "availability", "stockStatus", "createdAt", "saleOrder")
    .default("name"),
  sortOrder: Joi.string().valid("asc", "desc").default("asc"),
});
