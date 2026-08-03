# POS Backend စနစ်ခြုံငုံရှင်းလင်းချက်

## ရည်ရွယ်ချက်

ဒီ backend က online store အတွက် POS နဲ့ inventory စနစ်ကို ထောက်ပံ့ပေးတဲ့ API ဖြစ်ပါတယ်။ Express, Prisma, SQLite ကို အသုံးပြုထားပြီး staff/admin login, product setup, POS checkout, stock tracking, order history, customers, expenses နဲ့ reports တွေအတွက် authenticated REST APIs တွေကို ပေးထားပါတယ်။

Frontend က live cart state ကိုပဲ ထိန်းသိမ်းပါတယ်။ Backend ကတော့ checkout အပြီးသတ် sale request ကိုသာ လက်ခံပြီး completed sale data ကို သိမ်းဆည်းပါတယ်။

## အသုံးပြုထားသော နည်းပညာများ

- Runtime: Node.js + Express
- Database ORM: Prisma
- Database: SQLite
- Auth: `auth_token` HTTP-only cookie ထဲမှာ JWT သိမ်းထားပြီး Bearer token auth ကိုလည်း support လုပ်ပါတယ်
- Validation: Joi
- API style: REST JSON
- Error style: existing `HttpError` pattern နဲ့ clean JSON response ပြန်ပါတယ်

## Auth နှင့် Users

စနစ်မှာ user role နှစ်မျိုးရှိပါတယ်။

- `ADMIN`
- `STAFF`

Authentication endpoints တွေက `/auth` အောက်မှာရှိပါတယ်။ Protected business APIs တွေမှာ `requireAuth` middleware ကို အသုံးပြုပါတယ်။

Admin/staff management မှာ staff creation, login, logout, session lookup, password change/reset စတာတွေ ပါဝင်ပါတယ်။ Staff က ဖန်တီးတဲ့ records တွေဖြစ်တဲ့ stock movements, orders, expenses တွေမှာ ဖြစ်နိုင်သမျှ `createdById` ကို သိမ်းထားပါတယ်။

## Master Data

### Categories

Category က level နှစ်ဆင့် hierarchy ကို support လုပ်ပါတယ်။

- `TOP`
- `SUB`

Product တစ်ခုမှာ top category နဲ့ sub category နှစ်ခုလုံးကို ချိတ်ထားပါတယ်။ Sub category က ရွေးထားတဲ့ top category အောက်က category ဖြစ်ရပါမယ်။

Main APIs:

- `GET /api/categories`
- `POST /api/categories`
- `GET /api/categories/:id`
- `PATCH /api/categories/:id`
- `DELETE /api/categories/:id`

### Products

Product က inventory နဲ့ POS နှစ်ခုလုံးမှာ အသုံးပြုမယ့် item information တွေကို သိမ်းထားပါတယ်။

- name, code, barcode
- selling price နဲ့ product discount
- unit နဲ့ description
- product type
- availability
- top/sub category
- sale order
- stock quantity
- active flag

Product ကို delete လုပ်တဲ့အခါ hard delete မလုပ်ဘဲ `isActive=false` လုပ်ပါတယ်။

Main APIs:

- `POST /api/products`
- `GET /api/products`
- `GET /api/products/:id`
- `PATCH /api/products/:id`
- `DELETE /api/products/:id`

### Customers / Members

Customer module က POS member selection နဲ့ order history display အတွက် အသုံးပြုပါတယ်။

Customer fields:

- name
- phone
- address
- note
- isActive

Customer delete လုပ်တဲ့အခါ `isActive=false` လုပ်တဲ့ soft delete ဖြစ်ပါတယ်။ Checkout မှာ `customerId` ပါလာရင် active customer ဖြစ်မဖြစ် backend က စစ်ပါတယ်။ Customer မပါတဲ့ order တွေကို `Walk-in Customer` လို့ ပြပါတယ်။

Main APIs:

- `POST /api/customers`
- `GET /api/customers`
- `GET /api/customers/:id`
- `PATCH /api/customers/:id`
- `DELETE /api/customers/:id`

## POS Product List

POS product API က admin product CRUD နဲ့ သီးခြားဖြစ်ပါတယ်။ Sale screen product cards အတွက် active ဖြစ်ပြီး available ဖြစ်တဲ့ products တွေကို ပြန်ပေးပါတယ်။

Response မှာ ပါဝင်နိုင်တာတွေက:

- final price
- stock status
- sellable status
- category data

