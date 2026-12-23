# QA Plan — Storefront POS

## Scope and execution guardrails

This plan is based on the checked-in source, Prisma schema and migrations. No application code was changed, and no tests or database commands were run. Execute all data-changing checks only against an isolated PostgreSQL 16 test database (for example, a separately named Docker database/volume and a dedicated test `DATABASE_URL`). Never point fixtures, migrations, browser automation or restore drills at production or a user's live data.

The project has Next.js pages and server actions, but no `src/app/api` route handlers were found. There are no test files or test script in `package.json`; `lint` and `build` are the supplied code checks.

## Modules and existing user flows

| Module | Routes / code | Implemented flow and role behavior |
|---|---|---|
| Authentication and sessions | `/login`; `src/app/login/actions.ts`; `src/lib/auth/session.ts` | Email/password login, shop/user active checks, database-backed 14-day session, logout. Login applies to both owner and employee. |
| Dashboard | `/` | 7/30-day KPIs, sales chart, statuses, recent orders and low-stock alerts. Employees see their own sales and pending orders; owners see shop-wide order figures. |
| Checkout / orders | `/orders`, `/orders/new`, `/orders/[orderId]`; `src/features/orders/*` | Browse shop sales, create cart, select customer and payment method, optionally combine one discount and offer (offer first), complete sale immediately, record payment/tender/change, decrement stock and write movement records transactionally. Optional barcode scan is present in checkout UI. |
| Tax, returns and receipts | Order checkout/details, settings and `src/features/orders/return-*` | Optional shop tax is applied after offer and discount; sale supports cash, credit card or bank transfer. Employees and owners can record partial cash refunds, mark returned quantities sellable for restocking, cancel an untouched completed sale, view the on-screen receipt and print it with browser printing. |
| Inventory and stock | `/inventory`, `/inventory/[itemId]`; `src/features/inventory/*` | Browse/filter/sort active products, inspect movement history, owner creates/edits/archives products and makes reasoned stock-in/out adjustments. Employees can browse; owner controls are enforced in actions. Product URL images are supported; uploads are not configured. |
| Categories | `/categories`; inventory category controls | Owner creates, renames and removes categories (removal prevented while active products are assigned); employees can view. |
| Discounts | `/discounts`; `src/features/discounts/*` | Owner creates/edits/duplicates/deletes/activates fixed or percent order/item/category discounts with dates and minimum order amount. Checkout validates shop, active dates, scope and eligibility. Employees can view/use eligible discounts. |
| Offers | `/offers`; `src/features/offers/*` | Owner creates/edits/duplicates/deletes/activates buy-X-get-Y or bundle-price offers for selected products and date range. Checkout validates eligibility. Employees can view/use eligible offers. |
| Employees | `/employees`; `src/features/employees/*` | Owner creates employee accounts and activates/deactivates them; deactivation deletes their sessions. Employees are blocked from team management view/actions. |
| Profile | `/profile`; `src/features/profile/*` | Signed-in user updates own profile and changes password. |
| Shop settings / appearance | `/settings`; `src/features/settings/*`; theme provider | Owner updates shop name and, while no dependent records exist, currency. Employees see read-only shop settings. Light/dark theme is stored in browser local storage. |
| Shop provisioning | `scripts/create-shop.ts` | CLI creates shop, owner and default General category in a transaction; password is bcrypt-hashed. This is not a web route. |
| Shared shell/navigation | `src/components/business/*`; `/more` | Responsive app navigation, user/shop display, theme control and logout. `/more` exposes mobile navigation destinations. |
| Reports | `/reports` | Date range report of completed/approved orders: revenue, sale count, units, estimated gross profit and top products. Employees see their own sales; owners see all shop sales. |

### Roles actually present

- **OWNER:** shop-wide reporting and management of products, categories, stock, discounts, offers, employees and shop settings; can sell.
- **EMPLOYEE:** can sell, view inventory/catalogue, use configured discounts/offers, view all shop sales and reports, process returns/refunds and cancel sales, and manage own profile/password. No finer-grained permission roles exist.

### POS capabilities not found in current code

- Exchanges, emailed/SMS receipts and payment gateway integration are not implemented. Payment methods are recorded selections, not external processor integrations.
- Split tender: schema permits multiple payments, but checkout writes exactly one payment per sale.
- Saved/parked carts, suspended sales or checkout recovery across refresh; cart is client-side until submission.
- Customer directory/loyalty, purchase orders/suppliers, multi-location stock, cash drawer/reconciliation, offline mode, audit export, image upload, or backup/restore tooling.
- Public web shop creation/onboarding: the owner will provision shops directly through SQL.

