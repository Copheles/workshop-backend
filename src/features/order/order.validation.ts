import Joi from "joi";

export const orderIdParamSchema = Joi.string().trim().min(1).required();

export const updateOrderStatusSchema = Joi.object({
  status: Joi.string().valid("COMPLETED", "CANCELLED").required(),
});

const money = Joi.number().min(0);
const nullableLongText = Joi.string().trim().max(1000).allow(null).empty("").default(null);

export const addOrderPaymentSchema = Joi.object({
  paymentType: Joi.string().valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING").required(),
  paidAmount: money.greater(0).required(),
  note: nullableLongText,
});

export const refundOrderSchema = Joi.object({
  paymentType: Joi.string().valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING").required(),
  note: nullableLongText,
  items: Joi.array()
    .items(
      Joi.object({
        orderItemId: Joi.string().trim().min(1).required(),
        quantity: Joi.number().integer().positive().required(),
        restock: Joi.boolean().default(false),
      }),
    )
    .min(1)
    .required(),
});

export const listOrdersQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  fromDate: Joi.date().iso(),
  toDate: Joi.date().iso().min(Joi.ref("fromDate")),
  paymentType: Joi.string().valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING"),
  status: Joi.string().valid("COMPLETED", "PROCESSING", "CANCELLED"),
  customerId: Joi.string().trim().min(1),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
