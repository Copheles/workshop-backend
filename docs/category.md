# Category Master Data

## What Was Implemented

The category module manages POS category master data with two supported levels: TOP and SUB.

## Model

`Category` includes:

- `id`
- `name`
- `type`: `TOP` or `SUB`
- `parentId`
- self relation for parent/children
- `createdAt`
- `updatedAt`

## Endpoints

- `POST /api/categories`
- `GET /api/categories`
- `GET /api/categories/:id`
- `PATCH /api/categories/:id`
- `DELETE /api/categories/:id`

## Rules

- `name` is required.
- `type` must be `TOP` or `SUB`.
- TOP categories must not have a parent.
- SUB categories must have a parent.
- SUB category parent must be a TOP category.
- Deleting a category with child SUB categories is blocked.
- All routes require authentication.

## Main Files

- `src/features/category/category.routes.ts`
- `src/features/category/category.controller.ts`
- `src/features/category/category.service.ts`
- `src/features/category/category.validation.ts`