## Test cases

Type describes the recommended first execution style. Automate stable calculations, validation, authorization and database invariants; retain exploratory/manual coverage for usability and device behavior.

| ID | Module | Scenario | Steps | Expected result | Priority | Type |
|---|---|---|---|---|---|---|
| AUTH-01 | Authentication | Valid owner and employee login | Sign in separately with active test accounts | Correct role/shop workspace opens; no password/hash is exposed | Critical | automated |
| AUTH-02 | Authentication | Invalid email/password and inactive account/shop | Try malformed email, wrong password, disabled user and disabled shop | Generic failure or login redirect; no session issued | Critical | automated |
| AUTH-03 | Authentication | Logout and session expiry | Logout; replay old cookie; test expired session | Cookie and DB session are invalid; protected routes redirect to login | Critical | automated |
| AUTH-04 | Authentication | Password change | Change using correct/incorrect current password; sign in with old/new password | Only valid change succeeds; bcrypt hash changes; expected session invalidation policy is confirmed | High | automated |
| ROLE-01 | Roles | Employee invokes owner-only actions directly | Submit owner server actions with employee session (product, stock, category, discount, offer, employee, settings) | Every action rejects without mutation, even when UI hides controls | Critical | automated |
| ROLE-02 | Roles | Employee cross-access to owner routes/data | Navigate directly to employee management; inspect order IDs from another cashier | Owner route is blocked; other cashier's order data is not returned | Critical | automated |
| INV-01 | Products | Create/edit/archive product | Owner creates valid product, edits details, archives it; employee attempts mutation | Correct values persist; stock not changed by edit; archived item leaves active catalogue; employee mutation rejected | High | automated |
| INV-02 | Products | SKU/barcode validation and uniqueness | Submit duplicate same-shop SKU/barcode, cross-shop values, blank/long values | Same-shop duplicates rejected; tenant policy and field limits enforced | High | automated |
| INV-03 | Products | Price precision and boundaries | Submit zero, negative, excess decimal precision, maximum safe price and huge values in each supported currency | Invalid prices rejected; valid minor-unit values round/store/display consistently without overflow | Critical | automated |
| CAT-01 | Categories | Create, rename, duplicate and remove | Exercise valid/invalid names; remove empty category and category with active products | Unique shop category; clear validation; populated category cannot be removed; product relation remains valid | High | automated |
| STOCK-01 | Stock | Add/remove and movement history | Adjust stock in/out with valid reason; attempt zero, negative, huge and overdraw quantities | Stock and signed movement update atomically; invalid/insufficient adjustment leaves both unchanged | Critical | automated |
| STOCK-02 | Stock | Sale and void/cancel inventory accounting | Complete a sale; inspect item stock and movement; verify no UI path claims unsupported void/refund | Sale decrements once and writes matching negative movement; missing void workflow is recorded as gap | Critical | automated |
| SALE-01 | Cart | Product selection, quantity and barcode | Add/remove products; change quantity; scan valid/unknown barcode; scan twice; add out-of-stock item | Cart lines are unique and accurate; scanner resolves correct product; invalid/out-of-stock actions are clear | High | manual |
| SALE-02 | Checkout | Valid cash sale and change | Sell multiple items, enter exact and excess tender, complete | Server recalculates prices/totals; completed order, payment, change and stock movements agree | Critical | automated |
| SALE-03 | Checkout | Non-cash payment methods | Complete CARD, BANK_TRANSFER, MOBILE_PAYMENT and OTHER sales | Correct method is recorded, amount equals authoritative total, change is zero | Critical | automated |
| SALE-04 | Checkout | Client total/price manipulation | Alter submitted line price/total, discount amount, shop/item IDs and payment amount in request | Server ignores client monetary totals and enforces current same-shop prices and eligibility | Critical | automated |
| SALE-05 | Checkout | Empty, duplicate, malformed and oversized cart | Submit empty lines, malformed JSON, duplicate IDs, 101 lines, quantity 0/negative/over limit | Request rejected with no order/payment/stock mutation | Critical | automated |
| SALE-06 | Checkout | Discount calculation and boundaries | Exercise percent 1/100, fixed amount above eligible subtotal, item/category/order scope, minimum, inactive/expired and foreign-shop IDs | Eligibility enforced; discount is capped to eligible subtotal; total never negative; foreign data inaccessible | Critical | automated |
| SALE-07 | Checkout | Buy/get and bundle offer calculations | Test exact threshold, multiple cycles, mixed prices/quantities, missing product and bundle count | Discount matches documented business rule and never exceeds subtotal; unavailable/invalid offer rejected | Critical | automated |
| SALE-08 | Checkout | Double-click/replay Pay and refresh mid-checkout | Trigger concurrent identical submissions; refresh before/after submit and retry | Define idempotency expectation; no duplicate sale/stock decrement, or document observed duplicate risk; committed success is discoverable | Critical | automated |
| SALE-09 | Checkout | Concurrent cashiers sell last unit | Two sessions sell same final unit concurrently | At most one sale commits; stock never negative; losing cashier receives recoverable conflict message | Critical | automated |
| SALE-10 | Checkout | Database/network failure during transaction | Interrupt/fail DB request during checkout; retry after recovery | No partial order/payment/stock/movement state; user gets recoverable feedback | Critical | automated |
| MONEY-01 | Money | Rounding and currency fractions | Test half-minor-unit boundaries and currencies with 0, 2 and 3 fraction digits across product, discount, bundle and display | Documented rounding is consistent between UI and server; no floating-point drift | Critical | automated |
| MONEY-02 | Money | Payment amount and change invariants | Test tender below/equal/above total; noncash submitted tender; zero/huge total | Cash must cover total and change = received-total; noncash amount = total and change = 0 | Critical | automated |
| MONEY-03 | Money | Reports reconcile to orders | Compare dashboard/reports totals, counts, units, product revenue and profit against fixture orders and payments | Totals match included statuses, dates, role scope and discount allocation rules | High | automated |
| ORD-01 | Orders | Search/filter/list/detail consistency | Inspect completed and legacy pending/approved/rejected/cancelled orders, then open detail as both roles | List and detail agree; tenant scope holds; both roles can view shop sales; payment and line snapshots display correctly | High | automated |
| ORD-02 | Returns/refunds | Full/partial cash refund and stock disposition | Return one or more quantities; vary sellable checkbox; repeat a return beyond original quantity | Cash refund is capped to remaining value; only sellable quantities restock; history and movement rows match | Critical | automated |
| REPORT-01 | Reports | Date ranges and timezone | Query single-day boundaries, invalid/reversed/future dates, DST-independent dates and events around Asia/Colombo midnight | Date inclusion and labels match an agreed Asia/Colombo business-day rule | High | automated |
| REPORT-02 | Reports | Empty and large datasets | Empty shop; large order/product volume and wide date range | Empty state is clear; values stay correct; response/query volume acceptable | Medium | automated |
| SET-01 | Settings | Shop name/currency | Owner changes name; attempt unsupported currency and change after records; employee submits directly | Supported currency validation and record lock hold; only owner mutates shop | High | automated |
| SHOP-01 | Shop creation | Provisioning CLI | Run against isolated DB with valid/missing/short-password/duplicate-email args | Transaction creates shop, owner and General category together; failures leave no partial records | High | automated |
| DB-01 | Database | Constraints, relations and migrations | Apply migrations to clean PostgreSQL 16 test DB; inspect FK/unique/index behavior and migration from prior schema | Migrations are repeatable/deployable; tenant uniqueness, referential actions and indexes match expected access patterns | Critical | automated |
| DB-02 | Database | Backup and restore | Create test backup, restore to a separate empty test DB, verify order/payment/stock consistency | Documented restore yields usable, internally consistent application data | High | manual |
| SEC-01 | Security | Tenant isolation across every operation | Use two shops; substitute IDs in every route/action (items, categories, orders, discounts, offers, users, settings) | No cross-shop read or mutation; errors do not disclose other tenant existence | Critical | automated |
| SEC-02 | Security | XSS/injection and unsafe rendering | Enter markup/script-like strings into names, customer fields, reason, URL; probe query/form values | Output is safely escaped; Prisma queries remain parameterized; no executable stored content | Critical | automated |
| SEC-03 | Security | CSRF/session cookie/rate limiting | Cross-site action attempts; inspect cookie flags; brute-force login and repeated expensive actions | SameSite/HttpOnly/Secure behavior meets deployment needs; CSRF and rate-limit policy is verified or gap recorded | High | automated |
| SEC-04 | Security | Passwords, secrets and dependencies | Inspect source/history/config for secrets; inspect `.env` ignore behavior; run dependency audit | No credentials in tracked files; hashes are not reversible; vulnerabilities are triaged by severity | Critical | automated |
| UI-01 | UI/UX | Responsive layouts and forms | Exercise dashboard, inventory, checkout, reports, modals and settings at desktop/tablet/mobile widths | No clipped/overlapping controls; touch targets and forms remain usable | Medium | manual |
| UI-02 | UI/UX | Loading, empty and error states | Simulate empty data, validation errors, slow action, server failure and repeated submit | Clear status/error feedback; pending controls prevent accidental repeat where applicable; recovery path is apparent | High | manual |
| UI-03 | UI/UX | Keyboard, scanner and accessibility | Keyboard-only navigation, focus in dialogs, screen-reader labels/status, contrast/zoom; scanner with Enter and rapid input | Logical focus/order, accessible names and errors, usable scanner behavior, no keyboard trap | High | manual |
| PERF-01 | Performance | Large catalogue and transaction history | Seed realistic large test fixtures; measure inventory/search, checkout, dashboard and report query/page load | Agreed latency targets met; no unbounded fetch/render or avoidable N+1 behavior | Medium | automated |
| QUAL-01 | Code quality | TypeScript, lint, build and existing tests | Run `npx tsc --noEmit`, `npm run lint`, `npm run build`; inventory test scripts/files | Checks pass or findings are categorized; build is run with isolated test configuration and no production DB writes | High | automated |

