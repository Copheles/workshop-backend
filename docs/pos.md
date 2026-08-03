# POS Product List

## What Was Implemented

The POS feature provides a sale-screen product list for product cards. It is separate from admin product CRUD.

## Endpoint

- `GET /api/pos/products`

## Behavior

- Requires authentication.
- Returns only products where `isActive=true` and `availability=AVAILABLE`.
- Includes out-of-stock products, but marks them as not sellable.
- Uses default ordering: `saleOrder asc`, then `name asc`, then `id asc`.

## Filters

`GET /api/pos/products` supports:

- `search`
- `topCategoryId`
- `subCategoryId`
- `barcode`
- `page`
- `limit`

`barcode` is an exact-match filter for scanner workflows.

## Response Item

Each item includes:

- `productId`
- `name`
- `code`
- `barcode`
- `sellingPrice`
- `discount`
- `finalPrice`
- `stockQty`
- `stockStatus`
- `isSellable`
- `topCategory`
- `subCategory`

## Computed Rules

- `stockQty <= 0`: `OUT_OF_STOCK`
- `stockQty > 0 && stockQty <= 5`: `LOW_STOCK`
- `stockQty > 5`: `IN_STOCK`
- `isSellable=false` when `stockQty <= 0`
- `finalPrice = sellingPrice - discount`, never below `0`

## Main Files

- `src/features/pos/pos.routes.ts`
- `src/features/pos/pos-product.controller.ts`
- `src/features/pos/pos-product.service.ts`
- `src/features/pos/pos-product.validation.ts`

