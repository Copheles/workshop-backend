# Customers / Members

## Endpoints

- `POST /api/customers`
- `GET /api/customers`
- `GET /api/customers/:id`
- `PATCH /api/customers/:id`
- `DELETE /api/customers/:id`

## Behavior

- Requires authentication.
- Provides member/customer records for POS selection and order history display.
- Deletes are soft deletes: `isActive=false`.
- Checkout accepts an optional `customerId`; when provided, it must reference an active customer.
- Orders without a customer are displayed as `Walk-in Customer`.

## Required Fields

- `name`

Optional fields:

- `phone`
- `address`
- `note`
- `isActive`

## List Filters

`GET /api/customers` supports:

- `search`
- `isActive`
- `page`
- `limit`

`search` matches customer `name` and `phone`. `isActive` defaults to `true`.
