# Stock Movement

## What Was Implemented

The stock movement module records inventory audit history and updates `Product.stockQty` transactionally.

## Model

`StockMovement` includes:

- `id`
- `productId`
- `type`: `IN`, `OUT`, `OUT_RETURN`, or `REPACK`
- `quantity`
- `buyPrice`
- `note`
- `createdById`
- `createdAt`

## Endpoints

- `POST /api/stock-movements`
- `GET /api/stock-movements`
- `GET /api/stock-movements/:id`

## Rules

- `productId`, `type`, and `quantity` are required.
- `quantity` must be a positive integer.
- `buyPrice` must be greater than or equal to `0` when provided.
- `IN` increases `stockQty`.
- `OUT` decreases `stockQty`.
- `OUT` rejects when stock is insufficient.
- `OUT_RETURN` increases `stockQty`.
- `REPACK` creates a movement record only for now.
- Movement creation and stock update happen in a Prisma transaction.
- Staff movements store `createdById`; env-admin movements store `null`.
- Update and delete are not implemented for stock movements.

## List Filters

`GET /api/stock-movements` supports:

- `productId`
- `type`
- `fromDate`
- `toDate`
- `search`
- `page`
- `limit`

## Main Files

- `src/features/stock-movement/stock-movement.routes.ts`
- `src/features/stock-movement/stock-movement.controller.ts`
- `src/features/stock-movement/stock-movement.service.ts`
- `src/features/stock-movement/stock-movement.validation.ts`

