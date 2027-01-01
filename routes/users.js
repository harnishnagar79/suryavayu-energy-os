// ============================================
// USER ROUTES — routes/users.js
// Handles: Get all customers (boss only)
// Base URL: /api/users
// ============================================
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const bcrypt  = require('bcryptjs');
const { requireBoss } = require('../middleware/auth');
const { validPassword, PASSWORD_MESSAGE } = require('../services/otp');

// Own profile metadata only. Authentication identifiers and privileges are immutable here.
router.get('/me',require('../middleware/auth').requireLogin,async(req,res)=>{
 const scope=require('../services/customer-scope');try{const [[user]]=await db.query('SELECT id,name,phone,email,state,role,created_at FROM users WHERE id=?',[req.session.user.id]);if(!user)scope.fail('Account not found',404);res.json({success:true,user});}catch(e){scope.respond(res,e,'own_profile_read');}
});
router.put('/me',require('../middleware/auth').requireLogin,async(req,res)=>{
 const scope=require('../services/customer-scope');try{
  const fields={};const allowed=['name','email','state'];for(const key of Object.keys(req.body))if(!allowed.includes(key))scope.fail('Only name, email and state may be edited');
  for(const key of ['name','state'])if(req.body[key]!==undefined){fields[key]=scope.text(req.body[key],key,100);if(/[<>\u0000-\u001f\u007f]/.test(fields[key]))scope.fail('Invalid '+key);}
  if(req.body.email!==undefined){const value=req.body.email;if(value===null||value==='')fields.email=null;else{fields.email=scope.text(value,'email',150).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)||/[<>]/.test(fields.email))scope.fail('Enter a valid email address');}}
  const keys=Object.keys(fields);if(!keys.length)scope.fail('No profile fields supplied');
  const user=await db.transaction(async c=>{
   const [[current]]=await c.query('SELECT id,name,phone,email,state,role,created_at FROM users WHERE id=? FOR UPDATE',[req.session.user.id]);if(!current)scope.fail('Account not found',404);
   await c.query('UPDATE users SET '+keys.map(k=>k+'=?').join(',')+' WHERE id=?',[...keys.map(k=>fields[k]),current.id]);
   if(current.role==='employee'){const employeeKeys=keys.filter(k=>k==='name'||k==='email');if(employeeKeys.length)await c.query('UPDATE employees SET '+employeeKeys.map(k=>k+'=?').join(',')+' WHERE user_id=?',[...employeeKeys.map(k=>fields[k]),current.id]);}
   await scope.event(c,'account',current.id,current,'profile_updated',{fields:keys});
   return {...current,...fields};
  });
  req.session.user.name=user.name;res.json({success:true,user,message:'Profile updated'});
 }catch(e){scope.respond(res,e,'own_profile_update');}
});

// ── GET /api/users/customers ─────────────────
router.get('/customers', requireBoss, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id,name,phone,state,created_at FROM users WHERE role='customer' ORDER BY created_at DESC"
    );
    res.json({ success: true, customers: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load customers' });
  }
});

// ── GET /api/users/stats ─────────────────────
// Admin overview statistics
router.get('/stats', requireBoss, async (req, res) => {
  try {
    const [[{ totalBookings }]] = await db.query('SELECT COUNT(*) as "totalBookings" FROM bookings');
    const [[{ pending }]]       = await db.query("SELECT COUNT(*) as pending FROM bookings WHERE status='pending'");
    const [[{ completed }]]     = await db.query("SELECT COUNT(*) as completed FROM bookings WHERE status='completed'");
    const [[{ approved }]]      = await db.query("SELECT COUNT(*) as approved FROM bookings WHERE status='approved' OR status='assigned'");
    const [[{ employees }]]     = await db.query('SELECT COUNT(*) as employees FROM employees');
    const [[{ customers }]]     = await db.query("SELECT COUNT(*) as customers FROM users WHERE role='customer'");
    let openTickets = 0;
    try {
      const [[tRow]] = await db.query("SELECT COUNT(*) as cnt FROM support_tickets WHERE status IN ('open', 'in_progress')");
      openTickets = tRow ? Number(tRow.cnt) : 0;
    } catch (_) {}
    let openService = 0;
    try {
      const [[sRow]] = await db.query("SELECT COUNT(*) as cnt FROM service_requests WHERE status IN ('pending', 'assigned', 'in_progress')");
      openService = sRow ? Number(sRow.cnt) : 0;
    } catch (_) {}
    res.json({ success: true, stats: { totalBookings, pending, completed, approved, employees, customers, openTickets, openService }});
  } catch (err) {
    res.status(500).json({ error: 'Failed to load stats' });
  }
});

