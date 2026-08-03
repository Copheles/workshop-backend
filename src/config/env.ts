import "dotenv/config";

import Joi from "joi";

const schema = Joi.object({
  DATABASE_URL: Joi.string().required(),
  ADMIN_USERNAME: Joi.string().min(1).required(),
  ADMIN_PASSWORD: Joi.string().min(1).required(),
  JWT_SECRET: Joi.string().min(16).required(),
  JWT_EXPIRES_IN: Joi.string().default("8h"),
  PORT: Joi.number().port().default(3000),
  NODE_ENV: Joi.string()
    .valid("development", "production", "test")
    .default("development"),
  CORS_ORIGIN: Joi.string().optional().allow(""),
  TRUST_PROXY: Joi.number().integer().min(0).default(1),
})
  .unknown(true)
  .prefs({ convert: true });

const { error, value } = schema.validate(process.env, { abortEarly: false });

if (error) {
  throw new Error(`Invalid environment: ${error.message}`);
}

const validated = value as {
  DATABASE_URL: string;
  ADMIN_USERNAME: string;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  PORT: number;
  NODE_ENV: "development" | "production" | "test";
  CORS_ORIGIN?: string;
  TRUST_PROXY: number;
};

if (validated.NODE_ENV === "production" && !validated.CORS_ORIGIN?.trim()) {
  throw new Error(
    'Invalid environment: CORS_ORIGIN is required when NODE_ENV is "production"',
  );
}

export interface Env {
  DATABASE_URL: string;
  ADMIN_USERNAME: string;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  PORT: number;
  NODE_ENV: "development" | "production" | "test";
  CORS_ORIGIN?: string;
  TRUST_PROXY: number;
}

export const env = validated as Env;
