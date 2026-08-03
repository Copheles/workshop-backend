import Joi from "joi";

const nullableText = Joi.string().trim().max(1000).allow(null).empty("").default(null);
const jobCardStatus = Joi.string().valid(
  "OPEN",
  "IN_PROGRESS",
  "WAITING_PARTS",
  "COMPLETED",
  "INVOICED",
  "CANCELLED",
);

export const jobCardIdParamSchema = Joi.string().trim().min(1).required();
export const jobCardItemIdParamSchema = Joi.string().trim().min(1).required();

export const createJobCardSchema = Joi.object({
  customerId: Joi.string().trim().min(1).required(),
  vehicleId: Joi.string().trim().min(1).required(),
  complaint: Joi.string().trim().min(1).max(1000).required(),
  diagnosis: nullableText,
  notes: nullableText,
  odometerIn: Joi.number().integer().min(0).allow(null),
  status: jobCardStatus.default("OPEN"),
});

export const createJobCardIntakeSchema = Joi.object({
  plateNumber: Joi.string().trim().min(1).max(32).required(),
  customerName: Joi.string().trim().min(1).max(200).required(),
  customerPhone: Joi.string().trim().max(64).allow(null).empty("").default(null),
  make: Joi.string().trim().max(100).allow(null).empty("").default(null),
  model: Joi.string().trim().max(100).allow(null).empty("").default(null),
  year: Joi.number().integer().min(1900).max(2100).allow(null),
  color: Joi.string().trim().max(64).allow(null).empty("").default(null),
  vin: Joi.string().trim().max(32).allow(null).empty("").default(null),
  complaint: Joi.string().trim().min(1).max(1000).required(),
  diagnosis: nullableText,
  notes: nullableText,
  odometerIn: Joi.number().integer().min(0).allow(null),
  status: jobCardStatus.default("OPEN"),
});

export const updateJobCardSchema = Joi.object({
  complaint: Joi.string().trim().min(1).max(1000),
  diagnosis: nullableText.optional(),
  notes: nullableText.optional(),
  odometerIn: Joi.number().integer().min(0).allow(null),
  odometerOut: Joi.number().integer().min(0).allow(null),
  orderDiscount: Joi.number().min(0),
  taxAmount: Joi.number().min(0),
  status: Joi.string().valid(
    "OPEN",
    "IN_PROGRESS",
    "WAITING_PARTS",
    "COMPLETED",
    "CANCELLED",
  ),
}).min(1);

export const listJobCardsQuerySchema = Joi.object({
  search: Joi.string().trim().min(1).max(128),
  customerId: Joi.string().trim().min(1),
  vehicleId: Joi.string().trim().min(1),
  status: jobCardStatus,
  fromDate: Joi.date().iso(),
  toDate: Joi.date().iso().min(Joi.ref("fromDate")),
  historyOnly: Joi.boolean().default(false),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

export const addJobCardItemSchema = Joi.object({
  itemType: Joi.string().valid("PART", "LABOR").required(),
  productId: Joi.string().trim().min(1).when("itemType", {
    is: "PART",
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
  serviceCatalogId: Joi.string().trim().min(1).when("itemType", {
    is: "LABOR",
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
  quantity: Joi.number().integer().min(1).default(1),
  unitPrice: Joi.number().min(0),
  discount: Joi.number().min(0).default(0),
});

export const updateJobCardItemSchema = Joi.object({
  quantity: Joi.number().integer().min(1),
  unitPrice: Joi.number().min(0),
  discount: Joi.number().min(0),
}).min(1);

export const invoiceJobCardSchema = Joi.object({
  paymentType: Joi.string()
    .valid("CASH", "KBZPAY", "WAVEPAY", "CARD", "BANKING")
    .required(),
  paidAmount: Joi.number().min(0).required(),
  orderDiscount: Joi.number().min(0),
  taxAmount: Joi.number().min(0),
  notes: nullableText,
  status: Joi.string().valid("COMPLETED", "PROCESSING").default("COMPLETED"),
});
