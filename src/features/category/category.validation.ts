import Joi from "joi";

export const categoryIdParamSchema = Joi.string().trim().min(1).required();

const categoryTypeSchema = Joi.string().valid("TOP", "SUB").required();

export const createCategorySchema = Joi.object({
  name: Joi.string().trim().min(1).max(128).required(),
  type: categoryTypeSchema,
  parentId: Joi.string().trim().min(1).allow(null),
});

export const updateCategorySchema = Joi.object({
  name: Joi.string().trim().min(1).max(128),
  type: Joi.string().valid("TOP", "SUB"),
  parentId: Joi.string().trim().min(1).allow(null),
}).min(1);
