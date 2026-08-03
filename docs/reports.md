# Inventory Reports

## What Was Implemented

The report feature currently provides an Inventory Balance Report for Warehouse Summary and Web Stock Report screens.

## Endpoint

- `GET /api/reports/inventory-balance`

## Behavior

- Read-only endpoint.
- Uses `Product.stockQty` as the current stock balance.
- Does not recompute from stock movement history.
- Does not update stock.
- Uses `warehouseName = "Default Warehouse"` for now.
- Returns active products only by default.

## Response Data

Each report item includes:

- `productId`
- `name`
- `code`
- `barcode`
- `topCategory`
- `subCategory`
- `warehouseName`
- `stockQty`
- `sellingPrice`
- `availability`
- `stockStatus`

The response also includes:

- `summary.totalProducts`
- `summary.totalStockQty`
- `summary.lowStockCount`
- `summary.outOfStockCount`
- `meta.total`
- `meta.page`
- `meta.limit`
- `meta.totalPages`

## Stock Status Rules

- `stockQty <= 0`: `OUT_OF_STOCK`
- `stockQty > 0 && stockQty <= 5`: `LOW_STOCK`
- `stockQty > 5`: `IN_STOCK`

## Filters And Sorting

`GET /api/reports/inventory-balance` supports:

- `search`
- `topCategoryId`
- `subCategoryId`
- `availability`
- `stockStatus`
- `page`
- `limit`
- `sortBy`
- `sortOrder`

Allowed `sortBy` values:

- `name`
- `code`
- `stockQty`
- `sellingPrice`
- `availability`
- `stockStatus`
- `createdAt`
- `saleOrder`

## Main Files

- `src/features/report/report.routes.ts`
- `src/features/report/inventory-balance.controller.ts`
- `src/features/report/inventory-balance.service.ts`
- `src/features/report/inventory-balance.validation.ts`

## Sales Report

`GET /api/reports/sales` returns aggregated product sales from completed orders only.

Filters:

- `fromDate`
- `toDate`
- `topCategoryId`
- `subCategoryId`
- `productId`
- `paymentType`
- `page`
- `limit`

Each item includes:

- `productId`
- `productName`
- `productCode`
- `categoryName`
- `soldQty`
- `grossAmount`
- `discountAmount`
- `netAmount`
- `averageBuyPrice`
- `estimatedProfit`

The response also includes summary totals for sold quantity, gross amount, discount amount, net amount, and estimated profit.

Costing:

- New sales store FIFO `OrderItem.unitCost` at checkout (oldest stock-in layers first).
- Refund restocks create `OUT_RETURN` with `buyPrice` set from that line’s `unitCost` when present.
- `averageBuyPrice` in the API is the **effective unit cost** for the period: total line cost ÷ sold qty.
- Line cost uses `unitCost` when set; otherwise falls back to the weighted-average buy price from stock-in (`IN` rows with non-null `buyPrice`).
- `estimatedProfit` is `netAmount - lineCost` after refund adjustments.

## Cash Summary / Daily Closing

`GET /api/reports/cash-summary` returns aggregate completed-order totals for daily closing and cash-in-hand screens.

Filters:

- `date`
- `fromDate`
- `toDate`
- `cashierId`

If `date` is provided, it is treated as that calendar day and takes precedence over `fromDate` and `toDate`.

The response includes:

- `salesTotal`
- `itemDiscount`
- `orderDiscount`
- `deliveryFee`
- `taxAmount`
- `netSalesTotal`
- `orderCount`
- `soldItemQty`
- `totalExpenses`
- `expenseSummary`
- `cashInHand`
- `paymentSummary`

`paymentSummary` is grouped by payment type and includes `paymentType`, `amount`, and `count`.
`expenseSummary` is grouped by payment type and includes `paymentType`, `amount`, and `count`. `cashInHand` is cash sales minus cash expenses.
