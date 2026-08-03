## REST Client `.http` requests

These files are meant for the VS Code / Cursor **REST Client** extension (file format: `.http`).

### Usage
- Start the backend (default `http://localhost:3000`).
- Open `http/auth.http` and run **Login** first.
- Then run `Me`, `Admin`, category, product, POS, stock movement, and report requests.

### Cookie auth flow
`POST /auth/login` sets an `auth_token` cookie. REST Client keeps cookies per host, so follow-up
requests to the same `@baseUrl` will automatically include the cookie.

If cookie persistence is not working, you can manually copy the `Set-Cookie` value into a `Cookie:` header.

### Request collections
- `auth.http`: login, me, logout, staff password change.
- `admin.http`: staff creation and password reset.
- `category.http`: TOP/SUB category master data.
- `customer.http`: customer/member management.
- `product.http`: product/item master data.
- `pos.http`: POS sale-screen product cards.
- `checkout.http`: POS checkout transaction.
- `orders.http`: order history and receipt detail.
- `expense.http`: expense CRUD for daily closing.
- `stock-movement.http`: stock IN/OUT/OUT_RETURN/REPACK entries.
- `report.http`: inventory balance report.