## Risks observed in source (not confirmed defects)

These are test targets inferred from implementation. They are **suspected risks**, not confirmed bugs; no runtime checks were performed.

| Ref | Observation and risk to verify | Location |
|---|---|---|
| R-01 | Checkout validates stock and updates items inside a serializable transaction with conflict handling, but there is no request idempotency key or uniqueness guard for a repeated submission. Double-click/retry may create duplicate completed sales if both requests execute sequentially. | `src/features/orders/actions.ts:37-65,154-161,165-207` |
| R-02 | One payment method per sale is intentional. Verify that checkout only accepts cash, credit card or bank transfer and that no UI suggests split tender. | `src/features/orders/actions.ts:10-20`; `src/features/orders/checkout.tsx` |
| R-03 | Date handling now uses Asia/Colombo offsets for promotion dates and report boundaries, but midnight and month/year boundary behavior remains unverified at runtime. | `src/features/discounts/actions.ts`; `src/features/offers/actions.ts`; `src/app/reports/page.tsx`; `src/app/page.tsx` |
| R-04 | Buy/get free item selection and repeated bundle allocation are implemented with multiple quantity paths. Validate selected free quantities, mixed products and repeated bundles against the agreed rules. | `src/features/orders/actions.ts`; `src/features/orders/checkout.tsx` |
| R-05 | Checkout snapshots offer discount, discount and tax separately while `OrderItem.lineTotal` remains undiscounted. Reports and refunds allocate totals across lines; verify rounding and reconciliation at minor-unit boundaries. | `src/features/orders/actions.ts`; `src/features/orders/return-actions.ts`; `src/app/reports/page.tsx` |
| R-06 | Reports include `APPROVED` and `COMPLETED`, and dashboard counts both as completed; new checkout creates `COMPLETED`. Legacy order statuses may affect totals and need explicit reconciliation rules. | `src/app/reports/page.tsx:43-50`; `src/app/page.tsx:36-58` |
| R-07 | Report query fetches every matching order and all lines before aggregating in application memory. Very large periods/tenants may increase latency and memory use. | `src/app/reports/page.tsx:43-54,56-99` |
| R-08 | Schema has integer columns and uniqueness/foreign-key constraints but no database CHECK constraints for nonnegative stock/prices, valid order totals, quantities, payment amounts or date ordering. Server validation is important; test direct/concurrent writes and migration assumptions. | `prisma/schema.prisma:65-85,89-156`; migrations under `prisma/migrations/` |
| R-09 | Discount/offer `targetIds` and `itemIds` are scalar arrays, not relational foreign keys. Deleting/archiving target records can leave stale references; checkout handles some unavailable offer products but behavior needs verification. | `prisma/schema.prisma:169-201`; `src/features/orders/actions.ts:139-142` |
| R-10 | Session cookie sets `secure` only in production and `sameSite: "lax"`; no explicit CSRF token or login rate limiter is visible in session/login actions. Verify deployment proxy/TLS and abuse controls. | `src/lib/auth/session.ts:24-31`; `src/app/login/actions.ts:16-45` |
| R-11 | Shop creation accepts credentials as command-line arguments, which can be captured by shell history/process listings depending on environment. Review operational handling; never use real credentials in QA. | `scripts/create-shop.ts:11-18` |
| R-12 | `package.json` defines no `test` script and repository inventory found no test/spec files. Automated regression coverage is currently absent or external. | `package.json:5-17`; repository file inventory |
| R-13 | No backup/restore script or procedure appears in README/scripts; recovery capability is unverified. | `README.md`; `scripts/` |
| R-14 | Product edit does not alter stock and stock changes use a separate movement action, which is a good invariant to protect. Archive does not prevent historical order relations; verify archived product sale and history expectations. | `src/features/inventory/actions.ts:147-210,267-284`; `prisma/schema.prisma:72-85,137-147` |

