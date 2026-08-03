import Joi from "joi";

const nullableText = Joi.string().trim().max(255).allow(null).empty("").default(null);
const nullableLongText = Joi.string().trim().max(1000).allow(null).empty("").default(null);

const wholesaleTierSchema = Joi.object({
  minQuantity: Joi.number().integer().min(2).required(),
  unitPrice: Joi.number().min(0).required(),
});

export const productIdParamSchema = Joi.string().trim().min(1).required();

export const createProductSchema = Joi.object({
  name: Joi.string().trim().min(1).max(128).required(),
  code: Joi.string().trim().min(1).max(64).required(),
  barcode: nullableText,
  sellingPrice: Joi.number().min(0).required(),
  discount: Joi.number().min(0).default(0),
  unit: nullableText,
  description: nullableLongText,
  type: Joi.string().valid("STOCK_CONTROL", "NO_STOCK_CONTROL").default("STOCK_CONTROL"),
  availability: Joi.string().valid("AVAILABLE", "UNAVAILABLE").default("AVAILABLE"),
  topCategoryId: Joi.string().trim().min(1).required(),
  subCategoryId: Joi.string().trim().min(1).required(),
  saleOrder: Joi.number().integer().min(0).default(0),
  isActive: Joi.boolean().default(true),
  wholesaleTiers: Joi.array().items(wholesaleTierSchema).default([]),
  initialStockQty: Joi.number().integer().min(0).default(0),
  buyPrice: Joi.number().min(0).allow(null).empty("").default(null),
});

export const updateProductSchema = Joi.object({
  name: Joi.string().trim().min(1).max(128),
  code: Joi.string().trim().min(1).max(64),
  barcode: nullableText.optional(),
  sellingPrice: Joi.number().min(0),
  discount: Joi.number().min(0),
  unit: nullableText.optional(),
  description: nullableLongText.optional(),
  type: Joi.string().valid("STOCK_CONTROL", "NO_STOCK_CONTROL"),
  availability: Joi.string().valid("AVAILABLE", "UNAVAILABLE"),
  topCategoryId: Joi.string().trim().min(1),
  subCategoryId: Joi.string().trim().min(1),
  saleOrder: Joi.number().integer().min(0),
  isActive: Joi.boolean(),
  wholesaleTiers: Joi.array().items(wholesaleTierSchema),
}).min(1);

export const listProductsQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  topCategoryId: Joi.string().trim().min(1),
  subCategoryId: Joi.string().trim().min(1),
  availability: Joi.string().valid("AVAILABLE", "UNAVAILABLE"),
  stockStatus: Joi.string().valid("IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"),
  isActive: Joi.boolean().default(true),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

export const importProductsExcelQuerySchema = Joi.object({
  dryRun: Joi.boolean().default(false),
});

export const exportProductsExcelQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  topCategoryId: Joi.string().trim().min(1),
  subCategoryId: Joi.string().trim().min(1),
  availability: Joi.string().valid("AVAILABLE", "UNAVAILABLE"),
  stockStatus: Joi.string().valid("IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"),
});
