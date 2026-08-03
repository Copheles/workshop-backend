import jwt, { type SignOptions } from "jsonwebtoken";

import { env } from "~/config/env";
import type { AuthUser } from "~/features/auth/auth.types";

interface JwtClaims extends AuthUser {
  iat?: number;
  exp?: number;
}

export function signAccessToken(user: AuthUser & { sid: string }): string {
  const payload: Record<string, unknown> = {
    role: user.role,
    username: user.username,
    sid: user.sid,
  };
  if (user.staffId !== undefined) {
    payload.staffId = user.staffId;
  }
  const options = { expiresIn: env.JWT_EXPIRES_IN } as SignOptions;
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifyAccessToken(token: string): AuthUser {
  const decoded = jwt.verify(token, env.JWT_SECRET) as JwtClaims;
  return {
    role: decoded.role,
    username: decoded.username,
    staffId: decoded.staffId,
    sid: decoded.sid,
  };
}

/** Soft verify for logout — returns null if token is invalid/expired. */
export function tryVerifyAccessToken(token: string): AuthUser | null {
  try {
    return verifyAccessToken(token);
  } catch {
    return null;
  }
}

/** Maps common jsonwebtoken `expiresIn` strings to cookie max-age ms. */
export function jwtExpiresInToMs(expiresIn: string): number {
  const s = expiresIn.trim();
  const m = /^(\d+)\s*([smhd])$/i.exec(s);
  if (!m) {
    return 8 * 60 * 60 * 1000;
  }
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  switch (unit) {
    case "s":
      return n * 1000;
    case "m":
      return n * 60 * 1000;
    case "h":
      return n * 60 * 60 * 1000;
    case "d":
      return n * 24 * 60 * 60 * 1000;
    default:
      return 8 * 60 * 60 * 1000;
  }
}
