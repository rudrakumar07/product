import dotenv from 'dotenv';
import { db } from '../src/sqlite.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

console.log('Running migrations...');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('patient','doctor','officer')),
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS organs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  implanted_at TEXT,
  efficiency REAL DEFAULT 0.85,
  compatibility REAL DEFAULT 0.9,
  health_score REAL DEFAULT 0.88,
  infection_risk REAL DEFAULT 0.05,
  FOREIGN KEY(patient_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organ_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  doctor_id INTEGER,
  organ_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  ordered_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY(patient_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(doctor_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  doctor_id INTEGER,
  datetime TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY(patient_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(doctor_id) REFERENCES users(id) ON DELETE SET NULL
);
`);

// Add columns to organs if they don't exist
try {
  const cols = db.prepare("PRAGMA table_info('organs')").all();
  const names = new Set(cols.map(c => c.name));
  if (!names.has('image')) {
    db.exec("ALTER TABLE organs ADD COLUMN image TEXT");
  }
  if (!names.has('details')) {
    db.exec("ALTER TABLE organs ADD COLUMN details TEXT");
  }
} catch (e) {
  console.warn('Organs column migration warning:', e.message);
}

// Add assigned_doctor_id to users if it doesn't exist
try {
  const ucols = db.prepare("PRAGMA table_info('users')").all();
  const unames = new Set(ucols.map(c => c.name));
  if (!unames.has('assigned_doctor_id')) {
    db.exec("ALTER TABLE users ADD COLUMN assigned_doctor_id INTEGER");
  }
} catch (e) {
  console.warn('Users column migration warning:', e.message);
}

console.log('Migrations complete.');
