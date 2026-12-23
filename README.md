# Storefront POS

A multi-shop point-of-sale and inventory application for general retail businesses, including clothing, book, and coffee shops. Owners manage products, categories, cashiers, discounts, and offers. Cashiers complete sales immediately, and the server records payment and stock changes together in a database transaction.

## Local development

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and adjust `DATABASE_URL` if needed.
3. Start PostgreSQL with `docker compose up -d db`.
4. Generate the Prisma client with `npm run db:generate`.
5. Apply local database migrations with `npm run db:migrate`.
6. Start Next.js with `npm run dev`.

Create a shop and its initial owner with `npm run create-shop -- --name "Example Shop" --owner "Shop Owner" --email owner@example.com --password "ChangeThisPassword"`.

For a deployed environment, set `DATABASE_URL`, run `npm run db:migrate:deploy`, and use `npm run build` and `npm start` to serve the production build. Never commit `.env` or real credentials.

## Project organization

- `src/app`: Next.js routes and shared layouts.
- `src/features`: business areas such as sales, inventory, and staff.
- `src/lib/db`: server-only database access.
- `prisma`: database schema and versioned migrations.
- `scripts`: operational commands such as creating the first shop.

## Current features

- Shop-scoped sign-in for owners and employees.
- Dashboard, reports, order history, and order details backed by PostgreSQL.
- Product and category management, stock adjustments, and item movement history.
- Immediate checkout with one selected method per sale: cash, credit card, or bank transfer. Cash checkout records tender and change.
- Optional shop-wide tax, applied after offers and discounts to new sales.
- One recorded payment method per sale: cash, credit card, or bank transfer.
- Partial returns with cash refunds, optional restocking of sellable items, and a separate full sale cancellation action.
- On-screen receipts and browser printing.
- Optional mobile barcode scanning at checkout. Owners can add a unique barcode to a product; cashiers can scan it or continue adding products manually.
- Product, category, and whole-order discounts, plus buy/get and bundle offers.
- Employee account management, profile updates, password changes, and shop settings.

The application uses server-side authorization and validates shop ownership for database changes. Currency is locked after shop records that depend on it have been created. Image uploads are not configured yet; product images can use an existing image URL.

## Useful commands

- `npm run dev`: start the local development server.
- `npm run lint`: check source files with ESLint.
- `npm run build`: create a production build.
- `npm run db:generate`: generate the Prisma client.
- `npm run db:migrate`: apply migrations in local development.
- `npm run db:migrate:deploy`: apply committed migrations in a deployed environment.
