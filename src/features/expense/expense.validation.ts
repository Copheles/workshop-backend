import Joi from "joi";

const nullableText = Joi.string().trim().max(255).allow(null).empty("").default(null);
const nullableLongText = Joi.string().trim().max(1000).allow(null).empty("").default(null);

export const expenseIdParamSchema = Joi.string().trim().min(1).required();

export const createExpenseSchema = Joi.object({
  name: Joi.string().trim().min(1).max(128).required(),
  amount: Joi.number().positive().required().messages({
    "number.positive": "amount must be positive",
  }),
  category: nullableText,
  paymentType: Joi.string().valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING").required(),
  expenseDate: Joi.date().iso().required(),
  note: nullableLongText,
});

export const updateExpenseSchema = Joi.object({
  name: Joi.string().trim().min(1).max(128),
  amount: Joi.number().positive().messages({
    "number.positive": "amount must be positive",
  }),
  category: nullableText.optional(),
  paymentType: Joi.string().valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING"),
  expenseDate: Joi.date().iso(),
  note: nullableLongText.optional(),
}).min(1);

export const listExpensesQuerySchema = Joi.object({
  fromDate: Joi.date().iso(),
  toDate: Joi.date().iso().min(Joi.ref("fromDate")),
  paymentType: Joi.string().valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING"),
  category: Joi.string().trim().min(1).max(255),
  search: Joi.string().trim().min(1).max(128),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
