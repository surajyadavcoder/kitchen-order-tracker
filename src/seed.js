// Demo data: one account per role and a small menu. Safe to run once on an empty database.
const bcrypt = require('bcryptjs');
const { createDb } = require('./db');

const db = createDb();
if (db.prepare('SELECT COUNT(*) AS c FROM users').get().c > 0) {
  console.log('Database already has users; nothing to seed.');
  process.exit(0);
}

const hash = bcrypt.hashSync('password123', 10);
const addUser = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
addUser.run('Asha', 'admin@demo.dev', hash, 'admin');
addUser.run('Ravi', 'waiter@demo.dev', hash, 'waiter');
addUser.run('Meera', 'chef@demo.dev', hash, 'chef');

const addDish = db.prepare('INSERT INTO menu_items (name, category, price) VALUES (?, ?, ?)');
[
  ['Paneer Tikka', 'Starters', 240], ['Veg Spring Rolls', 'Starters', 180], ['Chicken 65', 'Starters', 280],
  ['Butter Chicken', 'Mains', 360], ['Dal Makhani', 'Mains', 260], ['Veg Biryani', 'Mains', 290], ['Garlic Naan', 'Breads', 60],
  ['Gulab Jamun', 'Desserts', 120], ['Masala Chai', 'Drinks', 50], ['Fresh Lime Soda', 'Drinks', 90],
].forEach((d) => addDish.run(...d));

console.log('Seeded. Log in with admin@demo.dev, waiter@demo.dev or chef@demo.dev (password: password123).');
