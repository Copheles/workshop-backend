import cors from "cors";
import type { Express } from "express";

import { env } from "~/config/env";

function normalizeOrigin(value: string | undefined): string | undefined {
  return value?.trim().replace(/\/$/, "") || undefined;
}

const allowedOrigin = normalizeOrigin(env.CORS_ORIGIN);

export function applyCors(app: Express): void {
  app.use(
    cors({
      origin(origin, callback) {
        if (!allowedOrigin) {
          callback(null, true);
          return;
        }

        if (!origin) {
          callback(null, allowedOrigin);
          return;
        }

        if (normalizeOrigin(origin) === allowedOrigin) {
          callback(null, origin);
          return;
        }

        console.warn(
          `[cors] blocked origin "${origin}" (expected "${allowedOrigin}")`,
        );
        callback(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      maxAge: 86_400,
    }),
  );

  if (env.NODE_ENV !== "production") {
    app.use((req, _res, next) => {
      if (req.method !== "OPTIONS") {
        console.log(`${req.method} ${req.originalUrl} origin=${req.headers.origin ?? "-"}`);
      }
      next();
    });
  }
}
