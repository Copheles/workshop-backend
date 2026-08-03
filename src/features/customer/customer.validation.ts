import Joi from "joi";

const nullableText = Joi.string().trim().max(255).allow(null).empty("").default(null);
const nullableLongText = Joi.string().trim().max(1000).allow(null).empty("").default(null);

export const customerIdParamSchema = Joi.string().trim().min(1).required();

export const createCustomerSchema = Joi.object({
  name: Joi.string().trim().min(1).max(128).required(),
  phone: nullableText,
  address: nullableText,
  note: nullableLongText,
  isActive: Joi.boolean().default(true),
});

export const updateCustomerSchema = Joi.object({
  name: Joi.string().trim().min(1).max(128),
  phone: nullableText.optional(),
  address: nullableText.optional(),
  note: nullableLongText.optional(),
  isActive: Joi.boolean(),
}).min(1);

export const listCustomersQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  contact: Joi.string().valid("WITH_PHONE", "NO_PHONE"),
  isActive: Joi.boolean().default(true),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

export const listOutstandingCustomersQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
