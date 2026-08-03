import Joi from "joi";

const nullableNote = Joi.string().trim().max(1000).allow(null).empty("").default(null);

export const stockMovementIdParamSchema = Joi.string().trim().min(1).required();

export const createStockMovementSchema = Joi.object({
  productId: Joi.string().trim().min(1).required(),
  type: Joi.string().valid("IN", "OUT", "OUT_RETURN", "REPACK").required(),
  quantity: Joi.number().integer().positive().required().messages({
    "number.positive": "quantity must be a positive integer",
  }),
  buyPrice: Joi.number().min(0).allow(null).messages({
    "number.min": "buyPrice must be greater than or equal to 0",
  }),
  purchaseDate: Joi.date().iso(),
  supplierId: Joi.string().trim().min(1).allow(null).empty("").default(null),
  note: nullableNote,
});

export const listStockMovementsQuerySchema = Joi.object({
  productId: Joi.string().trim().min(1),
  type: Joi.string().valid("IN", "OUT", "OUT_RETURN", "REPACK"),
  intakeOnly: Joi.boolean().default(true),
  fromDate: Joi.date().iso(),
  toDate: Joi.date().iso().min(Joi.ref("fromDate")),
  search: Joi.string().trim().min(1).max(128),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
