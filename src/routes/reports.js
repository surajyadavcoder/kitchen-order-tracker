const express = require('express');
const Joi = require('joi');
const { validate } = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');

const schema = Joi.object({ date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/) });

module.exports = (db) => {
  const router = express.Router();

  router.get('/reports/daily', authenticate(db), requireRole('admin'), validate(schema, 'query'), (req, res) => {
    const date = req.query.date || new Date().toISOString().slice(0, 10);

    const counts = db
      .prepare(
        `SELECT status, COUNT(*) AS count FROM orders WHERE date(placed_at) = ? GROUP BY status`
      )
      .all(date);
    const byStatus = Object.fromEntries(counts.map((c) => [c.status, c.count]));

    const revenue = db
      .prepare(`SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE date(placed_at) = ? AND status = 'served'`)
      .get(date).revenue;

    // Average minutes from the order being placed to the kitchen marking it ready.
    const prep = db
      .prepare(
        `SELECT AVG((julianday(ready_at) - julianday(placed_at)) * 24 * 60) AS minutes
         FROM orders WHERE date(placed_at) = ? AND ready_at IS NOT NULL`
      )
      .get(date).minutes;

    const topItems = db
      .prepare(
        `SELECT oi.name, SUM(oi.quantity) AS quantity
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE date(o.placed_at) = ? AND o.status != 'cancelled'
         GROUP BY oi.name ORDER BY quantity DESC, oi.name LIMIT 5`
      )
      .all(date);

    res.json({
      date,
      orders_by_status: byStatus,
      revenue_served: Math.round(revenue * 100) / 100,
      avg_minutes_to_ready: prep === null ? null : Math.round(prep * 10) / 10,
      top_items: topItems,
    });
  });

  return router;
};