## Recommended tools and execution order

1. **Isolate environment:** provision a disposable PostgreSQL 16 database on the documented port `5440` under a unique database name/volume; set a QA-only `DATABASE_URL`. Verify connection target before every migration, seed, backup or restore operation. Use generated fixtures with no real customer or employee data.
2. **Static baseline:** inspect all routes/actions (as mapped above), then run TypeScript check, ESLint and production build. Resolve environment/config blockers before browser tests. `npm run lint` and `npm run build` are available; no test runner is configured.
3. **Unit/integration foundation:** add a test harness after approval (Vitest or Jest for pure calculations; Playwright for browser flows; Prisma integration tests against disposable PostgreSQL). Prioritize money conversion/discount/offer calculations, action validation, auth/role/tenant scoping, transaction invariants and time boundaries.
4. **Functional smoke:** create the test shop and owner through the agreed operator-managed SQL setup using test credentials; add employee, categories and products; exercise login/profile/settings, stock changes, discounts/offers, checkout methods, orders and reports.
5. **Money and concurrency:** use table-driven boundary tests for precision and values; then parallel checkout/stock tests and repeated Pay/network interruption tests. Compare order, payment, item stock and movement rows after each run.
6. **Security:** direct server-action invocation and tenant-ID substitution for every mutation/read, then XSS/injection, cookie/CSRF/rate-limit checks and `npm audit` (or approved dependency scanner). Do not treat hidden UI controls as authorization.
7. **UI/accessibility/performance:** Playwright across desktop/tablet/mobile plus keyboard/screen reader checks; use realistic large synthetic datasets and collect page/query latency.
8. **Recovery and regression:** perform backup/restore only between disposable databases; rerun full automated suite and a manual end-to-end cashier flow after fixes.

