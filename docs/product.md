# Product / Item Master

## What Was Implemented

The product module manages POS item master data used by stock reports and sale screen product cards.

## Model

`Product` includes:

- `id`
- `name`
- `code`
- `barcode`
- `sellingPrice`
- `discount`
- `unit`
- `description`
- `type`: `STOCK_CONTROL` or `NO_STOCK_CONTROL`
- `availability`: `AVAILABLE` or `UNAVAILABLE`
- `topCategoryId`
- `subCategoryId`
- `saleOrder`
- `stockQty`
- `isActive`
- `createdAt`
- `updatedAt`

## Endpoints

- `POST /api/products`
- `GET /api/products`
- `GET /api/products/:id`
- `PATCH /api/products/:id`
- `DELETE /api/products/:id`

## Rules

- `name`, `code`, `sellingPrice`, `topCategoryId`, and `subCategoryId` are required.
- `code` must be unique.
- `barcode` must be unique when provided.
- `sellingPrice` and `discount` must be greater than or equal to `0`.
- `topCategoryId` must reference a TOP category.
- `subCategoryId` must reference a SUB category.
- The SUB category must belong to the TOP category.
- Delete is soft delete by setting `isActive=false`.
- Default listing returns active products only.
- Stock quantity changes are not handled by this module.

## List Filters

`GET /api/products` supports:

- `search`
- `topCategoryId`
- `subCategoryId`
- `availability`
- `isActive`
- `page`
- `limit`

## Main Files

- `src/features/product/product.routes.ts`
- `src/features/product/product.controller.ts`
- `src/features/product/product.service.ts`
- `src/features/product/product.validation.ts`

