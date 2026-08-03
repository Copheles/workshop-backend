# Authentication

## What Was Implemented

The authentication feature handles login, current-user lookup, logout, and staff password changes.

## Endpoints

- `POST /auth/login`
- `GET /auth/me`
- `POST /auth/logout`
- `PATCH /auth/password`

## Behavior

- Login accepts `username` and `password`.
- Admin credentials come from environment variables.
- Staff credentials are checked against the `User` table.
- Successful login returns a token and also sets the `auth_token` cookie.
- Protected routes read auth from the cookie or `Authorization: Bearer <token>`.
- Staff users can change their own password.
- Admin password is managed through environment variables, not the database.

## Main Files

- `src/features/auth/auth.routes.ts`
- `src/features/auth/auth.controller.ts`
- `src/features/auth/auth.service.ts`
- `src/features/auth/require-auth.ts`

