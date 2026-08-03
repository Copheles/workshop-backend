import type { Request, Response } from "express";

import { ValidationError } from "~/errors/http-errors";
import { joiErrorToFieldErrors } from "~/utils/joi-error";

import * as authService from "~/features/auth/auth.service";
import {
  clearSessionCookies,
  createCsrfToken,
  setAuthCookie,
  setCsrfCookie,
} from "~/features/auth/auth-cookie";
import { readToken } from "~/features/auth/require-auth";
import { tryVerifyAccessToken } from "~/features/auth/jwt";
import { deleteSessionById } from "~/features/auth/session.service";
import { normalizeUserAgent } from "~/features/auth/device-label";
import { authLoginSchema } from "~/features/auth/auth.validation";

function sessionUser(req: Request) {
  const u = req.user!;
  return {
    role: u.role,
    username: u.username,
  };
}

function issueCsrf(res: Response, req: Request): string {
  const csrfToken = createCsrfToken();
  setCsrfCookie(res, csrfToken, req);
  return csrfToken;
}

export async function login(req: Request, res: Response): Promise<void> {
  const { error, value } = authLoginSchema.validate(req.body, {
    abortEarly: false,
  });
  if (error) {
    throw new ValidationError(joiErrorToFieldErrors(error));
  }

  const { token, user } = await authService.loginWithCredentials(
    value.username,
    value.password,
    normalizeUserAgent(req.headers["user-agent"]),
  );
  setAuthCookie(res, token, req);
  const csrfToken = issueCsrf(res, req);
  res.json({ user, csrfToken });
}

export function me(req: Request, res: Response): void {
  const csrfToken = issueCsrf(res, req);
  res.json({ user: sessionUser(req), csrfToken });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const token = readToken(req);
  if (token) {
    const user = tryVerifyAccessToken(token);
    await deleteSessionById(user?.sid);
  }
  clearSessionCookies(res, req);
  res.json({ ok: true });
}
