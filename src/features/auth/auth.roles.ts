import { env } from "~/config/env";

import type { Role } from "~/features/auth/auth.types";

export function isSuperAdminUser(role: Role, username: string): boolean {
  return role === "superadmin" && username === env.ADMIN_USERNAME;
}

export function isAdminRole(role: Role): boolean {
  return role === "superadmin" || role === "admin";
}

export function isStaffRole(role: Role): boolean {
  return role === "staff";
}
