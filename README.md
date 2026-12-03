# Grocery Billing Web App

A mobile-first billing application for seasonal grocery and pulses shops. Built with React, Tailwind CSS, Node.js, Express, and MongoDB.

## Folder Structure

- `backend/`: Express API, MongoDB models, bill sending endpoint
- `frontend/`: React + Vite + Tailwind mobile-first billing UI

## Features

- Admin account management: create accounts, change roles, reset passwords, and delete accounts
- Admin CRM: customer directory, bill totals, and purchase history matched by phone number
- Customers from existing bills appear in CRM automatically; admins can also add customers manually
- Inventory initialization, manual stock adjustments, and stock movement history
- Automatic stock deductions when a bill is completed; each PADI deducts 0.75 kg

## Setup

### Backend

1. Open a terminal in `backend/`
2. Run `npm install`
3. Create a `.env` file from `.env.example`
4. Set `MONGODB_URI`
5. Set `JWT_SECRET` to a random secret of at least 32 characters (for example, generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
6. Set `DEVELOPER_EMAIL` and `DEVELOPER_PASSWORD` for the Developer Admin account.
7. Start server: `npm run dev`

At startup, the backend creates the configured Developer account as an Admin, or promotes an existing account with that email. The password is bcrypt-hashed; it is set from the environment only when the account is first created or promoted. Other registered users always receive the regular User role, and registration cannot set an Admin role.

Stock initialization, manual stock movements, and completed bills use MongoDB transactions. Use MongoDB Atlas or configure local MongoDB as a replica set.

### Frontend

1. Open a terminal in `frontend/`
2. Run `npm install`
3. Create a `.env` file from `.env.example`
4. Start app: `npm run dev`

## Production Deployment

Pushing the repository to GitHub does not start the Express API. Deploy the `backend/` directory to a Node.js host and configure:

- `MONGODB_URI` - connection string for the production MongoDB database
- `JWT_SECRET` - random secret of at least 32 characters
- `DEVELOPER_EMAIL` and `DEVELOPER_PASSWORD` - provision the Developer Admin account
- `NODE_ENV=production`

Set the backend host's start command to `npm start`. Confirm the deployed backend responds at `/` before configuring the frontend.

Deploy `frontend/` as a static Vite site. Set `VITE_API_URL` in the frontend host's build environment to the full backend API URL, for example `https://your-backend-host.example/api`, and rebuild/redeploy the frontend. `VITE_API_URL` is embedded during the frontend build; changing it only at runtime will not update the built site. The Vite `/api` proxy is for local development only and is not included in production builds.

The API enables cross-origin requests by default. If your backend host or deployment proxy applies additional CORS restrictions, allow the frontend's production origin.

## API Endpoints

- `POST /api/auth/register` - create an account
- `POST /api/auth/login` - sign in and receive a bearer token
- `GET /api/auth/me` - verify the signed-in account
- `GET /api/products?search=` - search products (requires a bearer token)
- `GET /api/products/:id` - fetch a product by id (requires a bearer token)
- `POST /api/products` - create a product (requires a bearer token)
- `GET /api/stock` - read inventory (Developer Admin)
- `GET /api/stock/movements` - read stock history (Developer Admin)
- `POST /api/stock/initialize` - initialize missing product stock at 100 kg (Developer Admin)
- `POST /api/stock/adjust` - record incoming, outgoing, or manual stock adjustment with a reason (Developer Admin)
- `GET /api/users` - list accounts (Admin)
- `POST /api/users` - create a User or Admin account (Admin)
- `PATCH /api/users/:id` - update account details or role (Admin)
- `PATCH /api/users/:id/password` - reset an account password (Admin)
- `DELETE /api/users/:id` - delete an account (Admin; self-delete and deleting the configured or last Admin are blocked)
- `GET /api/customers` - list CRM customers with bill counts, total spend, and latest purchase (Admin)
- `POST /api/customers` - add a customer by name and 10-digit phone number (Admin)
- `GET /api/customers/:phone/history` - read a customer's bills and items (Admin)
- `POST /api/send-bill` - save a bill, deduct stock, and return its WhatsApp link (requires a bearer token)

The backend creates `Inventory`, `StockMovement`, `Bill`, and `Customer` collections as needed. Existing products and prices remain in the `Product` collection and are not changed by stock initialization.

## Key Features

- email/password registration and sign-in with protected billing APIs
- environment-provisioned Developer Admin account
- billing and stock-management tabs for the Developer Admin
- account-management and CRM tabs for the Developer Admin
- stock movement history and transaction-backed bill deductions
- mobile-first responsive UI
- on-demand product search in English or Tamil
- KG / PADI weight units
- editable price for bargaining
- quantity controls
- dynamic totals and discounts
- WhatsApp bill link generation and printable receipts

## Notes

- The backend uses free WhatsApp link generation (`wa.me`)
- Ensure MongoDB is reachable from `MONGODB_URI`
- Stock is stored in kg; each PADI sale deducts 0.75 kg. Existing products and prices are not changed by stock initialization.
- The first explicit stock initialization adds 100 kg only to products without an inventory record; existing balances are never overwritten.
- The frontend's `.env.example` points to the local backend; production builds must use the deployed backend URL for `VITE_API_URL`
