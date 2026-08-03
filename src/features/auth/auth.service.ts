import { env } from "~/config/env";
import { UnauthorizedError } from "~/errors/http-errors";
import { signAccessToken } from "~/features/auth/jwt";
import {
  createSessionWithinLimit,
  superAdminPrincipalKey,
} from "~/features/auth/session.service";
import type { Role } from "~/features/auth/auth.types";

export type LoginUserResponse = {
  role: Role;
  username: string;
  staffId?: string;
};

export async function loginWithCredentials(
  usernameRaw: string,
  rawPassword: string,
  userAgent?: string | null,
): Promise<{ token: string; user: LoginUserResponse }> {
  const username = usernameRaw.trim();

  if (username !== env.ADMIN_USERNAME || rawPassword !== env.ADMIN_PASSWORD) {
    throw new UnauthorizedError("Invalid username or password");
  }

  const sid = await createSessionWithinLimit(
    superAdminPrincipalKey(username),
    null,
    userAgent,
  );
  const token = signAccessToken({ role: "superadmin", username, sid });
  return { token, user: { role: "superadmin", username } };
}
