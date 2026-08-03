import Joi from "joi";

const nullableText = Joi.string().trim().max(255).allow(null).empty("").default(null);
const nullableLongText = Joi.string().trim().max(1000).allow(null).empty("").default(null);

export const vehicleIdParamSchema = Joi.string().trim().min(1).required();

export const createVehicleSchema = Joi.object({
  customerId: Joi.string().trim().min(1).required(),
  plateNumber: Joi.string().trim().min(1).max(32).required(),
  make: Joi.string().trim().min(1).max(64).required(),
  model: Joi.string().trim().min(1).max(64).required(),
  year: Joi.number().integer().min(1900).max(2100).allow(null),
  color: nullableText,
  vin: nullableText,
  odometer: Joi.number().integer().min(0).allow(null),
  note: nullableLongText,
  isActive: Joi.boolean().default(true),
});

export const updateVehicleSchema = Joi.object({
  customerId: Joi.string().trim().min(1),
  plateNumber: Joi.string().trim().min(1).max(32),
  make: Joi.string().trim().min(1).max(64),
  model: Joi.string().trim().min(1).max(64),
  year: Joi.number().integer().min(1900).max(2100).allow(null),
  color: nullableText.optional(),
  vin: nullableText.optional(),
  odometer: Joi.number().integer().min(0).allow(null),
  note: nullableLongText.optional(),
  isActive: Joi.boolean(),
}).min(1);

export const listVehiclesQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  customerId: Joi.string().trim().min(1),
  isActive: Joi.boolean().default(true),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
