# POS Backend System Overview

## Purpose

This backend powers a small POS and inventory system for an online store. It is built with Express, Prisma, and SQLite, and exposes authenticated REST APIs for staff/admin login, product setup, POS checkout, stock tracking, order history, customers, expenses, and reports.

The frontend owns the live cart state. The backend only receives finalized checkout requests and persists completed sales.

## Technology Stack

- Runtime: Node.js + Express
- Database ORM: Prisma
- Database: SQLite
- Auth: JWT stored in an `auth_token` HTTP-only cookie, also supporting Bearer token auth
- Validation: Joi
- API style: REST JSON
- Error style: clean JSON responses using the existing `HttpError` pattern

## Auth And Users

The system has two user roles:

- `ADMIN`
- `STAFF`

Authentication endpoints live under `/auth`. Protected business APIs use `requireAuth`.

Admin/staff management supports staff creation, login, logout, session lookup, and password changes/resets. Records created by staff, such as stock movements, orders, and expenses, store `createdById` where available.

## Master Data

### Categories

Categories support a two-level hierarchy:

- `TOP`
- `SUB`

Products reference both a top category and a sub category. Sub categories must belong to the selected top category.

Main APIs:

- `GET /api/categories`
- `POST /api/categories`
- `GET /api/categories/:id`
- `PATCH /api/categories/:id`
- `DELETE /api/categories/:id`

### Products

Products store item information used by both inventory and POS:

- name, code, barcode
- selling price and product discount
- unit and description
- product type
- availability
- top/sub category
- sale order
- stock quantity
- active flag

Products are soft-deleted with `isActive=false`.

Main APIs:

- `POST /api/products`
- `GET /api/products`
- `GET /api/products/:id`
- `PATCH /api/products/:id`
- `DELETE /api/products/:id`

### Customers / Members

Customers support POS member selection and order history display.

Customer fields:

- name
- phone
- address
- note
- isActive

Customer deletion is a soft delete by setting `isActive=false`. Checkout validates that a provided `customerId` exists and is active. Orders without a customer display as `Walk-in Customer`.

Main APIs:

- `POST /api/customers`
- `GET /api/customers`
- `GET /api/customers/:id`
- `PATCH /api/customers/:id`
- `DELETE /api/customers/:id`

## POS Product List

The POS product API is separate from admin product CRUD. It returns active, available products for sale screen cards.

It includes:

- final price
- stock status
- sellable status
- category data

Main API:

- `GET /api/pos/products`

Barcode exact-match filtering is supported for scanner workflows.

## Checkout Transaction

Checkout creates a completed sale from frontend cart data.

Main API:

- `POST /api/checkout`

The backend recalculates all totals and does not trust frontend totals.

Checkout creates, in one Prisma transaction:

- `Order`
- `OrderItem` rows with product snapshot fields
- `Payment`
- `StockMovement` rows of type `OUT`
- product stock decrements

Important behavior:

- Items cannot be empty.
- Product stock is checked before sale creation.
- If stock is insufficient, no partial records are created.
- `paidAmount` must be greater than or equal to recalculated `netTotal`.
- Invoice numbers use `POS-YYYYMMDD-0001` format.
- Optional `customerId` must reference an active customer.
- Missing customer means `Walk-in Customer`.

Payment types:

- `CASH`
- `KBZPAY`
- `WAVEPAY`
- `CARD`
- `BANKING`

## Orders, Receipts, And Invoices

Order history supports table views and receipt/detail views.

Main APIs:

- `GET /api/orders`
- `GET /api/orders/:id`
- `GET /api/orders/:id/receipt`

The list endpoint is intentionally lightweight and does not return order items. It returns summary fields only.

Order detail and receipt endpoints return product snapshot fields from `OrderItem`, not current product values. This keeps old invoices accurate even after product names or prices change.

Order search supports:

- invoice number
- customer name
- customer phone

Receipt responses are JSON only. The backend does not generate PDF or images.

## Stock Movement

Stock movements track manual inventory adjustments and sale deductions.

