const sqlDialect=require('../config/sql-dialect');
// ============================================
// SERVICE REQUEST ROUTES — routes/service.js
// Handles: Book Service / Service & Maintenance
// Base URL: /api/service
// Wires up the previously front-end-only "Book Service"
// flow to the database, and is reused by the solar
// performance alert system for auto-created requests.
// ============================================
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireLogin, requireStaff, requireBoss } = require('../middleware/auth');

async function getEmployeeRow(userId) {
  const [rows] = await db.query('SELECT * FROM employees WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0] || null;
}

// ── GET /api/service ──────────────────────────
// Boss: all requests. Employee: only requests assigned to them.
// Customer: only their own requests (includes auto-created alert requests).
router.get('/', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    let rows;
    if (user.role === 'boss') {
      [rows] = await db.query('SELECT * FROM service_requests ORDER BY created_at DESC');
    } else if (user.role === 'employee') {
      const emp = await getEmployeeRow(user.id);
      if (!emp) return res.json({ success: true, requests: [] });
      [rows] = await db.query(
        'SELECT * FROM service_requests WHERE assigned_to = ? ORDER BY created_at DESC', [emp.id]
      );
    } else {
      [rows] = await db.query(
        'SELECT * FROM service_requests WHERE user_id = ? ORDER BY created_at DESC', [user.id]
      );
    }
    res.json({ success: true, requests: rows });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to load service requests' });
  }
});

const PHONE_RE = /^\+?\d[\d\s-]{9,14}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_TYPES = ['Panel Cleaning','Inspection','Repair','Warranty Claim','Inverter Issue','Solar Performance Inspection','Other'];

// ── GET /api/service/track/:ref ──────────────
// Public tracking with phone verification
router.get('/track/:ref', async (req, res) => {
  const ref = String(req.params.ref || '').trim();
  const phone = String(req.query.phone || '').replace(/\D/g, '').slice(-10);
  if (!phone || !PHONE_RE.test(phone)) {
    return res.status(400).json({ error: 'Please enter the 10-digit mobile number associated with the service request' });
  }
  try {
    const [rows] = await db.query(
      `SELECT id, ticket_number, user_name, user_phone, type, category, priority, description, address, preferred_date, preferred_time, status, assigned_name, technician_diagnosis, parts_used, technician_notes, created_at, resolved_at
       FROM service_requests WHERE (ticket_number = ? OR id = ?) LIMIT 1`,
      [ref, isNaN(Number(ref)) ? 0 : Number(ref)]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Service ticket not found' });
    }
    const ticket = rows[0];
    const ticketPhone = String(ticket.user_phone || '').replace(/\D/g, '').slice(-10);
    if (ticketPhone !== phone) {
      return res.status(404).json({ error: 'Service ticket not found or mobile number does not match' });
    }
    res.json({
      success: true,
      ticket: {
        ticket_number: ticket.ticket_number || `SV-SR-${ticket.id}`,
        name: ticket.user_name,
        type: ticket.type,
        category: ticket.category || ticket.type,
        priority: ticket.priority || 'medium',
        description: ticket.description,
        address: ticket.address,
        preferred_date: ticket.preferred_date,
        preferred_time: ticket.preferred_time,
        status: ticket.status,
        assigned_name: ticket.assigned_name || 'Field Engineering Dispatch Queue',
        technician_diagnosis: ticket.technician_diagnosis || null,
        parts_used: ticket.parts_used || null,
        technician_notes: ticket.technician_notes || null,
        created_at: ticket.created_at,
        resolved_at: ticket.resolved_at || null
      }
    });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to look up service request' });
  }
});

