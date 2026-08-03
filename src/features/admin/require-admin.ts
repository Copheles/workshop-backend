import type { NextFunction, Request, Response } from "express";

import { HTTP_STATUS } from "~/constants/http-status";
import { isAdminRole, isSuperAdminUser } from "~/features/auth/auth.roles";

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(HTTP_STATUS.UNAUTHORIZED).json({ message: "Unauthorized" });
    return;
  }
  if (!isAdminRole(req.user.role)) {
    res.status(HTTP_STATUS.FORBIDDEN).json({ message: "Forbidden" });
    return;
  }
  next();
}

export function requireSuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(HTTP_STATUS.UNAUTHORIZED).json({ message: "Unauthorized" });
    return;
  }
  if (!isSuperAdminUser(req.user.role, req.user.username)) {
    res.status(HTTP_STATUS.FORBIDDEN).json({ message: "Forbidden" });
    return;
  }
  next();
}