// ── GET /api/users/profiles ───────────────────
// Customer 360 directory with property count, bookings, and search/sort
router.get('/profiles', requireBoss, async (req, res) => {
  const { q, sort } = req.query;
  try {
    if(q!==undefined)require('../services/customer-scope').text(q,'search',100,false);
    if(sort!==undefined&&!['oldest','name','newest'].includes(sort))require('../services/customer-scope').fail('Invalid sort');
    let sql = `
      SELECT u.id, u.name, u.phone, u.email, u.role, u.state, u.created_at,
        (SELECT COUNT(*) FROM customer_properties cp WHERE cp.user_id = u.id AND cp.archived_at IS NULL) AS property_count,
        (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS booking_count,
        (SELECT COUNT(*) FROM field_visits fv WHERE fv.user_id = u.id) AS visit_count,
        (SELECT capacity_kw FROM solar_systems ss WHERE ss.customer_id = u.id LIMIT 1) AS solar_capacity_kw,
        (SELECT city FROM customer_properties cp WHERE cp.user_id = u.id AND cp.archived_at IS NULL ORDER BY cp.created_at DESC LIMIT 1) AS city,
        (SELECT stage FROM subsidy_applications sa WHERE sa.user_id = u.id ORDER BY sa.id DESC LIMIT 1) AS subsidy_stage
      FROM users u
      WHERE u.role = 'customer'
    `;
    const params = [];

    if (q && q.trim()) {
      sql += ` AND (u.name LIKE ? OR u.phone LIKE ? OR u.email LIKE ? OR u.state LIKE ?)`;
      const term = `%${q.trim()}%`;
      params.push(term, term, term, term);
    }

    if (sort === 'oldest') sql += ` ORDER BY u.created_at ASC`;
    else if (sort === 'name') sql += ` ORDER BY u.name ASC`;
    else sql += ` ORDER BY u.created_at DESC`;

    const [rows] = await db.query(sql, params);
    res.json({ success: true, profiles: rows });
  } catch (err) {
    require('../services/logger').safeError('profiles_list',err);
    res.status(err.status||500).json({ error:err.status?err.message:'Failed to retrieve customer profiles' });
  }
});

// ── GET /api/users/profile/:id ────────────────
// Full Customer 360 Deep Profile
router.get('/profile/:id', requireBoss, async (req, res) => {
  const customerId = req.params.id;
  try {
    require('../services/customer-scope').id(customerId,'customer');
    const [[user]] = await db.query(
      `SELECT id, name, phone, email, role, state, created_at FROM users WHERE id = ? AND role = 'customer'`,
      [customerId]
    );
    if (!user) return res.status(404).json({ error: 'Customer not found' });

    // 1. Properties
    const [properties] = await db.query(
      `SELECT * FROM customer_properties WHERE user_id = ? AND archived_at IS NULL ORDER BY created_at ASC`,
      [customerId]
    );

    // 2. Bookings
    const [bookings] = await db.query(
      `SELECT b.*, e.name AS assigned_engineer_name
       FROM bookings b
       LEFT JOIN employees e ON e.id = b.assigned_to
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC`,
      [customerId]
    );

    // 3. Field Visits
    const [visits] = await db.query(
      `SELECT fv.*, e.name AS engineer_name, cp.property_name
       FROM field_visits fv
       JOIN employees e ON e.id = fv.emp_id
       LEFT JOIN customer_properties cp ON cp.id = fv.property_id
       WHERE fv.user_id = ?
       ORDER BY fv.scheduled_date DESC`,
      [customerId]
    );

    // 4. Solar System & Telemetry
    const [[solarSystem]] = await db.query(
      `SELECT * FROM solar_systems WHERE customer_id = ? LIMIT 1`,
      [customerId]
    );

    // 5. Subsidy Applications
    const [subsidy] = await db.query(
      `SELECT * FROM subsidy_applications WHERE user_id = ? ORDER BY created_at DESC`,
      [customerId]
    );

    // 6. Service Tickets
    const [serviceTickets] = await db.query(
      `SELECT * FROM service_requests WHERE user_id = ? ORDER BY created_at DESC`,
      [customerId]
    );

    // 7. Internal Notes
    const [notes] = await db.query(
      `SELECT * FROM customer_notes WHERE customer_id = ? ORDER BY created_at DESC`,
      [customerId]
    );

    res.json({
      success: true,
      profile: {
        customer: user,
        properties,
        bookings,
        visits,
        solarSystem: solarSystem || null,
        subsidy,
        serviceTickets,
        notes
      }
    });
  } catch (err) {
    require('../services/logger').safeError('profile_detail',err);
    res.status(err.status||500).json({ error:err.status?err.message:'Failed to load customer profile' });
  }
});

