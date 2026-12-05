const express = require('express');
const Joi = require('joi');
const { AppError, wrap } = require('../utils');
const { validate } = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');

const createSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  category: Joi.string().trim().max(50).required(),
  price: Joi.number().min(0).required(),
  available: Joi.boolean().default(true),
});
const updateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100),
  category: Joi.string().trim().max(50),
  price: Joi.number().min(0),
  available: Joi.boolean(),
}).min(1);

module.exports = (db) => {
  const router = express.Router();
  router.use('/menu', authenticate(db));

  router.get('/menu', (req, res) => {
    const where = req.query.category ? 'WHERE category = ?' : '';
    const params = req.query.category ? [req.query.category] : [];
    res.json({ items: db.prepare(`SELECT * FROM menu_items ${where} ORDER BY category, name`).all(...params) });
  });

  router.post('/menu', requireRole('admin'), validate(createSchema), wrap((req, res) => {
    const info = db
      .prepare('INSERT INTO menu_items (name, category, price, available) VALUES (?, ?, ?, ?)')
      .run(req.body.name, req.body.category, req.body.price, req.body.available ? 1 : 0);
    res.status(201).json({ item: db.prepare('SELECT * FROM menu_items WHERE id = ?').get(info.lastInsertRowid) });
  }));

  // The chef can mark a dish unavailable when the kitchen runs out of something.
  router.patch('/menu/:id', requireRole('admin', 'chef'), validate(updateSchema), wrap((req, res) => {
    const existing = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(req.params.id);
    if (!existing) throw new AppError(404, 'Menu item not found');
    const changingMoreThanAvailability = Object.keys(req.body).some((k) => k !== 'available');
    if (req.user.role === 'chef' && changingMoreThanAvailability) {
      throw new AppError(403, 'Chefs can only change availability');
    }
    const merged = { ...existing, ...req.body };
    db.prepare('UPDATE menu_items SET name=?, category=?, price=?, available=? WHERE id=?').run(
      merged.name, merged.category, merged.price, merged.available ? 1 : 0, existing.id
    );
    res.json({ item: db.prepare('SELECT * FROM menu_items WHERE id = ?').get(existing.id) });
  }));

  return router;
};
