const express = require('express');
const Joi = require('joi');
const { AppError, wrap } = require('../utils');
const { validate } = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const { getOrder, createOrder, changeStatus } = require('../orders');

const createSchema = Joi.object({
  table_no: Joi.number().integer().min(1).max(500).required(),
  items: Joi.array()
    .items(
      Joi.object({
        menu_item_id: Joi.number().integer().required(),
        quantity: Joi.number().integer().min(1).max(50).required(),
        note: Joi.string().trim().max(150).allow('', null),
      })
    )
    .min(1)
    .max(50)
    .required(),
});
const statusSchema = Joi.object({
  status: Joi.string().valid('preparing', 'ready', 'served', 'cancelled').required(),
});
const listSchema = Joi.object({
  status: Joi.string().valid('placed', 'preparing', 'ready', 'served', 'cancelled'),
  table_no: Joi.number().integer().min(1),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

module.exports = (db, bus) => {
  const router = express.Router();
  router.use('/orders', authenticate(db));

  router.post('/orders', requireRole('waiter', 'admin'), validate(createSchema), wrap((req, res) => {
    const order = createOrder(db, req.user, req.body);
    bus.emit('order:new', order);
    res.status(201).json({ order });
  }));

  router.get('/orders', validate(listSchema, 'query'), (req, res) => {
    const { status, table_no, page, limit } = req.query;
    const where = [];
    const params = [];
    if (status) { where.push('status = ?'); params.push(status); }
    if (table_no) { where.push('table_no = ?'); params.push(table_no); }
    // Waiters only see their own orders; chefs and admins see everything.
    if (req.user.role === 'waiter') { where.push('waiter_id = ?'); params.push(req.user.id); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM orders ${clause}`).get(...params);
    const ids = db
      .prepare(`SELECT id FROM orders ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, (page - 1) * limit);
    res.json({ page, limit, total, orders: ids.map((r) => getOrder(db, r.id)) });
  });

  router.get('/orders/:id', (req, res) => {
    const order = getOrder(db, req.params.id);
    if (!order) throw new AppError(404, 'Order not found');
    if (req.user.role === 'waiter' && order.waiter_id !== req.user.id) {
      throw new AppError(403, 'Waiters can only view their own orders');
    }
    res.json({ order });
  });

  router.patch('/orders/:id/status', validate(statusSchema), wrap((req, res) => {
    const order = changeStatus(db, req.user, req.params.id, req.body.status);
    bus.emit('order:updated', order);
    res.json({ order });
  }));

  return router;
};
