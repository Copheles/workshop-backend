import Joi from "joi";

const nullableText = Joi.string().trim().max(255).allow(null).empty("").default(null);
const nullableLongText = Joi.string().trim().max(1000).allow(null).empty("").default(null);
const money = Joi.number().min(0);

export const checkoutSchema = Joi.object({
  customerId: nullableText,
  items: Joi.array()
    .items(
      Joi.object({
        productId: Joi.string().trim().min(1).required(),
        quantity: Joi.number().integer().positive().required().messages({
          "number.positive": "quantity must be a positive integer",
        }),
        unitPrice: money.required().messages({
          "number.min": "unitPrice must be greater than or equal to 0",
        }),
        discount: money.default(0).messages({
          "number.min": "discount must be greater than or equal to 0",
        }),
      }),
    )
    .min(1)
    .required()
    .messages({
      "array.min": "items cannot be empty",
    }),
  status: Joi.string().valid("COMPLETED", "PROCESSING").default("COMPLETED"),
  paymentType: Joi.string().valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING").required(),
  paidAmount: money.required().messages({
    "number.min": "paidAmount must be greater than or equal to 0",
  }),
  orderDiscount: money.default(0),
  deliveryFee: money.default(0),
  taxAmount: money.default(0),
  notes: nullableLongText,
});
