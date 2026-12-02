# Grocery Billing Web App

A mobile-first billing application for seasonal grocery and pulses shops. Built with React, Tailwind CSS, Node.js, Express, and MongoDB.

## Folder Structure

- `backend/`: Express API, MongoDB models, bill sending endpoint
- `frontend/`: React + Vite + Tailwind mobile-first billing UI

## Features

- Billing with KG and PADI units, discounts, WhatsApp links, and printable receipts
- Inventory initialization, manual stock adjustments, and stock movement history
- Automatic stock deductions when a bill is completed; each PADI deducts 0.75 kg
- Admin account management: create accounts, change roles, reset passwords, and delete accounts
- Admin CRM: customer directory, bill totals, and purchase history, matched by phone number
- Customer records from existing bills appear in CRM automatically; admins can also add customers manually

## Setup

### Backend

1. Open a terminal in `backend/`
2. Run `npm install`
3. Create a `.env` file from `.env.example`
4. Set `MONGODB_URI`
5. Set `JWT_SECRET` to a random secret of at least 32 characters (for example, generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
6. Set `DEVELOPER_EMAIL` and `DEVELOPER_PASSWORD` for the Developer Admin account.
7. Start server: `npm run dev`

At startup, the backend creates the configured Developer account as an Admin or promotes an existing account with that email. Its password is bcrypt-hashed and synchronized from `DEVELOPER_PASSWORD` on each backend startup. Change the configured password in the backend environment and redeploy to rotate it. Other registered users always receive the regular User role, and registration cannot set an Admin role.

Stock and billing operations use MongoDB transactions when the database supports them. MongoDB Atlas supports transactions; a standalone local MongoDB uses a non-transactional fallback.

### Frontend

1. Open a terminal in `frontend/`
2. Run `npm install`
3. Create a `.env` file from `.env.example`
4. Start app: `npm run dev`

## Production Deployment

GitHub stores the source code; it does not run the Express API. Deploy `backend/` as a Node.js service and `frontend/` as a static Vite site. MongoDB Atlas can host the production database.

Configure these backend environment variables in the hosting provider:

- `MONGODB_URI` - Atlas connection string, including the database name
- `JWT_SECRET` - random secret of at least 32 characters
- `DEVELOPER_EMAIL` and `DEVELOPER_PASSWORD` - provision the Developer Admin on first startup
- `NODE_ENV=production`

Use `npm ci` as the backend build/install command and `npm start` as the start command. Allow the backend host's outbound IP addresses in Atlas Network Access. Keep credentials in the hosting provider's secret settings, never in GitHub.

For the frontend, use `frontend/` as the project root, `npm ci` as the install command, `npm run build` as the build command, and `dist` as the output directory. Set `VITE_API_URL` in the frontend build environment to the full backend API URL, for example `https://your-backend-host.example/api`. This value is embedded during the build, so changing it requires a frontend redeploy. The Vite `/api` proxy is for local development only.

This repository's deployment branch is `master`. If the hosting provider is configured for automatic deploys, set its production branch to `master`; pushing to GitHub alone does not change the provider's branch setting.

### Moving local MongoDB data to Atlas

For a fresh Atlas database, install MongoDB Database Tools and use `mongodump` to back up the local database and `mongorestore` to import it into Atlas. Keep the backup outside the repository and never commit it. Do not restore over a populated production database without planning how to merge existing data. After importing the database, do not run the sample seed script: it deletes existing products before inserting sample products.

If deploying to a new, empty database instead of migrating data, run `npm run seed` once to add sample products, then sign in and initialize stock from Stock Management. The seed script is destructive and must not be rerun against a database containing products.

The backend creates the `Inventory`, `StockMovement`, `Bill`, and `Customer` collections and their indexes at startup. Existing products and prices are not changed by stock initialization.

## API Endpoints

- `POST /api/auth/register` - create an account
- `POST /api/auth/login` - sign in and receive a bearer token
- `GET /api/auth/me` - verify the signed-in account
- `GET /api/products?search=` - search products (requires a bearer token)
- `GET /api/products/:id` - fetch a product by id (requires a bearer token)
- `POST /api/products` - create a product (requires a bearer token)
- `GET /api/stock` - read inventory (Admin)
- `GET /api/stock/movements` - read stock history (Admin)
- `POST /api/stock/initialize` - initialize missing product stock at 100 kg (Admin)
- `POST /api/stock/adjust` - record incoming, outgoing, or manual stock adjustment with a reason (Admin)
- `GET /api/users` - list accounts (Admin)
- `POST /api/users` - create a User or Admin account (Admin)
- `PATCH /api/users/:id` - update account details or role (Admin)
- `PATCH /api/users/:id/password` - reset an account password (Admin)
- `DELETE /api/users/:id` - delete an account (Admin; self-delete and deleting the configured or last Admin are blocked)
- `GET /api/customers` - list CRM customers with bill counts, total spend, and latest purchase (Admin)
- `POST /api/customers` - add a customer by name and 10-digit phone number (Admin)
- `GET /api/customers/:phone/history` - read a customer's bills and items (Admin)
- `POST /api/send-bill` - save a bill, deduct stock, and return its WhatsApp link (requires a bearer token)

## Notes

- The backend uses free WhatsApp link generation (`wa.me`)
- Ensure MongoDB is reachable from `MONGODB_URI`
- Stock is stored in kg; each PADI sale deducts 0.75 kg. Existing products and prices are not changed by stock initialization.
- The first explicit stock initialization adds 100 kg only to products without an inventory record; existing balances are never overwritten.
- The frontend's `.env.example` points to the local backend; production builds must use the deployed backend URL for `VITE_API_URL`
- CRM access is restricted to Admin accounts; bill history is matched by the customer's 10-digit phone number.
