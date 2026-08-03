import rateLimit from "express-rate-limit";

const shared = {
  standardHeaders: true as const,
  legacyHeaders: false as const,
};

export const apiLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 300,
  message: { message: "Too many requests. Please try again later." },
});

export const loginLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { message: "Too many login attempts. Please try again later." },
});

export const passwordLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: { message: "Too many password change attempts. Please try again later." },
});
