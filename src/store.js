const fs = require('node:fs');
const path = require('node:path');

// DATA_DIR is read on each call so that tests can use a temporary folder.
function dbFile() {
  const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  return path.join(dir, 'db.json');
}

function readDb() {
  if (!fs.existsSync(dbFile())) return { learners: [], progress: [] };
  return JSON.parse(fs.readFileSync(dbFile(), 'utf8'));
}

function writeDb(db) {
  fs.mkdirSync(path.dirname(dbFile()), { recursive: true });
  fs.writeFileSync(dbFile(), JSON.stringify(db, null, 2));
}

module.exports = { readDb, writeDb };