Suggested tools: Playwright, Vitest (or Jest), Prisma Client against disposable PostgreSQL 16, axe-core, browser devtools/Lighthouse, `npx tsc --noEmit`, ESLint, `npm audit` or an approved SCA scanner, and PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` on representative test queries.

## Business rules confirmed with the owner

1. Returns and refunds are required. Returned sellable items increase available stock; damaged/unsellable returns need a separate disposition. The implementation must link returns to the original sale, prevent returning/refunding more than the original quantity/amount, record a reason and refund method, and retain an audit trail.
   - Both employees and owners may process returns/refunds.
   - Refunds are issued in cash only.
   - A separate Cancel sale action is required.
2. Tax is optional and off by default. The owner can enable a shop-wide tax rate; enabled tax is added on top of item prices at checkout.
3. One payment method is recorded per sale. Cashiers choose the method used, including cash, bank transfer or credit card. Split tender is not required.
4. A sale may combine a discount and an offer.
   - Apply the offer first, then calculate the discount on the remaining eligible amount.
5. For buy-X-get-Y offers, the employee selects which eligible item is free; the cheapest item is not automatically selected.
   - Bundle pricing applies once for each complete bundle in the cart.
6. Sales reports and offer dates use Sri Lanka time (Asia/Colombo). A new business day starts at midnight Sri Lanka time.
7. Employees may see all sales in their shop, not only their own sales.
8. Performance planning target: a few thousand products and tens of thousands of sales.
9. Receipts should be available both on screen and for printing.
   - A normal browser print layout is sufficient; no special thermal-printer integration is required for the first version.
10. Passwords require at least 8 characters and repeated failed logins should be slowed or temporarily blocked.
11. Shop creation is performed by the operator directly through SQL; no public self-service shop creation flow is required.
12. Backup schedule, retention and recovery targets will be configured after the site is live. Defer production backup configuration; QA restore drills should still use disposable databases.

### Remaining decisions for implementation

- Confirm how the cashier selects the free item within a multi-quantity buy/get offer.
