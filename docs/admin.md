# Admin / Staff Management

## What Was Implemented

The admin feature lets an authenticated admin manage staff accounts.

## Endpoints

- `POST /admin/staff`
- `PATCH /admin/staff/:id/password`

## Behavior

- All admin routes require authentication and admin role.
- Admin can create staff users.
- Admin can reset a staff user's password.
- Duplicate usernames return a conflict error.

## Main Files

- `src/features/admin/admin.routes.ts`
- `src/features/admin/admin.controller.ts`
- `src/features/admin/staff.service.ts`
- `src/features/admin/require-admin.ts`

