import Joi from "joi";

export const salesReportQuerySchema = Joi.object({
  fromDate: Joi.date().iso(),
  toDate: Joi.date().iso().min(Joi.ref("fromDate")),
  topCategoryId: Joi.string().trim().min(1),
  subCategoryId: Joi.string().trim().min(1),
  productId: Joi.string().trim().min(1),
  paymentType: Joi.string().valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING"),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
