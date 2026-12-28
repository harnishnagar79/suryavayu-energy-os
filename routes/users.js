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

module.exports = router;
