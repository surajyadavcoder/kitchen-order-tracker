// Order state machine and data access, kept separate from the HTTP layer.
const { AppError } = require('./utils');

// status -> { next status: roles allowed to make the move }
const TRANSITIONS = {
  placed: { preparing: ['chef', 'admin'], cancelled: ['waiter', 'admin'] },
  preparing: { ready: ['chef', 'admin'] },
  ready: { served: ['waiter', 'admin'] },
  served: {},
  cancelled: {},
};

const TIMESTAMP_COLUMN = {
  preparing: 'preparing_at',
  ready: 'ready_at',
  served: 'served_at',
  cancelled: 'cancelled_at',
};

function getOrder(db, id) {
  const order = db
    .prepare(
      `SELECT o.*, u.name AS waiter_name FROM orders o JOIN users u ON u.id = o.waiter_id WHERE o.id = ?`
    )
    .get(id);
  if (!order) return null;
  order.items = db
    .prepare('SELECT menu_item_id, name, price, quantity, note FROM order_items WHERE order_id = ?')
    .all(id);
  return order;
}

function createOrder(db, waiter, { table_no, items }) {
  return db.transaction(() => {
    const lookup = db.prepare('SELECT * FROM menu_items WHERE id = ?');
    let total = 0;
    const lines = items.map((line) => {
      const item = lookup.get(line.menu_item_id);
      if (!item) throw new AppError(404, `Menu item ${line.menu_item_id} not found`);
      if (!item.available) throw new AppError(409, `"${item.name}" is not available right now`);
      total += item.price * line.quantity;
      return { item, line };
    });

    const info = db
      .prepare('INSERT INTO orders (table_no, waiter_id, total) VALUES (?, ?, ?)')
      .run(table_no, waiter.id, Math.round(total * 100) / 100);
    const insertLine = db.prepare(
      `INSERT INTO order_items (order_id, menu_item_id, name, price, quantity, note)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const { item, line } of lines) {
      insertLine.run(info.lastInsertRowid, item.id, item.name, item.price, line.quantity, line.note || null);
    }
    return getOrder(db, info.lastInsertRowid);
  })();
}

function changeStatus(db, user, orderId, nextStatus) {
  return db.transaction(() => {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) throw new AppError(404, 'Order not found');

    const allowedRoles = TRANSITIONS[order.status][nextStatus];
    if (!allowedRoles) {
      throw new AppError(409, `Cannot move an order from "${order.status}" to "${nextStatus}"`);
    }
    if (!allowedRoles.includes(user.role)) {
      throw new AppError(403, `Role "${user.role}" cannot move an order to "${nextStatus}"`);
    }
    if (user.role === 'waiter' && order.waiter_id !== user.id) {
      throw new AppError(403, 'Waiters can only change their own orders');
    }

    const col = TIMESTAMP_COLUMN[nextStatus];
    db.prepare(`UPDATE orders SET status = ?, ${col} = datetime('now') WHERE id = ?`).run(nextStatus, orderId);
    return getOrder(db, orderId);
  })();
}

module.exports = { TRANSITIONS, getOrder, createOrder, changeStatus };
