# Expenses

## Endpoints

- `POST /api/expenses`
- `GET /api/expenses`
- `GET /api/expenses/:id`
- `PATCH /api/expenses/:id`
- `DELETE /api/expenses/:id`

## Behavior

- Requires authentication.
- Records shop expenses for daily cash summary.
- Does not affect product stock.
- Reuses the existing `PaymentType` values.

## Required Fields

- `name`
- `amount`
- `paymentType`
- `expenseDate`

`amount` must be positive.

## List Filters

`GET /api/expenses` supports:

- `fromDate`
- `toDate`
- `paymentType`
- `category`
- `search`
- `page`
- `limit`

The list response is paginated and ordered by newest expense date first.
