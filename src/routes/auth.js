import express from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { db } from '../sqlite.js';

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

const SignupSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128),
  assignedDoctorId: z.string().optional()
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword']
});

const signupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.enum(['patient', 'doctor', 'officer'])
});

router.post('/login', loginLimiter, (req, res) => {
  const parsed = LoginSchema.safeParse({
    email: req.body.email,
    password: req.body.password,
    role: req.body.role
  });
  if (!parsed.success) {
    return res.status(400).render('login', { error: 'Invalid input' });
  }
  const { email, password, role } = parsed.data;
  const row = db.prepare('SELECT id, email, password_hash, role, name FROM users WHERE email = ? AND role = ?').get(email, role);
  if (!row) {
    return res.status(401).render('login', { error: 'Invalid credentials' });
  }
  const ok = bcrypt.compareSync(password, row.password_hash);
  if (!ok) {
    return res.status(401).render('login', { error: 'Invalid credentials' });
  }
  // Regenerate session to prevent fixation
  req.session.regenerate((err) => {
    if (err) {
      return res.status(500).render('error', { message: 'Login failed. Please try again.' });
    }
    req.session.user = { id: row.id, email: row.email, role: row.role, name: row.name };
    const redirectTo = '/' + row.role;
    return res.redirect(redirectTo);
  });
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.redirect('/');
  });
});

router.get('/signup', (req, res) => {
  if (req.session.user) {
    return res.redirect('/' + req.session.user.role);
  }
  const doctors = db.prepare("SELECT id, name FROM users WHERE role='doctor'").all();
  res.render('signup', { values: {}, doctors });
});

router.post('/signup', signupLimiter, (req, res) => {
  const parsed = SignupSchema.safeParse({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password,
    confirmPassword: req.body.confirmPassword,
    assignedDoctorId: req.body.assignedDoctorId
  });
  if (!parsed.success) {
    return res.status(400).render('signup', {
      error: 'Please fix the errors and try again.',
      values: { name: req.body.name || '', email: req.body.email || '' }
    });
  }
  const { name, email, password } = parsed.data;

  // Ensure email is not already registered
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).render('signup', {
      error: 'Email is already registered. Please log in.',
      values: { name, email }
    });
  }

  // Create patient account
  const hash = bcrypt.hashSync(password, 12);
  // Try to assign a doctor: use selected one if valid, else default to first available
  let assignedDoctorId = null;
  const doctors = db.prepare("SELECT id FROM users WHERE role='doctor'").all();
  const selected = Number(req.body.assignedDoctorId || 0);
  if (doctors.some(d => d.id === selected)) assignedDoctorId = selected;
  else if (doctors.length > 0) assignedDoctorId = doctors[0].id;

  const info = db.prepare('INSERT INTO users (name, email, role, password_hash, assigned_doctor_id) VALUES (?,?,?,?,?)')
    .run(name, email, 'patient', hash, assignedDoctorId);

  // Auto-login after signup
  req.session.regenerate((err) => {
    if (err) return res.status(500).render('error', { message: 'Signup failed. Please try again.' });
    req.session.user = { id: info.lastInsertRowid, email, role: 'patient', name };
    return res.redirect('/patient');
  });
});

export default router;
