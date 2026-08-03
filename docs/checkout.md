# Checkout Transaction

## Endpoint

- `POST /api/checkout`

## Behavior

- Requires authentication.
- Creates a completed POS sale in one Prisma transaction.
- Recalculates totals on the backend.
- Rejects missing products, duplicate item product ids, insufficient stock, and underpaid sales.
- Rejects inactive or missing customers when `customerId` is provided.
- Treats missing `customerId` as `Walk-in Customer`.
- Creates order items with product snapshots, a payment record, stock movement `OUT` records, and decrements product stock.

## Request Body

```json
{
  "customerId": null,
  "items": [
    {
      "productId": "product-id",
      "quantity": 2,
      "unitPrice": 1500,
      "discount": 100
    }
  ],
  "paymentType": "CASH",
  "paidAmount": 3000,
  "orderDiscount": 0,
  "deliveryFee": 0,
  "taxAmount": 0,
  "notes": "Quick pay sale"
}
```

## Response

Returns the created order detail with:

- `invoiceNumber`
- order totals
- order items
- payment
- timestamps

Invoice numbers use `POS-YYYYMMDD-0001` format.
