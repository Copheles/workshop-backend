import Joi from "joi";

export const cashSummaryQuerySchema = Joi.object({
  date: Joi.date().iso(),
  fromDate: Joi.date().iso(),
  toDate: Joi.date().iso().min(Joi.ref("fromDate")),
  cashierId: Joi.string().trim().min(1),
});
