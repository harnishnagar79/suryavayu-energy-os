// ============================================
// SUPPORT TICKET ROUTES — routes/support.js
// Handles: Customer Support Tickets, Inquiry Submission, Tracking & Resolution
// Base URL: /api/support
// ============================================
const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const db = require('../config/db');
const { requireLogin, requireStaff, requireBoss } = require('../middleware/auth');
const { safeError } = require('../services/logger');

const PHONE_RE = /^[6-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_CATEGORIES = ['booking', 'installation', 'subsidy', 'billing', 'technical', 'general'];
const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const VALID_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

async function getEmployeeRow(userId) {
  const [rows] = await db.query('SELECT * FROM employees WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0] || null;
}

// ── POST /api/support ─────────────────────────
// Public ticket submission (works for both logged in users and guests)
router.post('/', async (req, res) => {
  const { name, phone, email, category, priority, subject, message } = req.body;
  const errors = {};

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    errors.name = 'Please provide your name (at least 2 characters)';
  }

  const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
  if (!cleanPhone || !PHONE_RE.test(cleanPhone)) {
    errors.phone = 'Please provide a valid 10-digit Indian mobile number';
  }

  if (email && !EMAIL_RE.test(String(email).trim())) {
    errors.email = 'Please provide a valid email address';
  }

  const safeCategory = VALID_CATEGORIES.includes(category) ? category : 'general';
  const safePriority = VALID_PRIORITIES.includes(priority) ? priority : 'medium';

  if (!subject || typeof subject !== 'string' || subject.trim().length < 3) {
    errors.subject = 'Subject is required (minimum 3 characters)';
  }

  if (!message || typeof message !== 'string' || message.trim().length < 10) {
    errors.message = 'Please describe your request or issue in detail (at least 10 characters)';
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: 'Please correct the highlighted fields', fields: errors });
  }

  try {
    let effectiveUserId = req.session?.user?.id || null;
    if (!effectiveUserId) {
      // Look up existing user by phone if available
      const [userMatch] = await db.query('SELECT id FROM users WHERE phone = ? LIMIT 1', [cleanPhone]);
      if (userMatch.length > 0) {
        effectiveUserId = userMatch[0].id;
      }
    }

    const tempRef = `TMP-${crypto.randomBytes(6).toString('hex')}`;
    const [result] = await db.query(
      `INSERT INTO support_tickets 
        (ticket_ref, user_id, name, phone, email, category, priority, subject, message, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
      [
        tempRef,
        effectiveUserId,
        name.trim(),
        cleanPhone,
        email ? email.trim() : null,
        safeCategory,
        safePriority,
        subject.trim(),
        message.trim()
      ]
    );

    const ticketId = result.insertId;
    const year = new Date().getFullYear();
    const finalRef = `SV-ST-${year}-${String(ticketId).padStart(5, '0')}`;

    await db.query('UPDATE support_tickets SET ticket_ref = ? WHERE id = ?', [finalRef, ticketId]);

    res.json({
      success: true,
      ticket_id: ticketId,
      ticket_ref: finalRef,
      message: 'Support ticket submitted successfully. Our team will review your request.'
    });
  } catch (err) {
    safeError('support_ticket_create', err);
    res.status(500).json({ error: 'Failed to submit support ticket. Please try again.' });
  }
});

// ── GET /api/support/track/:ref ───────────────
// Public tracking with phone verification
router.get('/track/:ref', async (req, res) => {
  const ref = String(req.params.ref || '').trim();
  const phone = String(req.query.phone || '').replace(/\D/g, '').slice(-10);

  if (!phone || !PHONE_RE.test(phone)) {
    return res.status(400).json({ error: 'Please enter the 10-digit mobile number associated with the ticket' });
  }

  try {
    const [rows] = await db.query(
      `SELECT ticket_ref, name, category, priority, subject, message, status, assigned_name, resolution_notes, created_at, updated_at, phone
       FROM support_tickets WHERE ticket_ref = ? LIMIT 1`,
      [ref]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Support ticket not found' });
    }

    const ticket = rows[0];
    const ticketPhone = String(ticket.phone || '').replace(/\D/g, '').slice(-10);
    if (ticketPhone !== phone) {
      return res.status(404).json({ error: 'Support ticket not found or mobile number does not match' });
    }

    res.json({
      success: true,
      ticket: {
        ticket_ref: ticket.ticket_ref,
        name: ticket.name,
        category: ticket.category,
        priority: ticket.priority,
        subject: ticket.subject,
        message: ticket.message,
        status: ticket.status,
        assigned_name: ticket.assigned_name || 'Support Queue',
        resolution_notes: ticket.resolution_notes || null,
        created_at: ticket.created_at,
        updated_at: ticket.updated_at
      }
    });
  } catch (err) {
    safeError('support_track', err);
    res.status(500).json({ error: 'Failed to track support ticket' });
  }
});

// ── GET /api/support ──────────────────────────
// Staff & Authenticated list
router.get('/', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    let rows;

    if (user.role === 'boss') {
      const { status, category } = req.query;
      let query = 'SELECT * FROM support_tickets';
      const params = [];
      const conds = [];
      if (status && VALID_STATUSES.includes(status)) {
        conds.push('status = ?');
        params.push(status);
      }
      if (category && VALID_CATEGORIES.includes(category)) {
        conds.push('category = ?');
        params.push(category);
      }
      if (conds.length) {
        query += ' WHERE ' + conds.join(' AND ');
      }
      query += ' ORDER BY created_at DESC';
      [rows] = await db.query(query, params);
    } else if (user.role === 'employee') {
      const emp = await getEmployeeRow(user.id);
      if (!emp) return res.json({ success: true, tickets: [] });
      [rows] = await db.query(
        'SELECT * FROM support_tickets WHERE assigned_to = ? OR status = "open" ORDER BY created_at DESC',
        [emp.id]
      );
    } else {
      [rows] = await db.query(
        'SELECT * FROM support_tickets WHERE user_id = ? OR phone = ? ORDER BY created_at DESC',
        [user.id, user.phone]
      );
    }

    res.json({ success: true, tickets: rows });
  } catch (err) {
    safeError('support_list', err);
    res.status(500).json({ error: 'Failed to load support tickets' });
  }
});

// ── PUT /api/support/:id/status ───────────────
// Update ticket status & resolution notes (Staff only)
router.put('/:id/status', requireStaff, async (req, res) => {
  const { status, resolution_notes } = req.body;
  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  try {
    const ticketId = parseInt(req.params.id, 10);
    const [existing] = await db.query('SELECT * FROM support_tickets WHERE id = ? LIMIT 1', [ticketId]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    await db.query(
      `UPDATE support_tickets 
       SET status = ?, resolution_notes = COALESCE(?, resolution_notes)
       WHERE id = ?`,
      [status, resolution_notes || null, ticketId]
    );

    res.json({ success: true, message: `Ticket status updated to ${status}` });
  } catch (err) {
    safeError('support_update_status', err);
    res.status(500).json({ error: 'Failed to update ticket status' });
  }
});

// ── PUT /api/support/:id/assign ───────────────
// Assign ticket to employee (Boss only)
router.put('/:id/assign', requireBoss, async (req, res) => {
  const { emp_id, emp_name } = req.body;
  if (!emp_id || !emp_name) {
    return res.status(400).json({ error: 'Employee ID and name are required' });
  }

  try {
    const ticketId = parseInt(req.params.id, 10);
    const [existing] = await db.query('SELECT * FROM support_tickets WHERE id = ? LIMIT 1', [ticketId]);
    if (!existing.length) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    await db.query(
      `UPDATE support_tickets 
       SET assigned_to = ?, assigned_name = ?, status = CASE WHEN status = 'open' THEN 'in_progress' ELSE status END
       WHERE id = ?`,
      [emp_id, emp_name, ticketId]
    );

    res.json({ success: true, message: `Ticket assigned to ${emp_name}` });
  } catch (err) {
    safeError('support_assign', err);
    res.status(500).json({ error: 'Failed to assign ticket' });
  }
});

module.exports = router;
