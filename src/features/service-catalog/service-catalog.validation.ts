import Joi from "joi";

const nullableLongText = Joi.string().trim().max(1000).allow(null).empty("").default(null);

export const serviceCatalogIdParamSchema = Joi.string().trim().min(1).required();

export const createServiceCatalogSchema = Joi.object({
  name: Joi.string().trim().min(1).max(128).required(),
  code: Joi.string().trim().min(1).max(64).required(),
  sellingPrice: Joi.number().min(0).required(),
  description: nullableLongText,
  estimatedMinutes: Joi.number().integer().min(0).allow(null),
  isActive: Joi.boolean().default(true),
});

export const updateServiceCatalogSchema = Joi.object({
  name: Joi.string().trim().min(1).max(128),
  code: Joi.string().trim().min(1).max(64),
  sellingPrice: Joi.number().min(0),
  description: nullableLongText.optional(),
  estimatedMinutes: Joi.number().integer().min(0).allow(null),
  isActive: Joi.boolean(),
}).min(1);

export const listServiceCatalogQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  isActive: Joi.boolean().default(true),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
