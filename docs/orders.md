# Order History

## Endpoints

- `GET /api/orders`
- `GET /api/orders/:id`
- `GET /api/orders/:id/receipt`

## Behavior

- Requires authentication.
- The list endpoint returns summary rows only and does not include order items.
- The detail endpoint returns receipt-ready order data with product snapshot fields from `OrderItem`.
- The receipt endpoint returns print-ready JSON only. It does not generate a PDF or image.

## List Filters

`GET /api/orders` supports:

- `search`
- `fromDate`
- `toDate`
- `paymentType`
- `status`
- `customerId`
- `page`
- `limit`

`search` matches `invoiceNumber`, customer name, and customer phone.

## List Response Item

Each item includes:

- `id`
- `invoiceNumber`
- `customerName`
- `subtotal`
- `itemDiscount`
- `orderDiscount`
- `deliveryFee`
- `taxAmount`
- `netTotal`
- `paymentType`
- `status`
- `createdAt`

## Detail Response

Order detail includes:

- `id`
- `invoiceNumber`
- `date`
- `cashier`
- `customer`
- `items`
- `payments`
- `totals`
- `notes`
- `status`

`items` use saved snapshot fields: `productName`, `productCode`, `unitPrice`, `discount`, `quantity`, and `lineTotal`.

Orders without a matching customer are displayed as `Walk-in Customer`.

## Receipt Response

`GET /api/orders/:id/receipt` includes:

- `shopInfo`
- `invoiceNumber`
- `date`
- `cashier`
- `customer`
- `items`
- `totals`
- `payments`
- `notes`

Receipt `items` use snapshot fields and expose `totalAmount` from the saved order item line total.
