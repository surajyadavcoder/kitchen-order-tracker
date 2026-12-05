CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin','waiter','chef')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS menu_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE,
  category   TEXT NOT NULL,
  price      REAL NOT NULL CHECK (price >= 0),
  available  INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  table_no     INTEGER NOT NULL CHECK (table_no > 0),
  status       TEXT NOT NULL DEFAULT 'placed'
               CHECK (status IN ('placed','preparing','ready','served','cancelled')),
  waiter_id    INTEGER NOT NULL REFERENCES users(id),
  total        REAL NOT NULL,
  placed_at    TEXT NOT NULL DEFAULT (datetime('now')),
  preparing_at TEXT,
  ready_at     TEXT,
  served_at    TEXT,
  cancelled_at TEXT
);

-- Name and price are copied from the menu at order time, so later menu
-- changes never rewrite old orders.
CREATE TABLE IF NOT EXISTS order_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id     INTEGER NOT NULL REFERENCES orders(id),
  menu_item_id INTEGER NOT NULL REFERENCES menu_items(id),
  name         TEXT NOT NULL,
  price        REAL NOT NULL,
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  note         TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
