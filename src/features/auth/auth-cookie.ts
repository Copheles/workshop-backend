import type { Request, Response } from "express";
import { randomBytes } from "crypto";

import { env } from "~/config/env";

import {
  AUTH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
} from "~/features/auth/auth.constants";
import { jwtExpiresInToMs } from "~/features/auth/jwt";

const PROXY_HEADER = "x-pos-proxy";

function isProxiedRequest(req?: Request): boolean {
  return req?.headers[PROXY_HEADER] === "1";
}

function isCrossOriginApi(req?: Request): boolean {
  if (isProxiedRequest(req)) return false;

  return (
    Boolean(env.CORS_ORIGIN?.length) &&
    !env.CORS_ORIGIN!.includes("localhost") &&
    !env.CORS_ORIGIN!.includes("127.0.0.1")
  );
}

function baseCookieOpts(req?: Request): import("express").CookieOptions {
  const crossOrigin = isCrossOriginApi(req);

  return {
    sameSite: crossOrigin ? "none" : "lax",
    secure: crossOrigin || isProxiedRequest(req) || env.NODE_ENV === "production",
    path: "/",
  };
}

function authCookieOpts(req?: Request): import("express").CookieOptions {
  return {
    ...baseCookieOpts(req),
    httpOnly: true,
  };
}

function csrfCookieOpts(req?: Request): import("express").CookieOptions {
  return {
    ...baseCookieOpts(req),
    httpOnly: false,
  };
}

export function createCsrfToken(): string {
  return randomBytes(32).toString("hex");
}

export function setAuthCookie(
  res: Response,
  token: string,
  req?: Request,
): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...authCookieOpts(req),
    maxAge: jwtExpiresInToMs(env.JWT_EXPIRES_IN),
  });
}

export function setCsrfCookie(
  res: Response,
  csrfToken: string,
  req?: Request,
): void {
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...csrfCookieOpts(req),
    maxAge: jwtExpiresInToMs(env.JWT_EXPIRES_IN),
  });
}

export function clearAuthCookie(res: Response, req?: Request): void {
  res.clearCookie(AUTH_COOKIE_NAME, authCookieOpts(req));
}

export function clearCsrfCookie(res: Response, req?: Request): void {
  res.clearCookie(CSRF_COOKIE_NAME, csrfCookieOpts(req));
}

export function clearSessionCookies(res: Response, req?: Request): void {
  clearAuthCookie(res, req);
  clearCsrfCookie(res, req);
}
