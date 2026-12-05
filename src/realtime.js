const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

// Rooms: "kitchen" (chefs and admins see every order) and "waiter:<id>" (a waiter
// only hears about their own orders). The REST layer emits on a plain
// EventEmitter bus, so it never needs to know about sockets.
function attachRealtime(httpServer, db, bus) {
  const io = new Server(httpServer, { cors: { origin: process.env.CORS_ORIGIN || false } });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev-only-secret-change-me');
      const user = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(payload.sub);
      if (!user) return next(new Error('Unknown user'));
      socket.user = user;
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const { id, role } = socket.user;
    if (role === 'chef' || role === 'admin') socket.join('kitchen');
    if (role === 'waiter' || role === 'admin') socket.join(`waiter:${id}`);
  });

  bus.on('order:new', (order) => {
    io.to('kitchen').to(`waiter:${order.waiter_id}`).emit('order:new', order);
  });
  bus.on('order:updated', (order) => {
    io.to('kitchen').to(`waiter:${order.waiter_id}`).emit('order:updated', order);
  });

  return io;
}

module.exports = { attachRealtime };
