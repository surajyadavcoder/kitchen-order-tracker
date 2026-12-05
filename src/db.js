const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function createDb(file = process.env.DB_PATH || path.join(__dirname, '..', 'data.db')) {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  return db;
}

module.exports = { createDb };