// ── PUT /api/users/profile/:id ────────────────
// Boss edits basic customer details from the merged Customers page.
router.put('/profile/:id', requireBoss, async (req, res) => {
  const scope = require('../services/customer-scope');
  try {
    const customerId = scope.id(req.params.id, 'customer');
    const name = scope.text(req.body.name, 'name', 100);
    const phone = scope.text(req.body.phone, 'phone', 20);
    const email = req.body.email === undefined || req.body.email === null || req.body.email === '' ? null : scope.text(req.body.email, 'email', 150);
    const state = req.body.state === undefined || req.body.state === null || req.body.state === '' ? null : scope.text(req.body.state, 'state', 100);
    if (!/^[6-9]\d{9}$/.test(phone)) scope.fail('Enter a valid 10-digit mobile number');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) scope.fail('Enter a valid email address');
    const [out] = await db.query("UPDATE users SET name=?,phone=?,email=?,state=? WHERE id=? AND role='customer'", [name, phone, email, state, customerId]);
    if (!out.affectedRows) scope.fail('Customer not found', 404);
    res.json({ success: true, message: 'Customer details saved' });
  } catch (e) { scope.respond(res, e, 'customer_update'); }
});

// ── POST /api/users/profile/:id/notes ─────────
// Add internal note to Customer 360 profile
router.post('/profile/:id/notes',requireBoss,async(req,res)=>{
 const scope=require('../services/customer-scope');try{const customerId=scope.id(req.params.id,'customer'),note=scope.text(req.body.note_text,'note',5000),staff=req.session.user;
 const noteId=await db.transaction(async c=>{await scope.assertCustomer(staff,customerId,c);const [made]=await c.query('INSERT INTO customer_notes(customer_id,author_id,author_name,note_text) VALUES(?,?,?,?)',[customerId,staff.id,staff.name,note]);await scope.event(c,'customer',customerId,staff,'note_added',{note_id:made.insertId});return made.insertId;});res.json({success:true,noteId,message:'Note recorded'});
 }catch(e){scope.respond(res,e,'customer_note');}
});
// ── PUT /api/users/admin-password ─────────────
// Admin directly updates their own password
router.put('/admin-password', requireBoss, async (req, res) => {
  const newPassword = (req.body.newPassword || req.body.password || '').trim();
  if (!validPassword(newPassword)) {
    return res.status(400).json({ error: PASSWORD_MESSAGE });
  }
  try {
    const hash = await bcrypt.hash(newPassword, 12);
    await db.query('UPDATE users SET password = ?, auth_version = auth_version + 1 WHERE id = ?', [hash, req.session.user.id]);
    res.json({ success: true, message: 'Admin password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update admin password' });
  }
});