Main API:

- `GET /api/pos/products`

Barcode scanner workflow အတွက် exact barcode filter ကို support လုပ်ပါတယ်။

## Checkout Transaction

Checkout က frontend cart data ကနေ completed sale တစ်ခုကို ဖန်တီးပါတယ်။

Main API:

- `POST /api/checkout`

Backend က totals တွေကို ကိုယ်တိုင်ပြန်တွက်ပါတယ်။ Frontend ကပေးတဲ့ totals ကို မယုံကြည်ပါဘူး။

Checkout တစ်ခုလုပ်တဲ့အခါ Prisma transaction တစ်ခုထဲမှာ အောက်ပါတို့ကို ဖန်တီး/ပြင်ဆင်ပါတယ်။

- `Order`
- product snapshot fields ပါတဲ့ `OrderItem` rows
- `Payment`
- `OUT` type ဖြစ်တဲ့ `StockMovement` rows
- product stock decrement

အရေးကြီးတဲ့ behavior တွေ:

- Items array က empty မဖြစ်ရပါဘူး။
- Sale မဖန်တီးခင် product stock ကို စစ်ပါတယ်။
- Stock မလုံလောက်ရင် partial records မဖန်တီးပါဘူး။
- `paidAmount` က backend က ပြန်တွက်ထားတဲ့ `netTotal` ထက် မနည်းရပါဘူး။
- Invoice number format က `POS-YYYYMMDD-0001` ဖြစ်ပါတယ်။
- Optional `customerId` ပါလာရင် active customer ဖြစ်ရပါမယ်။
- Customer မပါရင် `Walk-in Customer` အဖြစ် သတ်မှတ်ပါတယ်။

Payment types:

- `CASH`
- `KBZPAY`
- `WAVEPAY`
- `CARD`
- `BANKING`

## Orders, Receipts, Invoices

Order history က table view နဲ့ receipt/detail view တွေအတွက် support လုပ်ပါတယ်။

Main APIs:

- `GET /api/orders`
- `GET /api/orders/:id`
- `GET /api/orders/:id/receipt`

List endpoint က lightweight ဖြစ်အောင် order items မပြန်ပါဘူး။ Summary fields တွေပဲ ပြန်ပါတယ်။

Order detail နဲ့ receipt endpoints တွေမှာ current Product data ကို မသုံးဘဲ `OrderItem` ထဲမှာ သိမ်းထားတဲ့ product snapshot fields တွေကို သုံးပါတယ်။ ဒါကြောင့် product name/price ပြောင်းသွားရင်တောင် invoice အဟောင်းတွေ မှန်ကန်နေပါတယ်။

Order search က အောက်ပါတို့ကို support လုပ်ပါတယ်။

- invoice number
- customer name
- customer phone

Receipt response က JSON only ဖြစ်ပါတယ်။ Backend က PDF သို့မဟုတ် image မထုတ်ပါဘူး။

## Stock Movement

Stock movements က manual inventory adjustments နဲ့ sale deductions တွေကို track လုပ်ပါတယ်။

Movement types:

- `IN`
- `OUT`
- `OUT_RETURN`
- `REPACK`

Main APIs:

- `POST /api/stock-movements`
- `GET /api/stock-movements`
- `GET /api/stock-movements/:id`

Manual `IN`, `OUT`, `OUT_RETURN` movements တွေက `Product.stockQty` ကို ပြောင်းပါတယ်။ လက်ရှိ implementation မှာ `REPACK` က movement record ပဲ သိမ်းပြီး stock ကို မပြောင်းပါဘူး။

Checkout လုပ်တဲ့အခါ sold items အတွက် `OUT` stock movements တွေကို အလိုအလျောက် ဖန်တီးပါတယ်။

## Expenses

Expenses က daily closing နဲ့ cash summary screens အတွက် အသုံးပြုပါတယ်။

Expense fields:

- name
- amount
- category
- payment type
- expense date
- note
- created by

Expenses တွေက stock ကို မထိပါဘူး။

Main APIs:

- `POST /api/expenses`
- `GET /api/expenses`
- `GET /api/expenses/:id`
- `PATCH /api/expenses/:id`
- `DELETE /api/expenses/:id`

## Reports

Reports တွေက server load နည်းအောင် aggregated data သို့မဟုတ် paginated data ကိုပဲ ပြန်ပေးဖို့ ဒီဇိုင်းလုပ်ထားပါတယ်။

### Inventory Balance

Main API:

