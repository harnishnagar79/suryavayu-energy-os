const sqlDialect=require('../config/sql-dialect');
// ============================================
// SOLAR PERFORMANCE ROUTES — routes/solar.js
// Handles: solar systems, readings, performance
// alerts, threshold settings, engineer assignment
// Base URL: /api/solar
// ============================================
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireLogin, requireBoss, requireStaff, requireCustomer } = require('../middleware/auth');

// ── HELPERS ───────────────────────────────────

// Map a logged-in employee's user_id -> their employees.id row
async function getEmployeeRow(userId) {
  const [rows] = await db.query('SELECT * FROM employees WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0] || null;
}

// Check whether an employee (employees.id) is authorized to view a customer (users.id)
async function isAssigned(employeeId, customerId) {
  const [rows] = await db.query(
    "SELECT id FROM customer_engineer_assignments WHERE employee_id = ? AND customer_id = ? AND status='active' LIMIT 1",
    [employeeId, customerId]
  );
  return rows.length > 0;
}

async function getSettings(connection=db) {
  const [rows] = await connection.query('SELECT setting_key, setting_value FROM settings');
  const map = {};
  rows.forEach(r => { map[r.setting_key] = r.setting_value; });
  return {
    thresholdPct: parseFloat(map.performance_alert_threshold_pct || '80'),
    windowDays:   parseInt(map.performance_alert_window_days || '5', 10)
  };
}

// Compare recent average production to expected baseline. If it falls below
// the configured threshold and there isn't already an open issue for this
// system, log an alert, auto-create a linked service request, and notify
// the customer. Never claims the system is "faulty" — just recommends a check.
async function checkAndCreateAlert(solarSystemId, existingConnection=null) {
  const { thresholdPct, windowDays } = await getSettings(existingConnection||db);
  const work=async connection=>{

  const [[system]] = await connection.query('SELECT * FROM solar_systems WHERE id = ? FOR UPDATE', [solarSystemId]);
  if (!system || !system.expected_daily_kwh) return null;

  const [readings] = await connection.query(
    `SELECT production_kwh FROM solar_readings
     WHERE solar_system_id = ? ORDER BY reading_date DESC LIMIT ?`,
    [solarSystemId, windowDays]
  );
  if (readings.length < Math.min(3, windowDays)) return null; // not enough data yet

  const avgProduction = readings.reduce((s, r) => s + parseFloat(r.production_kwh), 0) / readings.length;
  const performancePct = (avgProduction / parseFloat(system.expected_daily_kwh)) * 100;

  // If performance has recovered, auto-resolve any lingering open alert
  const [[openAlert]] = await connection.query(
    `SELECT * FROM performance_alerts WHERE solar_system_id = ? AND status IN ('open','notified','service_booked')
     ORDER BY created_at DESC LIMIT 1`,
    [solarSystemId]
  );

  if (performancePct >= thresholdPct) {
    if (openAlert) {
      await connection.query(`UPDATE performance_alerts SET status='resolved', resolved_at=NOW() WHERE id=?`, [openAlert.id]);
    }
    return null;
  }

  // Below threshold — but don't spam: skip if an alert for this issue is already active
  if (openAlert) return null;

  const message = 'Solar performance appears lower than expected. We recommend scheduling a service inspection.';

  const [alertResult] = await connection.query(
    `INSERT INTO performance_alerts (solar_system_id, performance_pct, threshold_pct, window_days, message, status)
     VALUES (?,?,?,?,?,'open')`,
    [solarSystemId, performancePct.toFixed(2), thresholdPct, windowDays, message]
  );
  const alertId = alertResult.insertId;

  // Auto-create a linked service request so it shows up in Service & Maintenance / Book Service
  const [[customer]] = await connection.query('SELECT id, name FROM users WHERE id = ?', [system.customer_id]);
  const [srResult] = await connection.query(
    `INSERT INTO service_requests (user_id, user_name, type, description, status, source)
     VALUES (?, ?, 'Solar Performance Inspection', ?, 'pending', 'performance_alert')`,
    [customer.id, customer.name, message]
  );
  await connection.query(
    `UPDATE performance_alerts SET status='notified', service_request_id=? WHERE id=?`,
    [srResult.insertId, alertId]
  );

  // Notify the customer (once per issue — we already guarded against duplicates above)
  await connection.query(
    `INSERT INTO notifications (user_id, type, title, message, related_alert_id, service_request_id)
     VALUES (?, 'performance_alert', 'Solar Performance Alert',
     'Your solar system''s recent performance appears lower than expected. We recommend scheduling a service inspection to help maintain optimal performance and energy savings.', ?, ?)`,
    [customer.id, alertId, srResult.insertId]
  );

  return alertId;
  };
  return existingConnection ? work(existingConnection) : db.transaction(work);
}

// Build a monthly summary from daily readings
function summarize(readings) {
  const today = require('../middleware/validation').businessToday();
  const thisMonth = today.slice(0, 7);
  let dailyProd = null, dailyCons = null, monthlyProd = null, monthlyCons = null;
  const todayRow = readings.find(r => r.reading_date.toISOString?.().slice(0,10) === today || String(r.reading_date).slice(0,10) === today);
  if (todayRow) { dailyProd = parseFloat(todayRow.production_kwh); dailyCons = parseFloat(todayRow.consumption_kwh); }
  readings.forEach(r => {
    const d = (r.reading_date.toISOString ? r.reading_date.toISOString() : String(r.reading_date)).slice(0,7);
    if (d === thisMonth) { monthlyProd = (monthlyProd??0)+parseFloat(r.production_kwh); monthlyCons = (monthlyCons??0)+parseFloat(r.consumption_kwh); }
  });
  return { dailyProd, dailyCons, monthlyProd, monthlyCons, data_source:'manual_records', recorded_days:readings.length };
}

// Compare this window's average performance to the previous window's, using only
// the readings we already have (no schema change, no new data source — just derived
// from solar_readings). Also derives a simple system health label from the current
// performance % and whether there's an open alert.
function computeTrendAndHealth(readings, expectedDailyKwh, performancePct, hasOpenAlert) {
  if (!readings.length || !expectedDailyKwh) {
    return { trend: 'unknown', trendDelta: null, health: 'no_data' };
  }

  // readings are ordered oldest→newest by the time this is called (see reverse() below)
  const windowSize = Math.min(7, Math.floor(readings.length / 2) || readings.length);
  const recent = readings.slice(-windowSize);
  const previous = readings.slice(-windowSize * 2, -windowSize);

  let trend = 'stable', trendDelta = null;
  if (previous.length) {
    const avg = arr => arr.reduce((s, r) => s + parseFloat(r.production_kwh), 0) / arr.length;
    const recentAvg = avg(recent);
    const prevAvg = avg(previous);
    const recentPct = (recentAvg / expectedDailyKwh) * 100;
    const prevPct = (prevAvg / expectedDailyKwh) * 100;
    trendDelta = Number((recentPct - prevPct).toFixed(1));
    if (trendDelta > 3) trend = 'improving';
    else if (trendDelta < -3) trend = 'declining';
  }

  let health = 'good';
  if (hasOpenAlert || performancePct === null) health = 'attention';
  else if (performancePct < 70) health = 'attention';
  else if (performancePct < 90) health = 'fair';
  return { trend, trendDelta, health };
}

// ── GET /api/solar/settings ──────────────────
// Boss only — view/configure the performance alert threshold
router.get('/settings', requireBoss, async (req, res) => {
  try {
    const s = await getSettings();
    res.json({ success: true, settings: { thresholdPct: s.thresholdPct, windowDays: s.windowDays } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

router.put('/settings', requireBoss, async (req, res) => {
  const { thresholdPct, windowDays } = req.body;
  try {
    if (thresholdPct !== undefined) {
      await db.query(
        sqlDialect(`INSERT INTO settings (setting_key, setting_value) VALUES ('performance_alert_threshold_pct', ?)
         ON DUPLICATE KEY UPDATE setting_value = ?`,`INSERT INTO settings (setting_key, setting_value) VALUES ('performance_alert_threshold_pct', ?)
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = ?`), [String(thresholdPct), String(thresholdPct)]);
    }
    if (windowDays !== undefined) {
      await db.query(
        sqlDialect(`INSERT INTO settings (setting_key, setting_value) VALUES ('performance_alert_window_days', ?)
         ON DUPLICATE KEY UPDATE setting_value = ?`,`INSERT INTO settings (setting_key, setting_value) VALUES ('performance_alert_window_days', ?)
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = ?`), [String(windowDays), String(windowDays)]);
    }
    res.json({ success: true, message: 'Settings updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// ── GET /api/solar/my-system ─────────────────
// Customer — their own solar system, readings, alerts, maintenance history
router.get('/my-system', requireCustomer, async (req, res) => {
  try {
    const customerId = req.session.user.id;
    const [[system]] = await db.query('SELECT * FROM solar_systems WHERE customer_id = ?', [customerId]);
    if (!system) return res.json({ success: true, system: null });

    const [readings] = await db.query(
      'SELECT * FROM solar_readings WHERE solar_system_id = ? ORDER BY reading_date DESC LIMIT 30',
      [system.id]
    );
    const [alerts] = await db.query(
      'SELECT * FROM performance_alerts WHERE solar_system_id = ? ORDER BY created_at DESC',
      [system.id]
    );
    const [maintenance] = await db.query(
      'SELECT * FROM service_requests WHERE user_id = ? ORDER BY created_at DESC',
      [customerId]
    );

    const summary = summarize(readings);
    const orderedReadings = readings.slice().reverse(); // oldest first, for trend math + charting
    const latestPerf = readings.length
      ? (readings.reduce((s, r) => s + parseFloat(r.production_kwh), 0) / readings.length / parseFloat(system.expected_daily_kwh) * 100)
      : null;
    const performancePct = latestPerf !== null ? Number(latestPerf.toFixed(1)) : null;
    const hasOpenAlert = alerts.some(a => ['open','notified','service_booked'].includes(a.status));
    const { trend, trendDelta, health } = computeTrendAndHealth(orderedReadings, parseFloat(system.expected_daily_kwh), performancePct, hasOpenAlert);

    res.json({
      success: true,
      system,
      readings: orderedReadings,
      summary,
      performancePct,
      trend, trendDelta, health,
      alerts,
      maintenance
    });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to load solar data' });
  }
});

// ── GET /api/solar/customers ─────────────────
// Boss: all customers with a solar system. Employee: only assigned ones.
router.get('/customers', requireStaff, async (req, res) => {
  try {
    const user = req.session.user;
    let rows;
    if (user.role === 'boss') {
      [rows] = await db.query(
        `SELECT ss.*, u.name AS customer_name, u.phone AS customer_phone
         FROM solar_systems ss JOIN users u ON u.id = ss.customer_id
         ORDER BY u.name`
      );
    } else {
      const emp = await getEmployeeRow(user.id);
      if (!emp) return res.json({ success: true, customers: [] });
      [rows] = await db.query(
        `SELECT ss.*, u.name AS customer_name, u.phone AS customer_phone
         FROM solar_systems ss
         JOIN users u ON u.id = ss.customer_id
         JOIN customer_engineer_assignments a ON a.customer_id = ss.customer_id AND a.status='active'
         WHERE a.employee_id = ?
         ORDER BY u.name`,
        [emp.id]
      );
    }
    res.json({ success: true, customers: rows });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to load customers' });
  }
});

// ── GET /api/solar/customers/:customerId ─────
// Boss or authorized Employee — a specific customer's full solar detail
router.get('/customers/:customerId', requireStaff, async (req, res) => {
  try {
    const user = req.session.user;
    const customerId = parseInt(req.params.customerId, 10);

    if (user.role === 'employee') {
      const emp = await getEmployeeRow(user.id);
      if (!emp || !(await isAssigned(emp.id, customerId))) {
        return res.status(403).json({ error: 'You are not authorized to view this customer' });
      }
    }

    const [[system]] = await db.query('SELECT * FROM solar_systems WHERE customer_id = ?', [customerId]);
    if (!system) return res.json({ success: true, system: null });

    const [readings] = await db.query(
      'SELECT * FROM solar_readings WHERE solar_system_id = ? ORDER BY reading_date DESC LIMIT 30',
      [system.id]
    );
    const [alerts] = await db.query(
      'SELECT * FROM performance_alerts WHERE solar_system_id = ? ORDER BY created_at DESC',
      [system.id]
    );
    const [maintenance] = await db.query(
      'SELECT * FROM service_requests WHERE user_id = ? ORDER BY created_at DESC',
      [customerId]
    );

    const summary = summarize(readings);
    const orderedReadings = readings.slice().reverse();
    const latestPerf = readings.length
      ? (readings.reduce((s, r) => s + parseFloat(r.production_kwh), 0) / readings.length / parseFloat(system.expected_daily_kwh) * 100)
      : null;
    const performancePct = latestPerf !== null ? Number(latestPerf.toFixed(1)) : null;
    const hasOpenAlert = alerts.some(a => ['open','notified','service_booked'].includes(a.status));
    const { trend, trendDelta, health } = computeTrendAndHealth(orderedReadings, parseFloat(system.expected_daily_kwh), performancePct, hasOpenAlert);

    res.json({
      success: true,
      system,
      readings: orderedReadings,
      summary,
      performancePct,
      trend, trendDelta, health,
      alerts,
      maintenance
    });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to load customer solar data' });
  }
});

// ── GET /api/solar/alerts ────────────────────
// Boss: all alerts (e.g. "customers whose performance has decreased").
// Employee: alerts for assigned customers only. Customer: their own.
router.get('/alerts', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    let rows;
    if (user.role === 'boss') {
      [rows] = await db.query(
        `SELECT pa.*, u.id AS customer_id, u.name AS customer_name, u.phone AS customer_phone
         FROM performance_alerts pa
         JOIN solar_systems ss ON ss.id = pa.solar_system_id
         JOIN users u ON u.id = ss.customer_id
         ORDER BY pa.created_at DESC`
      );
    } else if (user.role === 'employee') {
      const emp = await getEmployeeRow(user.id);
      if (!emp) return res.json({ success: true, alerts: [] });
      [rows] = await db.query(
        `SELECT pa.*, u.id AS customer_id, u.name AS customer_name, u.phone AS customer_phone
         FROM performance_alerts pa
         JOIN solar_systems ss ON ss.id = pa.solar_system_id
         JOIN users u ON u.id = ss.customer_id
         JOIN customer_engineer_assignments a ON a.customer_id = ss.customer_id AND a.status='active'
         WHERE a.employee_id = ?
         ORDER BY pa.created_at DESC`,
        [emp.id]
      );
    } else {
      [rows] = await db.query(
        `SELECT pa.* FROM performance_alerts pa
         JOIN solar_systems ss ON ss.id = pa.solar_system_id
         WHERE ss.customer_id = ? ORDER BY pa.created_at DESC`,
        [user.id]
      );
    }
    res.json({ success: true, alerts: rows });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to load alerts' });
  }
});

// ── POST /api/solar/systems ──────────────────
// Boss only — register a solar system for a customer
// Body: { customer_id, capacity_kw, install_date, expected_daily_kwh }
router.post('/systems', requireBoss, async (req, res) => {
  const { customer_id, capacity_kw, install_date, expected_daily_kwh } = req.body;
  if (!customer_id || !capacity_kw || !expected_daily_kwh) {
    return res.status(400).json({ error: 'customer_id, capacity_kw and expected_daily_kwh are required' });
  }
  try {
    if(!await require('../services/access').customer(customer_id))return res.status(400).json({error:'Valid customer required'});
    await db.query(
      sqlDialect(`INSERT INTO solar_systems (customer_id, capacity_kw, install_date, expected_daily_kwh)
       VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE capacity_kw=VALUES(capacity_kw), install_date=VALUES(install_date), expected_daily_kwh=VALUES(expected_daily_kwh)`,`INSERT INTO solar_systems (customer_id, capacity_kw, install_date, expected_daily_kwh)
       VALUES (?,?,?,?)
       ON CONFLICT(customer_id) DO UPDATE SET capacity_kw=EXCLUDED.capacity_kw, install_date=EXCLUDED.install_date, expected_daily_kwh=EXCLUDED.expected_daily_kwh`),
      [customer_id, capacity_kw, install_date || null, expected_daily_kwh]
    );
    res.json({ success: true, message: 'Solar system saved' });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to save solar system' });
  }
});

// ── POST /api/solar/readings ─────────────────
// Boss or authorized Employee — manual reading entry
// Body: { customer_id, reading_date, production_kwh, consumption_kwh }
router.post('/readings', requireStaff, async (req, res) => {
  const { customer_id, reading_date, production_kwh, consumption_kwh } = req.body;
  if (!customer_id || !reading_date || production_kwh === undefined || consumption_kwh === undefined) {
    return res.status(400).json({ error: 'customer_id, reading_date, production_kwh and consumption_kwh are required' });
  }
  try {
    const user = req.session.user;
    if (user.role === 'employee') {
      const emp = await getEmployeeRow(user.id);
      if (!emp || !(await isAssigned(emp.id, customer_id))) {
        return res.status(403).json({ error: 'You are not authorized to add readings for this customer' });
      }
    }
    const [[system]] = await db.query('SELECT id FROM solar_systems WHERE customer_id = ?', [customer_id]);
    if (!system) return res.status(404).json({ error: 'No solar system found for this customer' });

    const alertId=await db.transaction(async connection=>{
    await connection.query('SELECT id FROM solar_systems WHERE id=? FOR UPDATE',[system.id]);
    await connection.query(
      sqlDialect(`INSERT INTO solar_readings (solar_system_id, reading_date, production_kwh, consumption_kwh, source, recorded_by)
       VALUES (?,?,?,?,'manual',?)
       ON DUPLICATE KEY UPDATE production_kwh=VALUES(production_kwh), consumption_kwh=VALUES(consumption_kwh),source='manual',recorded_by=VALUES(recorded_by)`,`INSERT INTO solar_readings (solar_system_id, reading_date, production_kwh, consumption_kwh, source, recorded_by)
       VALUES (?,?,?,?,'manual',?)
       ON CONFLICT(solar_system_id,reading_date) DO UPDATE SET production_kwh=EXCLUDED.production_kwh, consumption_kwh=EXCLUDED.consumption_kwh,source='manual',recorded_by=EXCLUDED.recorded_by`),
      [system.id, reading_date, production_kwh, consumption_kwh, user.id]
    );

    return checkAndCreateAlert(system.id,connection);
    });
    res.json({ success: true, message: 'Reading saved', alertCreated: !!alertId });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to save reading' });
  }
});

// ── GET /api/solar/assignments ───────────────
// Boss: all assignments (incl. history). Employee: their own active customers.
router.get('/assignments', requireStaff, async (req, res) => {
  try {
    const user = req.session.user;
    let rows;
    if (user.role === 'boss') {
      [rows] = await db.query(
        `SELECT a.*, u.name AS customer_name, e.name AS employee_name
         FROM customer_engineer_assignments a
         JOIN users u ON u.id = a.customer_id
         JOIN employees e ON e.id = a.employee_id
         ORDER BY a.created_at DESC`
      );
    } else {
      const emp = await getEmployeeRow(user.id);
      if (!emp) return res.json({ success: true, assignments: [] });
      [rows] = await db.query(
        `SELECT a.*, u.name AS customer_name FROM customer_engineer_assignments a
         JOIN users u ON u.id = a.customer_id WHERE a.employee_id = ? AND a.status='active'`,
        [emp.id]
      );
    }
    res.json({ success: true, assignments: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load assignments' });
  }
});

// ── POST /api/solar/assignments ──────────────
// Boss only — assign an engineer to a customer. Any existing active
// assignment for this customer is ended first (history is preserved, not deleted).
// Body: { customer_id, employee_id }
router.post('/assignments',requireBoss,async(req,res)=>{
  const {customer_id,employee_id}=req.body;
  if(!customer_id||!employee_id)return res.status(400).json({error:'customer_id and employee_id required'});
  try {
    const valid=await db.transaction(async c=>{
      const target=await require('../services/access').customer(customer_id,c);
      const employee=await require('../services/access').activeEmployee(employee_id,c);
      if(!target||!employee)return false;
      await c.query('SELECT id FROM users WHERE id=? FOR UPDATE',[target.id]);
      await c.query("UPDATE customer_engineer_assignments SET status='ended',ended_at=NOW() WHERE customer_id=? AND status='active'",[target.id]);
      await c.query("INSERT INTO customer_engineer_assignments(customer_id,employee_id,assigned_by,status) VALUES(?,?,?,'active')",[target.id,employee.id,req.session.user.id]);
      return true;
    });
    if(!valid)return res.status(400).json({error:'Valid customer and active employee required'});
    res.json({success:true,message:'Engineer assigned to customer'});
  } catch(error){require('../services/logger').safeError('engineer_assignment',error);res.status(500).json({error:'Failed to assign engineer'});}
});

// ── DELETE /api/solar/assignments/:id ────────
// Boss only — end an assignment (soft-end, keeps history — not a hard delete)
router.delete('/assignments/:id', requireBoss, async (req, res) => {
  try {
    await db.query(
      `UPDATE customer_engineer_assignments SET status='ended', ended_at=NOW() WHERE id = ?`,
      [req.params.id]
    );
    res.json({ success: true, message: 'Assignment ended' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to end assignment' });
  }
});

module.exports = router;
