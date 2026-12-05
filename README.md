# Kitchen Order Tracker

A live order system for restaurants. Waiters take orders on their phone, the kitchen sees them appear instantly on a board, and the waiter is notified the moment a dish is ready to serve. It replaces paper chits and shouting across the pass.

**Stack:** Node.js, Express, Socket.io, SQLite (backend) and React with Vite (frontend). Built with the help of Claude Code. Tested with Jest, Supertest and socket.io-client.

## What each person gets

| Role | Screen |
|---|---|
| **Waiter** | Menu with quantity buttons and a note per dish ("less spicy"), table number, **Send to kitchen**, a live list of their own orders, **Mark served** when a dish is ready, **Cancel** before the kitchen starts. A toast pops up when a table's order is ready. |
| **Chef** | Live board with three columns (New, Cooking, Ready to serve). Orders waiting 15+ minutes turn red. One tap to start cooking or mark ready. An "Out of stock?" panel switches a dish off so waiters cannot order it. |
| **Admin** | Everything above, plus menu management (add dishes, edit prices, toggle availability), a daily report (revenue, orders, average minutes to ready, top dishes) and staff account creation. |

## How it works

```
React app  --REST-->  Express API  --SQLite
    ^                     |
    +----- WebSocket -----+   (Socket.io rooms: "kitchen" and "waiter:<id>")
```

- **Order state machine:** `placed -> preparing -> ready -> served`, and `placed -> cancelled`. Skipping steps or changing a finished order returns `409`. Each move is limited by role: only the chef starts and finishes cooking, only the waiter who took the order serves or cancels it.
- **Prices are snapshotted.** Item name and price are copied onto the order, so changing the menu later never rewrites old bills.
- **Realtime:** the REST layer emits events on an `EventEmitter`; `src/realtime.js` turns them into Socket.io messages. The kitchen room gets every order, each waiter only hears about their own. Sockets are authenticated with the same JWT as the API.
- **Transactions:** creating an order and every status change run inside one database transaction.
- **Security:** bcrypt password hashes, JWT auth, Joi validation on every input, role checks on every route. Registration is open only for the very first (admin) account.

## Run it

```bash
npm install
npm run build          # builds the React app into client/dist
npm run seed           # optional demo data (menu + 3 accounts)
npm start              # http://localhost:4000
```

Demo logins after seeding (password `password123`): `admin@demo.dev`, `waiter@demo.dev`, `chef@demo.dev`.

Without seeding, open the app and click **First time? Create the admin account**, then add staff and dishes from the Admin tabs.

Development with hot reload (two terminals):

```bash
npm run dev                       # API on :4000
cd client && npm install && npm run dev   # React on :5173, proxies /api and WebSocket to :4000
```

Docker: `docker compose up --build` (multi-stage image builds the React app, then serves it from Node).

Tests: `npm test` (20 integration tests, including WebSocket delivery).

Set `JWT_SECRET` in production (see `.env.example`).

## REST API

All routes are under `/api` and need `Authorization: Bearer <token>` except `/auth/*` and `/health`.

| Method | Route | Who | Description |
|---|---|---|---|
| POST | `/auth/register` | first user only | Create the admin account |
| POST | `/auth/login` | anyone | Returns user and token |
| POST | `/users` | admin | Create staff (admin, waiter, chef) |
| GET | `/menu` | all | List dishes |
| POST | `/menu` | admin | Add a dish |
| PATCH | `/menu/:id` | admin, chef (availability only) | Update a dish |
| POST | `/orders` | waiter, admin | Place an order `{ table_no, items: [{ menu_item_id, quantity, note }] }` |
| GET | `/orders?status=&table_no=&page=&limit=` | all (waiters see only their own) | List orders |
| GET | `/orders/:id` | all (waiters: own) | One order |
| PATCH | `/orders/:id/status` | by transition | `{ status: "preparing" \| "ready" \| "served" \| "cancelled" }` |
| GET | `/reports/daily?date=YYYY-MM-DD` | admin | Orders by status, revenue, average minutes to ready, top dishes |

Socket.io events (connect with `{ auth: { token } }`): `order:new`, `order:updated`.

## Project structure

```
src/                 Node API
  app.js, server.js  Express app, HTTP server
  orders.js          Order state machine and queries
  realtime.js        Socket.io rooms and auth
  routes/            auth, menu, orders, reports
  middleware/        JWT + roles, validation, error handler
client/              React app (Vite)
  src/components/    Login, Waiter, Kitchen, Admin, OrderCard
  src/useOrders.js   Loads orders and keeps them live over WebSocket
tests/api.test.js    Integration tests
```

## Ideas for later

- Print or sound alert for new orders on the kitchen display
- Split bills and payments
- Per-table QR codes so guests can order themselves
- Move from SQLite to PostgreSQL for multi-outlet use