// ── PUT /api/users/set-user-password/:id ───────
// Admin sets/creates a password for any user/employee
router.put('/set-user-password/:id', requireBoss, async (req, res) => {
  const newPassword = (req.body.newPassword || req.body.password || '').trim();
  if (!validPassword(newPassword)) {
    return res.status(400).json({ error: PASSWORD_MESSAGE });
  }
  try {
    const hash = await bcrypt.hash(newPassword, 12);
    const [result] = await db.query('UPDATE users SET password = ?, auth_version = auth_version + 1 WHERE id = ?', [hash, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to set password' });
  }
});

// ── GET /api/users/overview ──────────────────
// Boss overview: real stored counters, profit, generation and field work.
router.get('/overview', requireBoss, async (req, res) => {
  try {
    const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
    const today = require('../middleware/validation').businessToday();
    const monthStart = today.slice(0, 8) + '01';
    if (req.query.from !== undefined && !validDate(String(req.query.from))) return res.status(400).json({ error: 'from must be YYYY-MM-DD' });
    if (req.query.to !== undefined && !validDate(String(req.query.to))) return res.status(400).json({ error: 'to must be YYYY-MM-DD' });
    const from = req.query.from ? String(req.query.from) : monthStart;
    const to = req.query.to ? String(req.query.to) : today;
    if (from > to) return res.status(400).json({ error: 'from date cannot be after to date' });
    const dateOf = v => {
      if (v == null) return '';
      if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
      const s = String(v);
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
    };
    const inPeriod = v => { const d = dateOf(v); return d >= from && d <= to; };
    const days = Math.max(1, Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000) + 1);
    const rows = async (sql, params = []) => { try { return (await db.query(sql, params))[0] || []; } catch (_) { return []; } };
    const one = async (sql, params = []) => { try { const [[r]] = await db.query(sql, params); return r || {}; } catch (_) { return {}; } };
    const count = row => Number(Object.values(row || {})[0] || 0);

    const bookings = await rows('SELECT id,user_name,user_phone,status,service,visit_date,visit_time,assigned_name,address,created_at FROM bookings ORDER BY created_at DESC');
    const bCount = status => bookings.filter(b => status === 'approved' ? ['approved', 'assigned'].includes(b.status) : b.status === status).length;
    const totalBookings = bookings.length;
    const pendingBookings = bCount('pending');
    const pendingOldestDays = (() => {
      const pend = bookings.filter(b => b.status === 'pending' && b.created_at).map(b => Date.parse(b.created_at)).filter(Number.isFinite);
      if (!pend.length) return 0;
      return Math.max(0, Math.floor((Date.now() - Math.min(...pend)) / 86400000));
    })();

    const empRow = await one("SELECT COUNT(*) AS n FROM employees WHERE active = TRUE");
    const employeesActive = Number(empRow.n ?? 0);
    const customersActive = count(await one("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'"));
    const openSupport = count(await one("SELECT COUNT(*) AS n FROM support_tickets WHERE status IN ('open','in_progress')"));
    const openMaintenance = count(await one("SELECT COUNT(*) AS n FROM service_requests WHERE status IN ('pending','assigned','accepted','in_progress')"));
    const leads = await rows('SELECT id,name,phone,state,status,created_at FROM leads ORDER BY created_at DESC');

    // ── Money in / out from stored payments, field expenses, salary and petrol entries ──
    const paymentRows = await rows("SELECT amount,payment_date,created_at FROM payments WHERE status IN ('received','verified')");
    const moneyIn = paymentRows.filter(p => inPeriod(p.payment_date || p.created_at)).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const expenseRows = await rows('SELECT amount,status,created_at FROM field_expenses');
    const fieldExpenses = expenseRows.filter(e => e.status !== 'rejected' && inPeriod(e.created_at)).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const empRows = await rows('SELECT salary,sal_paid FROM employees');
    const salary = empRows.filter(e => e.sal_paid === true || Number(e.sal_paid) === 1).reduce((s, e) => s + (Number(e.salary) || 0), 0);
    const workRows = await rows("SELECT amount,work_date FROM employee_work_entries WHERE entry_type = 'petrol'");
    const otherExpenses = workRows.filter(w => inPeriod(w.work_date)).reduce((s, w) => s + (Number(w.amount) || 0), 0);
    const moneyOut = fieldExpenses + salary + otherExpenses;
    const profit = moneyIn - moneyOut;
    const margin = moneyIn > 0 ? Number(((profit / moneyIn) * 100).toFixed(1)) : 0;
    const avgProfitPerDay = Number((profit / days).toFixed(2));

    // Weekly buckets for the selected period.
    const weekMap = [];
    for (let start = from; start <= to;) {
      const endDate = new Date(Date.parse(start + 'T00:00:00Z') + 6 * 86400000).toISOString().slice(0, 10);
      const end = endDate < to ? endDate : to;
      weekMap.push({ start, end, label: 'Week ' + (weekMap.length + 1), moneyIn: 0, moneyOut: 0 });
      const next = new Date(Date.parse(end + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
      if (next <= start) break;
      start = next;
      if (weekMap.length >= 8) break;
    }
    const bucketFor = d => weekMap.find(w => d >= w.start && d <= w.end);
    for (const p of paymentRows) { const b = bucketFor(dateOf(p.payment_date || p.created_at)); if (b) b.moneyIn += Number(p.amount) || 0; }
    for (const e of expenseRows) { if (e.status === 'rejected') continue; const b = bucketFor(dateOf(e.created_at)); if (b) b.moneyOut += Number(e.amount) || 0; }
    for (const w of workRows) { const b = bucketFor(dateOf(w.work_date)); if (b) b.moneyOut += Number(w.amount) || 0; }
    if (salary && weekMap.length) weekMap[weekMap.length - 1].moneyOut += salary;
    const weeks = weekMap.map(w => ({ ...w, profit: Number((w.moneyIn - w.moneyOut).toFixed(2)), moneyIn: Number(w.moneyIn.toFixed(2)), moneyOut: Number(w.moneyOut.toFixed(2)) }));

    // ── Solar generation in the period ──
    const rateRow = await one("SELECT setting_value FROM settings WHERE setting_key = 'solar_bill_rate_per_unit'");
    const billRate = Number(rateRow.setting_value) > 0 ? Number(rateRow.setting_value) : 8;
    const readingRows = await rows(
      'SELECT production_kwh,consumption_kwh,reading_date FROM solar_readings WHERE reading_date BETWEEN ? AND ? AND production_kwh IS NOT NULL ORDER BY reading_date',
      [from, to]
    );
    let totalUnits = 0, totalUsage = 0;
    const dailyMap = {};
    for (const r of readingRows) {
      const p = Number(r.production_kwh) || 0, c = Number(r.consumption_kwh) || 0;
      totalUnits += p; totalUsage += c;
      const d = dateOf(r.reading_date);
      if (d) dailyMap[d] = (dailyMap[d] || 0) + p;
    }
    const totalSavings = Number((totalUnits * billRate).toFixed(2));
    const devices = await rows('SELECT id,connection_status,mode FROM iot_devices');
    const systemsOnline = devices.filter(d => ['online', 'connected'].includes(d.connection_status)).length;
    const devicesTotal = devices.length;
    const alerts = await rows(
      `SELECT pa.id,pa.performance_pct,pa.status,pa.created_at,pa.message,u.name AS customer_name,ss.capacity_kw
       FROM performance_alerts pa JOIN solar_systems ss ON ss.id = pa.solar_system_id JOIN users u ON u.id = ss.customer_id
       ORDER BY pa.created_at DESC LIMIT 50`
    );
    const activeAlerts = alerts.filter(a => ['open', 'notified', 'service_booked'].includes(a.status));
    const needAttention = activeAlerts.length;
    const systemDaily = [];
    for (let d = from, guard = 0; d <= to && guard < 400; guard++) {
      systemDaily.push({ date: d, units: Number((dailyMap[d] || 0).toFixed(2)) });
      d = new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
    }

    // ── Today's field work + systems needing attention ──
    const fieldWork = await rows(
      `SELECT fv.id,fv.visit_purpose,fv.scheduled_date,fv.scheduled_time,fv.status,u.name AS customer_name,e.name AS engineer_name
       FROM field_visits fv LEFT JOIN users u ON u.id = fv.user_id LEFT JOIN employees e ON e.id = fv.emp_id
       WHERE fv.scheduled_date = ? ORDER BY fv.scheduled_time LIMIT 10`,
      [today]
    );
    const attention = activeAlerts.slice(0, 6).map(a => ({
      id: a.id,
      customer_name: a.customer_name,
      capacity_kw: a.capacity_kw,
      performance_pct: a.performance_pct,
      status: a.status,
      created_at: a.created_at,
      message: a.message
    }));

    // ── Executive panel v3: period lists, pending money, staff updates and 30-day generation ──
    const pendingRows = await rows("SELECT amount,created_at FROM payments WHERE status='pending'");
    const pendingInPeriod = pendingRows.filter(p => inPeriod(p.created_at));
    const pendingPayments = pendingInPeriod.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const projectRows = await rows('SELECT id,project_code,status,created_at FROM projects');
    const activeProjects = projectRows.filter(p => !['commissioned', 'cancelled'].includes(p.status) && dateOf(p.created_at) <= to).length;
    const newBookings = bookings.filter(b => inPeriod(b.created_at)).slice(0, 6).map(b => ({ id: b.id, user_name: b.user_name, customer_name: b.user_name, status: b.status, service: b.service || 'Solar site visit', address: b.address, visit_date: b.visit_date, created_at: b.created_at }));
    const serviceProblems = await rows("SELECT id,ticket_number,user_name,type,description,priority,status,created_at FROM service_requests WHERE status IN ('pending','assigned','accepted','in_progress','on_hold') ORDER BY created_at DESC");
    const supportProblems = await rows("SELECT id,ticket_ref,name,subject,priority,status,created_at FROM support_tickets WHERE status IN ('open','in_progress') ORDER BY created_at DESC");
    const openProblems = [
      ...serviceProblems.filter(p => inPeriod(p.created_at)).map(p => ({ kind: 'Service ticket', ref: p.ticket_number || ('#' + p.id), customer_name: p.user_name, text: p.description || p.type, priority: String(p.priority || '').toLowerCase(), urgent: ['emergency', 'urgent', 'high'].includes(String(p.priority || '').toLowerCase()), status: p.status, created_at: p.created_at })),
      ...supportProblems.filter(p => inPeriod(p.created_at)).map(p => ({ kind: 'Support', ref: p.ticket_ref || ('#' + p.id), customer_name: p.name, text: p.subject, priority: String(p.priority || '').toLowerCase(), urgent: ['urgent', 'high'].includes(String(p.priority || '').toLowerCase()), status: p.status, created_at: p.created_at }))
    ].sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0)).slice(0, 8);
    const staffRows = await rows("SELECT e.id,e.name,e.designation,e.work_role FROM employees e WHERE e.active=1 ORDER BY e.name");
    const entryRows = await rows('SELECT emp_id,entry_type,title,work_date,amount,distance_km FROM employee_work_entries WHERE work_date=?', [today]);
    const staffUpdates = staffRows.map(e => {
      const entries = entryRows.filter(w => Number(w.emp_id) === Number(e.id));
      return { emp_id: e.id, name: e.name, designation: e.designation, work_role: e.work_role, sent: entries.length > 0, entries: entries.length, summary: entries.slice(0, 3).map(w => w.title).join(' · ') || 'Not sent yet' };
    });
    const last30From = new Date(Date.parse(to + 'T00:00:00Z') - 29 * 86400000).toISOString().slice(0, 10);
    const last30Rows = await rows('SELECT production_kwh,reading_date FROM solar_readings WHERE reading_date BETWEEN ? AND ? AND production_kwh IS NOT NULL', [last30From, to]);
    const last30Map = {};
    for (const r of last30Rows) { const d = dateOf(r.reading_date); if (d) last30Map[d] = (last30Map[d] || 0) + (Number(r.production_kwh) || 0); }
    const generation30 = [];
    for (let d = last30From, guard = 0; d <= to && guard < 40; guard++) { generation30.push({ date: d, units: Number((last30Map[d] || 0).toFixed(2)) }); d = new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10); }

    res.json({
      success: true,
      period: { from, to, days },
      today,
      stats: {
        totalBookings, pendingBookings, approvedBookings: bCount('approved'), completedBookings: bCount('completed'),
        rejectedBookings: bCount('rejected'), employeesActive, customersActive, openSupport, openMaintenance,
        freeAuditLeads: leads.length, pendingOldestDays, activeProjects, pendingPayments: Number(pendingPayments.toFixed(2)), pendingPaymentsCount: pendingInPeriod.length
      },
      profit: {
        moneyIn: Number(moneyIn.toFixed(2)), moneyOut: Number(moneyOut.toFixed(2)), fieldExpenses: Number(fieldExpenses.toFixed(2)),
        salary: Number(salary.toFixed(2)), otherExpenses: Number(otherExpenses.toFixed(2)), profit: Number(profit.toFixed(2)),
        margin, avgProfitPerDay, weeks
      },
      generation: {
        totalUnits: Number(totalUnits.toFixed(2)), totalUsage: Number(totalUsage.toFixed(2)), totalSavings, billRate,
        systemsOnline, systemsTotal: devicesTotal, systemsOffline: Math.max(0, devicesTotal - systemsOnline), needAttention, daily: systemDaily, last30: generation30
      },
      bookingsByStatus: {
        pending: pendingBookings, approved: bCount('approved'), completed: bCount('completed'),
        rejected: bCount('rejected'), total: totalBookings
      },
      fieldWork,
      attention,
      newBookings,
      openProblems,
      staffUpdates
    });
  } catch (err) {
    require('../services/logger').safeError('overview_load', err);
    res.status(500).json({ error: 'Failed to load overview' });
  }
});

module.exports = router;
