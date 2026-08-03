import type { NextFunction, Request, Response } from "express";

import { AUTH_COOKIE_NAME } from "~/features/auth/auth.constants";
import { HTTP_STATUS } from "~/constants/http-status";
import { verifyAccessToken } from "~/features/auth/jwt";
import { assertSessionActive } from "~/features/auth/session.service";

export { AUTH_COOKIE_NAME };

export function readToken(req: Request): string | undefined {
  const fromCookie = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof fromCookie === "string" && fromCookie.length > 0) {
    return fromCookie;
  }
  return undefined;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = readToken(req);
  if (!token) {
    res.status(HTTP_STATUS.UNAUTHORIZED).json({ message: "Unauthorized" });
    return;
  }

  try {
    const user = verifyAccessToken(token);
    if (!user.sid || !(await assertSessionActive(user.sid))) {
      res.status(HTTP_STATUS.UNAUTHORIZED).json({ message: "Unauthorized" });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(HTTP_STATUS.UNAUTHORIZED).json({ message: "Unauthorized" });
  }
}
