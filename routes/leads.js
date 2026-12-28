const sqlDialect=require('../config/sql-dialect');
// ============================================
// LEADS ROUTES — routes/leads.js
// Handles: "Get Free Audit" form submissions
// Base URL: /api/leads
// ============================================
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireBoss, requireStaff } = require('../middleware/auth');
const { createInAppNotification } = require('../services/notifications');
const { safeError } = require('../services/logger');

const PHONE_RE = /^\d{10}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Notify the boss and active Sales/Admin staff about a new free audit request.
async function notifyNewLead(name, phone) {
  try {
    const [recipients] = await db.query(
      `SELECT DISTINCT u.id FROM users u
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE u.role = 'boss'
          OR (u.role = 'employee' AND e.active = 1 AND (
            LOWER(COALESCE(e.designation, '')) LIKE '%sales%' OR
            LOWER(COALESCE(e.department, '')) LIKE '%sales%' OR
            LOWER(COALESCE(e.designation, '')) LIKE '%admin%' OR
            LOWER(COALESCE(e.department, '')) LIKE '%admin%'
          ))`
    );
    const title = 'New free audit request';
    const message = `New free audit request: ${name}, ${phone}`;
    await Promise.all((recipients || []).map(row => createInAppNotification(row.id, 'lead', title, message)));
  } catch (err) {
    safeError('lead_notification_failed', err);
  }
}

// ── POST /api/leads ───────────────────────────
// Public — submit a "Get Free Audit" request
// Body: { name, phone, email, state }
router.post('/', async (req, res) => {
  const { name, phone, email, state } = req.body;

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const rawPhone = typeof phone === 'string' ? phone : '';
  const cleanEmail = typeof email === 'string' ? email.trim() : '';
  const digits = rawPhone.replace(/\D/g, '');
  const errors = {};
  if (!cleanName) errors.name = 'Name is required';
  else if (cleanName.length > 60) errors.name = 'Name must be 60 characters or less';
  if (!PHONE_RE.test(digits.slice(-10)) || digits.length < 10 || digits.length > 12) errors.phone = 'Enter a valid 10-digit mobile number';
  if (cleanEmail && cleanEmail.length > 150) errors.email = 'Email must be 150 characters or less';
  else if (cleanEmail && !EMAIL_RE.test(cleanEmail)) errors.email = 'Enter a valid email address';
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });

  const cleanPhone = digits.slice(-10);
  const cleanState = typeof state === 'string' && state.trim() ? state.trim() : 'Gujarat';

  try {
    // Duplicate-submission prevention — same phone number in the last 10 minutes
    const [[recent]] = await db.query(
      sqlDialect(`SELECT id FROM leads WHERE phone = ? AND created_at > (NOW() - INTERVAL 10 MINUTE) LIMIT 1`,`SELECT id FROM leads WHERE phone = ? AND created_at > (NOW() - INTERVAL '10 minutes') LIMIT 1`),
      [cleanPhone]
    );
    if (recent) {
      return res.status(409).json({ error: 'We already received your request — our team will call you shortly!' });
    }

    await db.query(
      `INSERT INTO leads (name, phone, email, state, status) VALUES (?,?,?,?,'new')`,
      [cleanName, cleanPhone, cleanEmail || null, cleanState]
    );
    await notifyNewLead(cleanName, cleanPhone);
    res.json({ success: true, message: 'Thanks! Our team will call you within 24 hours for your free solar audit.' });
  } catch (err) {
    safeError('operation_failed', err);
    res.status(500).json({ error: 'Something went wrong. Please try again in a moment.' });
  }
});

// ── GET /api/leads ────────────────────────────
// Staff & Boss — view all audit requests
router.get('/', requireStaff, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM leads ORDER BY created_at DESC');
    res.json({ success: true, leads: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load leads' });
  }
});

// ── PUT /api/leads/:id/status ─────────────────
// Staff & Boss — update a lead's status
// Body: { status }
router.put('/:id/status', requireStaff, async (req, res) => {
  const { status } = req.body;
  const valid = ['new','contacted','scheduled','completed','rejected','qualified','survey_scheduled','closed_won','closed_lost'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  try {
    await db.query('UPDATE leads SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true, message: 'Lead status updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update lead' });
  }
});

// Alias for general PUT
router.put('/:id', requireStaff, async (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: 'status is required' });
  const valid = ['new','contacted','scheduled','completed','rejected','qualified','survey_scheduled','closed_won','closed_lost'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  try {
    await db.query('UPDATE leads SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true, message: 'Lead updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update lead' });
  }
});

module.exports = router;
