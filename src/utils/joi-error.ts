import type Joi from "joi";

export type ValidationErrors = Record<string, string[]>;

function pathToKey(path: Array<string | number>): string {
  if (path.length === 0) return "_";
  return path.map(String).join(".");
}

/**
 * Convert Joi errors into a stable `{ field: [messages...] }` map.
 * Designed for client-friendly validation output.
 */
export function joiErrorToFieldErrors(error: Joi.ValidationError): ValidationErrors {
  const out: ValidationErrors = {};
  for (const d of error.details ?? []) {
    const key = pathToKey(d.path);
    const msg = d.message;
    if (!out[key]) out[key] = [];
    if (!out[key].includes(msg)) out[key].push(msg);
  }
  return out;
}

