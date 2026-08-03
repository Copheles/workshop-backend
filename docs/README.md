# Backend Feature Docs

This folder documents the backend modules implemented in the POS API.

Start here:

- [System Overview](./system-overview.md)
- [System Overview - Burmese](./system-overview.my.md)
- [DigitalOcean Deploy Guide - Node.js + SQLite Burmese](./deploy-digitalocean-node-sqlite.my.md)
- [New DigitalOcean Droplet Deploy Guide - Node.js + SQLite Burmese](./deploy-new-digitalocean-droplet-node-sqlite.my.md)

## Features

- [Authentication](./auth.md)
- [Admin / Staff Management](./admin.md)
- [Category Master Data](./category.md)
- [Customers / Members](./customers.md)
- [Product / Item Master](./product.md)
- [POS Product List](./pos.md)
- [Checkout Transaction](./checkout.md)
- [Order History](./orders.md)
- [Expenses](./expenses.md)
- [Stock Movement](./stock-movement.md)
- [Inventory Reports](./reports.md)

## API Conventions

- Base URL during local development: `http://localhost:3000`
- Auth uses an `auth_token` HTTP-only cookie set by `POST /auth/login`.
- Protected routes use the existing `requireAuth` middleware.
- Validation errors use:

```json
{
  "message": "Validation failed",
  "errors": {
    "fieldName": ["Error message"]
  }
}
```

- Not found, conflict, unauthorized, and forbidden errors use the existing clean `{ "message": "..." }` response pattern.
