export type Role = "superadmin" | "admin" | "staff";

export interface AuthUser {
  role: Role;
  username: string;
  /** Database User.id for admin/staff accounts. */
  staffId?: string;
  /** Server session id (AuthSession.id). Required for authenticated requests. */
  sid?: string;
}
