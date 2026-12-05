const jwt = require('jsonwebtoken');
const { AppError } = require('../utils');

const secret = () => process.env.JWT_SECRET || 'dev-only-secret-change-me';

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, secret(), { expiresIn: '8h' });
}

function authenticate(db) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return next(new AppError(401, 'Missing bearer token'));
    try {
      const payload = jwt.verify(token, secret());
      const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(payload.sub);
      if (!user) return next(new AppError(401, 'User no longer exists'));
      req.user = user;
      next();
    } catch {
      next(new AppError(401, 'Invalid or expired token'));
    }
  };
}

// Roles: admin, waiter, chef. Each route lists the roles allowed to use it.
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : next(new AppError(403, `Requires role: ${roles.join(' or ')}`));

module.exports = { signToken, authenticate, requireRole };