// ── POST /api/service ─────────────────────────
// Customer creates a new service request ("Book Service").
// Supports both authenticated customer session and verified guest request.
// Body: { name, type, description, address, preferred_date, preferred_time, phone, email, category, priority }
router.post('/', async (req, res) => {
  const { type, description, address, preferred_date, preferred_time, phone, email, name, category, priority } = req.body;
  const user = req.session?.user || null;
  if (user && user.role !== 'customer') {
    return res.status(403).json({ error: 'Staff accounts manage tickets via staff workspaces' });
  }

  // ── Backend validation ──
  const errors = {};
  if (!type || !type.trim()) errors.type = 'Service type is required';
  else if (!VALID_TYPES.includes(type)) errors.type = 'Invalid service type';
  if (!description || !description.trim()) errors.description = 'Please describe the issue';
  else if (description.trim().length < 5) errors.description = 'Description is too short';
  if (!address || !address.trim()) errors.address = 'Address is required';
  const rawPhone = phone || user?.phone;
  const cleanPhone = rawPhone ? String(rawPhone).replace(/\D/g, '').slice(-10) : '';
  if (!cleanPhone || !PHONE_RE.test(cleanPhone)) errors.phone = 'Enter a valid 10-digit phone number';
  if (email && !EMAIL_RE.test(email)) errors.email = 'Enter a valid email address';
  if (preferred_date) {
    if (!require('../middleware/validation').validDate(preferred_date) || preferred_date < require('../middleware/validation').businessToday()) {
      errors.preferred_date = 'Choose a valid, upcoming date';
    }
  }
  if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the highlighted fields', fields: errors });

  try {
    let effectiveUserId = user?.id || null;
    let customerName = user?.name || (name ? name.trim() : 'Solar Customer');

    if (!effectiveUserId) {
      const [[existing]] = await db.query('SELECT id, name FROM users WHERE phone=? LIMIT 1', [cleanPhone]);
      if (existing) {
        effectiveUserId = existing.id;
        customerName = existing.name;
      } else {
        const [created] = await db.query(
          "INSERT INTO users (name, phone, role) VALUES (?, ?, 'customer')",
          [customerName, cleanPhone]
        );
        effectiveUserId = created.insertId;
      }
    }

    // ── Duplicate-submission prevention (2 minutes window) ──
    const requestId = await db.transaction(async connection => {
      await connection.query('SELECT id FROM users WHERE id=? FOR UPDATE', [effectiveUserId]);
      const [[recent]] = await connection.query(
        sqlDialect(`SELECT id FROM service_requests WHERE user_id = ? AND type = ? AND description = ? AND address = ? AND status = 'pending'
         AND created_at > (NOW() - INTERVAL 2 MINUTE) LIMIT 1`,`SELECT id FROM service_requests WHERE user_id = ? AND type = ? AND description = ? AND address = ? AND status = 'pending'
         AND created_at > (NOW() - INTERVAL '2 minutes') LIMIT 1`),
        [effectiveUserId, type, description.trim(), address.trim()]
      );
      if (recent) return null;

      const [result] = await connection.query(
        `INSERT INTO service_requests (user_id, user_name, user_phone, user_email, type, description, address, preferred_date, preferred_time, status, source)
         VALUES (?,?,?,?,?,?,?,?,?,'pending','customer')`,
        [effectiveUserId, customerName, cleanPhone, email || user?.email || null, type, description.trim(), address.trim(), preferred_date || null, preferred_time || null]
      );
      const reqId = result.insertId;
      const year = new Date().getFullYear();
      const ticketNum = `SV-SR-${year}-${String(reqId).padStart(5, '0')}`;
      try {
        await connection.query(
          'UPDATE service_requests SET ticket_number = ?, category = ?, priority = ? WHERE id = ?',
          [ticketNum, category || type, priority || 'medium', reqId]
        );
      } catch (_) {}
      return { id: reqId, ticketNumber: ticketNum };
    });

    if (requestId === null) {
      return res.status(409).json({ error: 'This same open request was just submitted. Check your service history.' });
    }
    res.json({
      success: true,
      requestId: requestId.id,
      ticketNumber: requestId.ticketNumber,
      message: 'Service request submitted. Your certified engineer will review it shortly.'
    });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Something went wrong submitting your request. Please try again.' });
  }
});