Movement types:

- `IN`
- `OUT`
- `OUT_RETURN`
- `REPACK`

Main APIs:

- `POST /api/stock-movements`
- `GET /api/stock-movements`
- `GET /api/stock-movements/:id`

Manual `IN`, `OUT`, and `OUT_RETURN` movements update `Product.stockQty`. `REPACK` records a movement but does not adjust stock in the current implementation.

Checkout automatically creates `OUT` stock movements for sold items.

## Expenses

Expenses support daily closing and cash summary screens.

Expense fields:

- name
- amount
- category
- payment type
- expense date
- note
- created by

Expenses do not affect stock.

Main APIs:

- `POST /api/expenses`
- `GET /api/expenses`
- `GET /api/expenses/:id`
- `PATCH /api/expenses/:id`
- `DELETE /api/expenses/:id`

## Reports

Reports are designed to return aggregated or paginated data with low server load.

### Inventory Balance

Main API:

- `GET /api/reports/inventory-balance`

Reports current active product stock from `Product.stockQty`.

It returns:

- product/category information
- warehouse name
- stock quantity
- selling price
- stock status
- summary counts
- pagination metadata

### Sales Report

Main API:

- `GET /api/reports/sales`

Aggregates completed order item sales by product. It does not return full orders or raw order items.

Each item includes:

- product id/name/code
- category name
- sold quantity
- gross amount
- discount amount
- net amount
- average buy price
- estimated profit

For MVP, `averageBuyPrice` is `0` because product average buy price is not implemented yet.

### Cash Summary / Daily Closing

Main API:

- `GET /api/reports/cash-summary`

Aggregates completed orders and expenses for daily closing.

It returns:

- sales total
- item discount
- order discount
- delivery fee
- tax amount
- net sales total
- order count
- sold item quantity
- total expenses
- payment summary grouped by payment type
- expense summary grouped by payment type
- cash in hand

`cashInHand` is calculated as cash sales minus cash expenses.

## Core Data Models

Important Prisma models:

- `User`
- `Category`
- `Customer`
- `Product`
- `StockMovement`
- `Order`
- `OrderItem`
- `Payment`
- `Expense`

Important enums:

- `Role`
- `CategoryType`
- `ProductType`
- `Availability`
- `StockMovementType`
- `OrderStatus`
- `PaymentType`

## Key Business Flows

### Sale Flow

1. Frontend loads POS products from `/api/pos/products`.
2. Frontend manages the cart locally.
3. Frontend submits finalized sale to `POST /api/checkout`.
4. Backend validates customer, products, stock, payment, and totals.
5. Backend creates order/payment/items/stock movements in one transaction.
6. Frontend can show the receipt from checkout response or `GET /api/orders/:id/receipt`.

### Daily Closing Flow

1. Staff records sales through checkout.
2. Staff records shop expenses through `/api/expenses`.
3. Cash summary is loaded from `/api/reports/cash-summary`.
4. UI displays sales total, expense total, payment breakdown, and cash in hand.

### Inventory Flow

1. Products are created with stock quantity.
2. Manual stock changes are recorded with stock movement APIs.
3. Checkout automatically deducts stock.
4. Inventory balance report reads current `Product.stockQty`.

## API Conventions

Base URL during local development:

```text
http://localhost:3000
```

Most business APIs are under `/api`.

Validation errors use:

```json
{
  "message": "Validation failed",
  "errors": {
    "fieldName": ["Error message"]
  }
}
```

Other common errors use:

```json
{
  "message": "Not found"
}
```

or:

```json
{
  "message": "Conflict"
}
```

## Current MVP Notes

- Cart state is frontend-only.
- Receipt/invoice output is JSON only.
- No PDF/image generation is performed by the backend.
- `Order.customerId` is stored as nullable text, not a database foreign key.
- Customer names are resolved in order APIs when matching customer records exist.
- Product average buy price is not implemented, so sales report estimated profit currently uses `averageBuyPrice=0`.
- Expenses affect cash summary only and do not affect inventory.
