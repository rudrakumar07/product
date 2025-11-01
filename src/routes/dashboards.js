import express from 'express';
import { db } from '../sqlite.js';
import { z } from 'zod';

const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.session.user) return res.redirect('/');
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.user || req.session.user.role !== role) {
      return res.status(403).render('error', { message: 'Forbidden' });
    }
    next();
  };
}

router.get('/patient', requireAuth, requireRole('patient'), (req, res) => {
  const uid = req.session.user.id;
  const organs = db.prepare('SELECT * FROM organs WHERE patient_id = ?').all(uid);
  const orders = db.prepare('SELECT * FROM organ_orders WHERE patient_id = ? ORDER BY ordered_at DESC').all(uid);
  const appts = db.prepare('SELECT a.*, u.name as doctor_name FROM appointments a LEFT JOIN users u ON a.doctor_id = u.id WHERE a.patient_id = ? ORDER BY datetime DESC').all(uid);
  const assigned = db.prepare('SELECT u2.id, u2.name FROM users u1 LEFT JOIN users u2 ON u1.assigned_doctor_id = u2.id WHERE u1.id = ?').get(uid);
  res.render('dashboard_patient', { user: req.session.user, organs, orders, appts, assignedDoctor: assigned?.name || null, assignedDoctorId: assigned?.id || null });
});

const AppointmentSchema = z.object({
  datetime: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid datetime'),
  doctorName: z.string().trim().max(100).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

router.post('/patient/appointments', requireAuth, requireRole('patient'), (req, res) => {
  const parsed = AppointmentSchema.safeParse({ datetime: req.body.datetime, doctorName: req.body.doctorName, notes: req.body.notes });
  if (!parsed.success) {
    return res.status(400).render('error', { message: 'Invalid appointment datetime' });
  }
  const when = new Date(parsed.data.datetime);
  if (when.getTime() < Date.now() - 60 * 1000) {
    return res.status(400).render('error', { message: 'Appointment must be in the future' });
  }
  // Use assigned doctor if available
  const assn = db.prepare('SELECT assigned_doctor_id FROM users WHERE id = ?').get(req.session.user.id);
  const docId = assn?.assigned_doctor_id || null;
  db.prepare('INSERT INTO appointments (patient_id, doctor_id, datetime, status, notes) VALUES (?,?,?,?,?)')
    .run(req.session.user.id, docId, when.toISOString(), 'scheduled', parsed.data.notes || null);
  res.redirect('/patient');
});

router.post('/patient/appointments/:id/cancel', requireAuth, requireRole('patient'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT id FROM appointments WHERE id = ? AND patient_id = ?').get(id, req.session.user.id);
  if (!row) return res.status(404).render('error', { message: 'Appointment not found' });
  db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run('cancelled', id);
  res.redirect('/patient');
});

router.post('/patient/appointments/:id/delay', requireAuth, requireRole('patient'), (req, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({ datetime: z.string() }).safeParse({ datetime: req.body.datetime });
  if (!parsed.success || Number.isNaN(Date.parse(parsed.data.datetime))) {
    return res.status(400).render('error', { message: 'Invalid date for delay' });
  }
  const row = db.prepare('SELECT id FROM appointments WHERE id = ? AND patient_id = ?').get(id, req.session.user.id);
  if (!row) return res.status(404).render('error', { message: 'Appointment not found' });
  const when = new Date(parsed.data.datetime).toISOString();
  db.prepare('UPDATE appointments SET datetime = ? WHERE id = ?').run(when, id);
  res.redirect('/patient');
});
router.get('/doctor', requireAuth, requireRole('doctor'), (req, res) => {
  const patients = db.prepare("SELECT id, name, email FROM users WHERE role='patient' AND assigned_doctor_id = ? ORDER BY name ASC").all(req.session.user.id);
  res.render('dashboard_doctor', { user: req.session.user, patients });
});

// Doctor views a specific patient under their care
router.get('/doctor/patients/:id', requireAuth, requireRole('doctor'), (req, res) => {
  const pid = Number(req.params.id);
  if (!Number.isFinite(pid)) return res.status(400).render('error', { message: 'Invalid patient id' });
  const pat = db.prepare("SELECT id, name, email FROM users WHERE id = ? AND role='patient' AND assigned_doctor_id = ?").get(pid, req.session.user.id);
  if (!pat) return res.status(403).render('error', { message: 'Patient not under your care' });
  const organs = db.prepare('SELECT * FROM organs WHERE patient_id = ?').all(pid);
  const orders = db.prepare('SELECT * FROM organ_orders WHERE patient_id = ? ORDER BY ordered_at DESC').all(pid);
  const appts = db.prepare('SELECT a.*, u.name as doctor_name FROM appointments a LEFT JOIN users u ON a.doctor_id = u.id WHERE a.patient_id = ? ORDER BY datetime DESC').all(pid);
  res.render('doctor_patient', { user: req.session.user, patient: pat, organs, orders, appts });
});

// Doctor requests an organ for a patient under their care
router.post('/doctor/patients/:id/orders', requireAuth, requireRole('doctor'), (req, res) => {
  const pid = Number(req.params.id);
  if (!Number.isFinite(pid)) return res.status(400).render('error', { message: 'Invalid patient id' });
  const pat = db.prepare("SELECT id FROM users WHERE id = ? AND role='patient' AND assigned_doctor_id = ?").get(pid, req.session.user.id);
  if (!pat) return res.status(403).render('error', { message: 'Patient not under your care' });
  const organType = String((req.body.organ_type || '')).trim();
  if (!organType) return res.status(400).render('error', { message: 'Organ type is required' });
  db.prepare('INSERT INTO organ_orders (patient_id, doctor_id, organ_type, status) VALUES (?,?,?,?)')
    .run(pid, req.session.user.id, organType, 'pending');
  res.redirect(`/doctor/patients/${pid}`);
});
router.get('/officer', requireAuth, requireRole('officer'), (req, res) => {
  const orders = db.prepare(`
    SELECT o.id, o.organ_type, o.status, o.ordered_at,
           p.id as patient_id, p.name as patient_name, p.email as patient_email,
           d.id as doctor_id, d.name as doctor_name, d.email as doctor_email
    FROM organ_orders o
    LEFT JOIN users p ON p.id = o.patient_id
    LEFT JOIN users d ON d.id = o.doctor_id
    ORDER BY o.ordered_at DESC
  `).all();
  res.render('dashboard_officer', { user: req.session.user, orders });
});

// Officer actions: accept/reject order
router.post('/officer/orders/:id/accept', requireAuth, requireRole('officer'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT id FROM organ_orders WHERE id = ?').get(id);
  if (!row) return res.status(404).render('error', { message: 'Order not found' });
  db.prepare("UPDATE organ_orders SET status='accepted' WHERE id = ?").run(id);
  res.redirect('/officer');
});
router.post('/officer/orders/:id/reject', requireAuth, requireRole('officer'), (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT id FROM organ_orders WHERE id = ?').get(id);
  if (!row) return res.status(404).render('error', { message: 'Order not found' });
  db.prepare("UPDATE organ_orders SET status='rejected' WHERE id = ?").run(id);
  res.redirect('/officer');
});

export default router;
