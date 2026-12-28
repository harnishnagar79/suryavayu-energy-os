// ============================================
// NOTIFICATION ROUTES — routes/notifications.js
// Base URL: /api/notifications
// ============================================
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireLogin } = require('../middleware/auth');

// ── GET /api/notifications ────────────────────
router.get('/', requireLogin, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30',
      [req.session.user.id]
    );
    res.json({ success: true, notifications: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load notifications' });
  }
});

// ── GET /api/notifications/unread-count ───────
router.get('/unread-count', requireLogin, async (req, res) => {
  try {
    const [[{ count }]] = await db.query(
      'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL',
      [req.session.user.id]
    );
    res.json({ success: true, count });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load unread count' });
  }
});

// ── PUT /api/notifications/:id/read ───────────
router.put('/:id/read', requireLogin, async (req, res) => {
  try {
    await db.query(
      'UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ?',
      [req.params.id, req.session.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

module.exports = router;
