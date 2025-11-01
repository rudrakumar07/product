import dotenv from 'dotenv';
import bcrypt from 'bcrypt';
import { db } from '../src/sqlite.js';

dotenv.config();

console.log('Seeding sample users...');

function upsertUser(name, email, role, password) {
  const hash = bcrypt.hashSync(password, 12);
  const row = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (row) {
    db.prepare('UPDATE users SET name=?, role=?, password_hash=? WHERE id=?').run(name, role, hash, row.id);
    console.log(`Updated ${email}`);
  } else {
    db.prepare('INSERT INTO users (name, email, role, password_hash) VALUES (?,?,?,?)').run(name, email, role, hash);
    console.log(`Inserted ${email}`);
  }
}

upsertUser('Peter Patient', 'patient@ex.com', 'patient', 'patientpass');
upsertUser('Dora Doctor', 'doctor@ex.com', 'doctor', 'doctorpass');
upsertUser('Olivia Officer', 'officer@ex.com', 'officer', 'officerpass');

// Sample data: give Peter a heart implant and an order + appointment
const patient = db.prepare('SELECT id FROM users WHERE email = ?').get('patient@ex.com');
const doctor = db.prepare('SELECT id FROM users WHERE email = ?').get('doctor@ex.com');
if (patient) {
  if (doctor) {
    db.prepare('UPDATE users SET assigned_doctor_id = ? WHERE id = ?').run(doctor.id, patient.id);
  }
  const existingOrgan = db.prepare('SELECT id FROM organs WHERE patient_id = ?').get(patient.id);
  if (!existingOrgan) {
      db.prepare('INSERT INTO organs (patient_id, type, implanted_at, efficiency, compatibility, health_score, infection_risk, image, details) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(patient.id, 'Heart', new Date().toISOString(), 0.86, 0.91, 0.89, 0.07, '/public/organs/heart.svg', 'Bio-compatible synthetic cardiac assist unit.');
    console.log('Inserted sample organ for patient');
  }
  const existingOrder = db.prepare('SELECT id FROM organ_orders WHERE patient_id = ?').get(patient.id);
  if (!existingOrder) {
    db.prepare('INSERT INTO organ_orders (patient_id, doctor_id, organ_type, status) VALUES (?,?,?,?)')
      .run(patient.id, doctor ? doctor.id : null, 'Kidney', 'pending');
    console.log('Inserted sample organ order for patient');
  }
  const existingAppt = db.prepare('SELECT id FROM appointments WHERE patient_id = ?').get(patient.id);
  if (!existingAppt) {
    const dt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO appointments (patient_id, doctor_id, datetime, status, notes) VALUES (?,?,?,?,?)')
      .run(patient.id, doctor ? doctor.id : null, dt, 'scheduled', 'Routine post-implant checkup');
    console.log('Inserted sample appointment for patient');
  }
}

console.log('Seeding complete.');
