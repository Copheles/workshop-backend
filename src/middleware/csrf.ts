import { timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";

import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
} from "~/features/auth/auth.constants";
import { HTTP_STATUS } from "~/constants/http-status";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function tokensMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function isLoginRequest(req: Request): boolean {
  if (req.method !== "POST") return false;
  const path = req.originalUrl.split("?")[0];
  return path === "/auth/login";
}

export function csrfProtection(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!MUTATING_METHODS.has(req.method) || isLoginRequest(req)) {
    next();
    return;
  }

  const cookieToken =
    typeof req.cookies?.[CSRF_COOKIE_NAME] === "string"
      ? req.cookies[CSRF_COOKIE_NAME]
      : undefined;
  const headerRaw = req.headers[CSRF_HEADER_NAME];
  const headerToken =
    typeof headerRaw === "string"
      ? headerRaw
      : Array.isArray(headerRaw)
        ? headerRaw[0]
        : undefined;

  if (!cookieToken || !headerToken || !tokensMatch(cookieToken, headerToken)) {
    res.status(HTTP_STATUS.FORBIDDEN).json({ message: "Invalid CSRF token" });
    return;
  }

  next();
}