// ── PUT /api/service/:id/status ───────────────
// Boss = any request. Employee = only requests assigned to them, and they can't
// self-assign (that stays a Boss action via /:id/assign).
// Body: { status, technician_diagnosis, parts_used, technician_notes }
router.put('/:id/status', requireStaff, async (req, res) => {
  const { status, technician_diagnosis, parts_used, technician_notes } = req.body;
  const valid = ['pending','assigned','accepted','in_progress','on_hold','completed','cancelled'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  try {
    const user=req.session.user;
    const outcome=await db.transaction(async connection=>{
      const [[request]]=await connection.query('SELECT * FROM service_requests WHERE id=? FOR UPDATE',[req.params.id]);
      if(!request)return 404;
      if(user.role==='employee'){
        const [[emp]]=await connection.query('SELECT id FROM employees WHERE user_id=? AND active=1',[user.id]);
        if(!emp||request.assigned_to!==emp.id)return 403;
      }
      const isComplete = status === 'completed';
      try {
        await connection.query(
          `UPDATE service_requests 
           SET status = ?, 
               technician_diagnosis = COALESCE(?, technician_diagnosis),
               parts_used = COALESCE(?, parts_used),
               technician_notes = COALESCE(?, technician_notes),
               resolved_at = CASE WHEN ? = 1 THEN NOW() ELSE resolved_at END
           WHERE id = ?`,
          [status, technician_diagnosis || null, parts_used || null, technician_notes || null, isComplete ? 1 : 0, request.id]
        );
      } catch (_) {
        await connection.query('UPDATE service_requests SET status=? WHERE id=?',[status,request.id]);
      }
      if(status==='completed')await connection.query("UPDATE performance_alerts SET status='resolved',resolved_at=NOW() WHERE service_request_id=?",[request.id]);
      await connection.query('INSERT INTO operational_events(entity_type,entity_id,actor_id,event_type,details) VALUES(?,?,?,?,?)',['service',request.id,user.id,'status',JSON.stringify({from:request.status,to:status})]);
      await connection.query("INSERT INTO notifications(user_id,type,title,message) VALUES(?,'general','Service update',?)",[request.user_id,'Your service request #'+(request.ticket_number || request.id)+' is now '+status.replaceAll('_',' ')+'.']);
      return 200;
    });
    if(outcome!==200)return res.status(outcome).json({error:outcome===404?'Service request not found':'You can only update your assigned service requests'});
    return res.json({ success: true, message: `Request ${status.replace('_',' ')}` });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to update request' });
    }
  }
});

// ── PUT /api/service/:id/assign ───────────────
// Boss only — assign an engineer to a service request (covers
// "Create/assign maintenance requests" from the Admin requirements)
// Body: { emp_id, emp_name }
router.put('/:id/assign', requireBoss, async (req, res) => {
  const { emp_id, emp_name } = req.body;
  if (!emp_id || !emp_name) return res.status(400).json({ error: 'emp_id and emp_name required' });
  try {
    const employee=await require('../services/access').activeEmployee(emp_id);
    if(!employee)return res.status(400).json({error:'Active employee required'});
    const [[request]]=await db.query('SELECT id FROM service_requests WHERE id=?',[req.params.id]);
    if(!request)return res.status(404).json({error:'Service request not found'});
    await db.query(
      `UPDATE service_requests SET assigned_to = ?, assigned_name = ?, status = 'assigned' WHERE id = ?`,
      [employee.id, employee.name, req.params.id]
    );
    res.json({ success: true, message: `Assigned to ${emp_name}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to assign request' });
  }
});

// ── POST /api/service/create-for-customer ─────
// Boss only — manually create/assign a maintenance request for a customer
// Body: { customer_id, type, description, emp_id, emp_name }
router.post('/create-for-customer', requireBoss, async (req, res) => {
  const { customer_id, type, description, emp_id, emp_name } = req.body;
  if (!customer_id || !type) return res.status(400).json({ error: 'customer_id and type required' });
  try {
    const customer=await require('../services/access').customer(customer_id);
    if(!VALID_TYPES.includes(type))return res.status(400).json({error:'Invalid service type'});
    const employee=emp_id?await require('../services/access').activeEmployee(emp_id):null;
    if(emp_id&&!employee)return res.status(400).json({error:'Active employee required'});
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    const [result] = await db.query(
      `INSERT INTO service_requests (user_id, user_name, type, description, status, source, assigned_to, assigned_name)
       VALUES (?,?,?,?,?, 'customer', ?, ?)`,
      [customer.id, customer.name, type, description || '', emp_id ? 'assigned' : 'pending', employee?.id || null, employee?.name || null]
    );
    const reqId = result.insertId;
    const year = new Date().getFullYear();
    const ticketNum = `SV-SR-${year}-${String(reqId).padStart(5, '0')}`;
    try {
      await db.query(
        'UPDATE service_requests SET ticket_number = ?, category = ?, priority = ? WHERE id = ?',
        [ticketNum, type, 'medium', reqId]
      );
    } catch (_) {}
    res.json({ success: true, requestId: reqId, ticketNumber: ticketNum, message: 'Maintenance request created' });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to create maintenance request' });
  }
});

module.exports = router;