- `GET /api/reports/inventory-balance`

လက်ရှိ active products တွေရဲ့ stock ကို `Product.stockQty` ကနေ report လုပ်ပါတယ်။

Response မှာ ပါဝင်တာတွေ:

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

Completed orders ထဲက order item sales တွေကို product အလိုက် aggregate လုပ်ပါတယ်။ Full orders သို့မဟုတ် raw order items မပြန်ပါဘူး။

Each item မှာ ပါဝင်တာတွေ:

- product id/name/code
- category name
- sold quantity
- gross amount
- discount amount
- net amount
- average buy price
- estimated profit

MVP အတွက် `averageBuyPrice` ကို မ implement ရသေးတဲ့အတွက် `0` အဖြစ် ပြန်ပါတယ်။

### Cash Summary / Daily Closing

Main API:

- `GET /api/reports/cash-summary`

Daily closing အတွက် completed orders နဲ့ expenses တွေကို aggregate လုပ်ပါတယ်။

Response မှာ ပါဝင်တာတွေ:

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

`cashInHand` ကို cash sales ထဲက cash expenses ကို နုတ်ပြီးတွက်ပါတယ်။

## Core Data Models

အရေးကြီးတဲ့ Prisma models:

- `User`
- `Category`
- `Customer`
- `Product`
- `StockMovement`
- `Order`
- `OrderItem`
- `Payment`
- `Expense`

အရေးကြီးတဲ့ enums:

- `Role`
- `CategoryType`
- `ProductType`
- `Availability`
- `StockMovementType`
- `OrderStatus`
- `PaymentType`

## Key Business Flows

### Sale Flow

1. Frontend က `/api/pos/products` ကနေ POS products တွေကို load လုပ်ပါတယ်။
2. Frontend က cart ကို local state အနေနဲ့ ထိန်းသိမ်းပါတယ်။
3. Frontend က finalized sale ကို `POST /api/checkout` ဆီပို့ပါတယ်။
4. Backend က customer, products, stock, payment, totals တွေကို validate လုပ်ပါတယ်။
5. Backend က order/payment/items/stock movements တွေကို transaction တစ်ခုထဲမှာ သိမ်းပါတယ်။
6. Frontend က checkout response သို့မဟုတ် `GET /api/orders/:id/receipt` ကနေ receipt ပြနိုင်ပါတယ်။

### Daily Closing Flow

1. Staff က checkout မှတစ်ဆင့် sales တွေကို record လုပ်ပါတယ်။
2. Staff က `/api/expenses` မှတစ်ဆင့် shop expenses တွေကို record လုပ်ပါတယ်။
3. Cash summary ကို `/api/reports/cash-summary` ကနေ load လုပ်ပါတယ်။
4. UI က sales total, expense total, payment breakdown, cash in hand တွေကို ပြပါတယ်။

### Inventory Flow

1. Products တွေကို stock quantity နဲ့ create လုပ်ပါတယ်။
2. Manual stock changes တွေကို stock movement APIs နဲ့ record လုပ်ပါတယ်။
3. Checkout က stock ကို အလိုအလျောက် deduct လုပ်ပါတယ်။
4. Inventory balance report က current `Product.stockQty` ကို ဖတ်ပါတယ်။

## API Conventions

Local development base URL:

```text
http://localhost:3000
```

Business APIs အများစုက `/api` အောက်မှာရှိပါတယ်။

Validation error format:

```json
{
  "message": "Validation failed",
  "errors": {
    "fieldName": ["Error message"]
  }
}
```

အခြား common errors:

```json
{
  "message": "Not found"
}
```

သို့မဟုတ်:

```json
{
  "message": "Conflict"
}
```

## Current MVP Notes

- Cart state က frontend-only ဖြစ်ပါတယ်။
- Receipt/invoice output က JSON only ဖြစ်ပါတယ်။
- Backend က PDF/image generation မလုပ်ပါဘူး။
- `Order.customerId` ကို database foreign key မဟုတ်ဘဲ nullable text အဖြစ် သိမ်းထားပါတယ်။
- Matching customer record ရှိရင် order APIs တွေက customer name ကို resolve လုပ်ပါတယ်။
- Product average buy price မ implement ရသေးတဲ့အတွက် sales report estimated profit မှာ `averageBuyPrice=0` ကို သုံးထားပါတယ်။
- Expenses တွေက cash summary ကိုပဲ သက်ရောက်ပြီး inventory ကို မထိပါဘူး။
