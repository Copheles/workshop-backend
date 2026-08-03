import Joi from "joi";

export const authLoginSchema = Joi.object({
  username: Joi.string().trim().min(1).max(128).required(),
  password: Joi.string().min(1).max(128).required(),
});
