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

const PHONE_RE = /^\d{10}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── POST /api/leads ───────────────────────────
// Public — submit a "Get Free Audit" request
// Body: { name, phone, email, state }
router.post('/', async (req, res) => {
  const { name, phone, email, state } = req.body;

  const errors = {};
  if (!name || !name.trim()) errors.name = 'Name is required';
  const digits = (phone || '').replace(/\D/g, '');
  if (!PHONE_RE.test(digits.slice(-10)) || digits.length < 10) errors.phone = 'Enter a valid 10-digit mobile number';
  if (email && !EMAIL_RE.test(email)) errors.email = 'Enter a valid email address';
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });

  const cleanPhone = digits.slice(-10);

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
      [name.trim(), cleanPhone, email || null, state || 'Gujarat']
    );
    res.json({ success: true, message: 'Thanks! Our team will call you within 24 hours for your free solar audit.' });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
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
