const express = require('express');
const bcrypt = require('bcryptjs');
const Joi = require('joi');
const { AppError, wrap } = require('../utils');
const { validate } = require('../middleware/validate');
const { authenticate, requireRole, signToken } = require('../middleware/auth');

const email = Joi.string().email({ tlds: { allow: false } }).lowercase();
const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(80).required(),
  email: email.required(),
  password: Joi.string().min(8).max(72).required(),
});
const userSchema = registerSchema.keys({ role: Joi.string().valid('admin', 'waiter', 'chef').required() });
const loginSchema = Joi.object({ email: email.required(), password: Joi.string().required() });

module.exports = (db) => {
  const router = express.Router();
  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

  // The first account becomes the admin; after that the admin creates staff accounts.
  router.post('/auth/register', validate(registerSchema), wrap((req, res) => {
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM users').get();
    if (count > 0) throw new AppError(403, 'Registration is closed. Ask an admin to create your account.');
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(req.body.name, req.body.email, bcrypt.hashSync(req.body.password, 10), 'admin');
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ user: publicUser(user), token: signToken(user) });
  }));

  router.post('/auth/login', validate(loginSchema), wrap((req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(req.body.email);
    if (!user || !bcrypt.compareSync(req.body.password, user.password_hash)) {
      throw new AppError(401, 'Invalid email or password');
    }
    res.json({ user: publicUser(user), token: signToken(user) });
  }));

  router.get('/auth/me', authenticate(db), (req, res) => res.json({ user: req.user }));

  router.post('/users', authenticate(db), requireRole('admin'), validate(userSchema), wrap((req, res) => {
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(req.body.name, req.body.email, bcrypt.hashSync(req.body.password, 10), req.body.role);
    res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid)) });
  }));

  return router;
};
