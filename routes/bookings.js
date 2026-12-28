// ============================================
// BOOKING ROUTES — routes/bookings.js
// Handles: Create, Read, Update site visit bookings
// Base URL: /api/bookings
// Strict Business Rules:
//   - Mon to Fri audits only (10:00 AM – 6:00 PM)
//   - Weekend and past date blocking
//   - Comprehensive form validation & duplicate prevention
//   - Automated confirmation email dispatch
// ============================================
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireLogin, requireStaff, requireBoss } = require('../middleware/auth');
const { notifyBookingCreated } = require('../services/notifications');

// Map a logged-in employee's user_id -> their employees.id row
async function getEmployeeRow(userId) {
  const [rows] = await db.query('SELECT * FROM employees WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0] || null;
}

// ── GET /api/bookings ────────────────────────
// Get bookings (boss=all, employee=assigned, customer=own)
router.get('/', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    let rows;

    if (user.role === 'boss') {
      [rows] = await db.query('SELECT * FROM bookings ORDER BY created_at DESC');
    } else if (user.role === 'employee') {
      const emp = await getEmployeeRow(user.id);
      if (!emp) return res.json({ success: true, bookings: [] });
      [rows] = await db.query(
        'SELECT * FROM bookings WHERE assigned_to = ? ORDER BY created_at DESC',
        [emp.id]
      );
    } else {
      [rows] = await db.query(
        'SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC',
        [user.id]
      );
    }
    res.json({ success: true, bookings: rows });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to load bookings' });
  }
});

// ── GET /api/bookings/occupied-slots ──────────
// Returns occupied slots for a given date so the UI can disable already-booked times
router.get('/occupied-slots', async (req, res) => {
  const { date } = req.query;
  if (!date) return res.json({ success: true, occupied: [] });

  try {
    const [rows] = await db.query(
      `SELECT visit_time FROM bookings WHERE visit_date = ? AND status NOT IN ('rejected')`,
      [date]
    );
    const occupied = rows.map(r => r.visit_time);
    res.json({ success: true, occupied });
  } catch (err) {
    res.status(500).json({ error: 'Failed to query occupied slots' });
  }
});

const VALID_TIMES = [
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '01:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM'
];

// ── POST /api/bookings ───────────────────────
// Create a new booking with strong business validations (Guest & Authenticated)
router.post('/', async (req, res) => {
  const {
    full_name,
    phone,
    email,
    service,
    visit_date,
    visit_time,
    address,
    city,
    state,
    pincode,
    property_type,
    solar_requirement,
    electricity_bill,
    notes
  } = req.body;

  const user = req.session?.user && req.session.user.role === 'customer' ? req.session.user : null;
  const errors = {};

  // 1. Full Name: letters and spaces only, 2 to 100 characters
  const nameToValidate = full_name || user?.name || '';
  if (!nameToValidate.trim()) {
    errors.full_name = 'Full name is required';
  } else if (!/^[A-Za-z\s.'-]{2,100}$/.test(nameToValidate.trim())) {
    errors.full_name = 'Please enter a valid name (letters and spaces only, 2-100 characters)';
  }

  // 2. Mobile: Indian 10 digits
  const rawPhone = (phone || user?.phone || '').replace(/\D/g, '');
  const cleanPhone = rawPhone.slice(-10);
  if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number';
  }

  // 3. Email: Proper email format
  const customerEmail = email || user?.email || '';
  if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
    errors.email = 'Enter a valid email address';
  }

  // 4. Address: Minimum 10 characters, not empty
  if (!address || address.trim().length < 10) {
    errors.address = 'Please enter a complete site address (minimum 10 characters)';
  }

  // 5. City & State: Required
  if (!city || !city.trim()) errors.city = 'City is required';
  if (!state || !state.trim()) errors.state = 'State is required';

  // 6. Pincode: Exactly 6 digits
  const cleanPincode = (pincode || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(cleanPincode)) {
    errors.pincode = 'Pincode must be exactly 6 digits';
  }

  // 7. Electricity Bill: Numeric, positive
  if (electricity_bill !== undefined && electricity_bill !== null && electricity_bill !== '') {
    const billNum = parseFloat(electricity_bill);
    if (isNaN(billNum) || billNum <= 0) {
      errors.electricity_bill = 'Electricity bill must be a positive number';
    }
  }

  // 8. Service selection
  if (!service || !service.trim()) {
    errors.service = 'Please select a clean-energy service';
  }

  // 9. AUDIT VISIT SCHEDULE BUSINESS RULES:
  //    - Monday through Friday ONLY
  //    - No Saturday (6) or Sunday (0)
  //    - No past dates
  //    - Time slot: 10:00 AM – 6:00 PM
  const {validDate,businessToday}=require('../middleware/validation');
  if(!validDate(visit_date)) errors.visit_date='Invalid date format (use YYYY-MM-DD)';
  else if(visit_date<businessToday())errors.visit_date='Past dates cannot be booked';
  else if([0,6].includes(new Date(visit_date+'T00:00:00Z').getUTCDay())) errors.visit_date='Solar audits are available Monday–Friday';
  else if(visit_date===businessToday()){
    const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
    const slot=VALID_TIMES.indexOf(String(visit_time||'').trim().toUpperCase())+10;
    if(slot<=hour)errors.visit_time='Choose an upcoming time slot';
  }

  // 10. Time slot check
  if (!visit_time) {
    errors.visit_time = 'Please select an inspection time slot';
  } else {
    // Normalize or match against valid audit window
    const normalizedTime = visit_time.trim().toUpperCase();
    const matched = VALID_TIMES.find(t => t.toUpperCase() === normalizedTime);
    if (!matched) {
      errors.visit_time = 'Time must be within 10:00 AM to 06:00 PM';
    }
  }

  // If validation errors exist, return 400 with detailed field map
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      error: 'Please fix the highlighted fields',
      fields: errors
    });
  }

  let connection;
  try {
    connection=await db.getConnection();
    await connection.beginTransaction();
    await connection.query('SELECT id FROM booking_mutex WHERE id=1 FOR UPDATE');
    // The locked slot check rejects repeat submissions without blocking a
    // customer's separate appointments at different sites/times.
    // 12. Slot collision check:
    const [[slotOccupied]] = await connection.query(
      `SELECT id FROM bookings
       WHERE visit_date = ? AND visit_time = ? AND status NOT IN ('rejected')
       LIMIT 1`,
      [visit_date, visit_time.trim().toUpperCase()]
    );
    if (slotOccupied) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(409).json({
        error: `The ${visit_time} slot on ${visit_date} is already reserved. Please select another slot.`
      });
    }

    // Resolve customer identity: existing session or guest customer record by phone
    let effectiveUserId = user?.id || null;
    if (!effectiveUserId) {
      const [[existingCust]] = await connection.query('SELECT id, name, phone, role FROM users WHERE phone=? LIMIT 1', [cleanPhone]);
      if (existingCust) {
        effectiveUserId = existingCust.id;
      } else {
        const [newCust] = await connection.query("INSERT INTO users(name, phone, role, password, state) VALUES(?, ?, 'customer', NULL, ?)", [nameToValidate.trim(), cleanPhone, (state || 'Gujarat').trim()]);
        effectiveUserId = newCust.insertId;
      }
    }

    // Resolve only an owned, active property. Matching is exact and site-scoped;
    // sharing a pincode or owning another property never links a different site.
    const normalized=value=>String(value).trim().replace(/\s+/g,' ').toLowerCase();
    let propertyId=null;
    if(user && req.body.property_id!==undefined&&req.body.property_id!==null&&req.body.property_id!==''){
      if(!Number.isSafeInteger(Number(req.body.property_id))||Number(req.body.property_id)<1){const error=new Error('Invalid property');error.status=400;throw error;}
      const [[property]]=await connection.query('SELECT * FROM customer_properties WHERE id=? AND user_id=? AND archived_at IS NULL FOR UPDATE',[req.body.property_id,user.id]);
      if(!property){const error=new Error('Property not found');error.status=404;throw error;}
      if(normalized(property.address)!==normalized(address)||normalized(property.city)!==normalized(city)||normalized(property.state)!==normalized(state)||String(property.pincode)!==cleanPincode){const error=new Error('Site address must match the selected property. Update the property or choose a new site.');error.status=400;throw error;}
      propertyId=property.id;
    }else{
      const [properties]=await connection.query('SELECT id,address,city,state,pincode FROM customer_properties WHERE user_id=? AND archived_at IS NULL FOR UPDATE',[effectiveUserId]);
      const property=properties.find(p=>normalized(p.address)===normalized(address)&&normalized(p.city)===normalized(city)&&normalized(p.state)===normalized(state)&&String(p.pincode)===cleanPincode);
      if(property)propertyId=property.id;
      else{const [created]=await connection.query('INSERT INTO customer_properties(user_id,property_name,property_type,address,city,state,pincode,monthly_bill) VALUES(?,?,?,?,?,?,?,?)',[effectiveUserId,'Site at '+address.trim().slice(0,70),['residential','shop','office','factory','farm','commercial','other'].includes(String(property_type).toLowerCase())?property_type.toLowerCase():'residential',address.trim(),(city||'Ahmedabad').trim(),(state||'Gujarat').trim(),cleanPincode,electricity_bill?Number(electricity_bill):null]);propertyId=created.insertId;}
    }
    const [[active]]=await connection.query("SELECT id FROM bookings WHERE property_id=? AND user_id=? AND status IN('pending','approved','assigned') LIMIT 1",[propertyId,effectiveUserId]);
    const [[prior]]=await connection.query("SELECT id FROM bookings WHERE property_id=? AND user_id=? AND status='completed' LIMIT 1",[propertyId,effectiveUserId]);
    const auditType=active?'duplicate_flagged':prior?'repeat_audit':'new_audit';
    const reviewStatus=active||prior?'pending_review':'not_required';
    const reviewReason=active?'Another active appointment exists for this phone and property. Manager review required.':prior?'This property has a completed audit. Manager review required.':null;

    const finalName = nameToValidate.trim();
    const finalPhone = cleanPhone;
    const finalEmail = customerEmail ? customerEmail.trim() : null;

    const [result] = await connection.query(
      `INSERT INTO bookings
        (user_id, user_name, user_phone, user_email, service, visit_date, visit_time, address, city, state, pincode, property_type, solar_requirement, electricity_bill, notes, status, property_id, audit_type, admin_review_status, admin_review_reason, is_duplicate_warning, audit_fee)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, 0)`,
      [
        effectiveUserId,
        finalName,
        finalPhone,
        finalEmail,
        service.trim(),
        visit_date,
        visit_time.trim().toUpperCase(),
        address.trim(),
        (city || 'Ahmedabad').trim(),
        (state || 'Gujarat').trim(),
        cleanPincode,
        property_type || 'Residential',
        solar_requirement || `${service} System`,
        electricity_bill ? parseFloat(electricity_bill) : null,
        notes || '',propertyId,auditType,reviewStatus,reviewReason,active?1:0
      ]
    );

    const bookingId = result.insertId;
    const bookingReference = `SV-BK-${new Date().getFullYear()}-${String(bookingId).padStart(5, '0')}`;
    try {
      await connection.query('UPDATE bookings SET booking_reference=? WHERE id=?', [bookingReference, bookingId]);
    } catch (_) {
      // Non-fatal if column not yet queried
    }
    await connection.commit();
    connection.release();
    connection=null;

    // Send confirmation email asynchronously (does not block response)
    const delivery=await notifyBookingCreated({
      bookingId,
      customer: { userId: effectiveUserId, name: finalName, phone: finalPhone, email: finalEmail },
      service: service.trim(),
      visitDate: visit_date,
      visitTime: visit_time,
      address: `${address.trim()}, ${(city || 'Ahmedabad').trim()}, ${(state || 'Gujarat').trim()} - ${cleanPincode}`,
      propertyType: property_type || 'Residential',
      assignedName: 'Field Team Dispatching'
    });

    res.json({
      success: true,
      bookingId,
      bookingReference,
      booking: {
        id: bookingId,
        reference: bookingReference,
        booking_reference: bookingReference,
        full_name: finalName,
        phone: finalPhone,
        email: finalEmail,
        service: service.trim(),
        visit_date,
        visit_time,
        address: address.trim(),
        city: (city || 'Ahmedabad').trim(),
        state: (state || 'Gujarat').trim(),
        pincode: cleanPincode,
        property_type: property_type || 'Residential',property_id:propertyId,audit_type:auditType,admin_review_status:reviewStatus
      },
      delivery,
      message: 'Booking received. View the status in your dashboard or track with your reference number.'
    });

  } catch (err) {
    if(connection)await connection.rollback();
    require('../services/logger').safeError('operation_failed', err);
    res.status(err.status||500).json({ error: err.status?err.message:'Failed to complete booking. Please try again.' });
  } finally {connection?.release();
  }
});

// ── PUT /api/bookings/:id/status ─────────────
// Update booking status (boss = any booking, employee = only their own assigned booking)
router.put('/:id/status', requireStaff, async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['pending','approved','assigned','completed','rejected'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  try {
    const user=req.session.user;
    const outcome=await db.transaction(async c=>{
      // Same lock as creation: reopening a rejected slot must not bypass its capacity rule.
      await c.query('SELECT id FROM booking_mutex WHERE id=1 FOR UPDATE');
      const [[booking]]=await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE',[req.params.id]);
      if(!booking)return {status:404,error:'Booking not found'};
      if(user.role==='employee'){
        const [[emp]]=await c.query('SELECT id FROM employees WHERE user_id=? AND active=1',[user.id]);
        if(!emp||booking.assigned_to!==emp.id)return {status:403,error:'You can only update your assigned bookings'};
        if(status!=='completed')return {status:403,error:'You can only update your assigned bookings'};
      }
      if(booking.status==='completed'&&status!=='completed')return {status:409,error:'Completed bookings cannot be changed'};
      if(booking.admin_review_status==='pending_review'&&status!=='rejected'&&status!=='pending')return {status:409,error:'Manager approval is required before this booking can move forward'};
      // Only valid forward/backward moves are allowed. An assigned booking can never
      // silently return to approved (that would drop the dispatch state without a trace).
      const allowedFrom={pending:['pending','approved','rejected'],approved:['approved','pending','rejected'],assigned:['assigned','completed','rejected'],rejected:['rejected','pending'],completed:['completed']};
      if(!(allowedFrom[booking.status]||[]).includes(status))return {status:409,error:`A ${booking.status} booking cannot be changed to ${status}`};
      if(status==='assigned'&&booking.status!=='assigned')return {status:409,error:'Use Assign Engineer to dispatch a booking'};
      if(status==='completed'){
        const [[visit]]=await c.query('SELECT status,reviewed_by,checkout_time,customer_acknowledged FROM field_visits WHERE booking_id=?',[booking.id]);
        if(!visit||visit.status!=='completed'||!visit.reviewed_by||!visit.checkout_time||!visit.customer_acknowledged)return {status:409,error:'The field visit must be completed and reviewed before the booking is completed'};
      }
      if(status!=='rejected'&&status!=='assigned'&&status!==booking.status){
        const [[collision]]=await c.query("SELECT id FROM bookings WHERE visit_date=? AND visit_time=? AND status<>'rejected' AND id<>? LIMIT 1",[booking.visit_date,booking.visit_time,booking.id]);
        if(collision)return {status:409,error:'This appointment slot is already reserved'};
      }
      await c.query('UPDATE bookings SET status=? WHERE id=?',[status,booking.id]);
      if(status==='rejected')await c.query("UPDATE field_visits SET status='cancelled' WHERE booking_id=? AND status<>'completed'",[booking.id]);
      await c.query('INSERT INTO operational_events(entity_type,entity_id,actor_id,event_type,details) VALUES(?,?,?,?,?)',['booking',booking.id,user.id,'status',JSON.stringify({from:booking.status,to:status})]);
      await c.query("INSERT INTO notifications(user_id,type,title,message) VALUES(?,'general','Visit update',?)",[booking.user_id,'Your visit #'+booking.id+' is now '+status+'.']);
      return {status:200};
    });
    if(outcome.status!==200)return res.status(outcome.status).json({error:outcome.error});
    res.json({ success: true, message: `Booking ${status}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update booking' });
  }
});

// ── PUT /api/bookings/:id/assign ─────────────
// Assign booking to employee (boss only)
router.put('/:id/assign', requireBoss, async (req, res) => {
  const { emp_id, emp_name } = req.body;
  try {
    const outcome=await db.transaction(async c=>{
      await c.query('SELECT id FROM booking_mutex WHERE id=1 FOR UPDATE');
      const employee=await require('../services/access').activeEmployee(emp_id,c);
      if(!employee)return {status:400,error:'Active employee required'};
      const [[booking]]=await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE',[req.params.id]);
      if(!booking)return {status:404,error:'Booking not found'};
      if(booking.admin_review_status==='pending_review'||booking.admin_review_status==='rejected'||['completed','rejected'].includes(booking.status))return {status:409,error:'Manager approval and an open booking are required before dispatch'};
      const [[collision]]=await c.query("SELECT id FROM bookings WHERE visit_date=? AND visit_time=? AND status<>'rejected' AND id<>? LIMIT 1",[booking.visit_date,booking.visit_time,booking.id]);
      if(collision)return {status:409,error:'This appointment slot is already reserved'};
      await c.query("UPDATE bookings SET assigned_to=?,assigned_name=?,status='assigned' WHERE id=?",[employee.id,employee.name,booking.id]);
      const [[existing]]=await c.query('SELECT * FROM field_visits WHERE booking_id=? FOR UPDATE',[booking.id]);
      if(existing){
        if(existing.checkin_time||!['assigned','accepted','cancelled','postponed'].includes(existing.status)){const error=new Error('A started visit cannot be reused or reassigned; create a reviewed follow-up booking');error.status=409;throw error;}
        await c.query("UPDATE field_visits SET emp_id=?,scheduled_date=?,scheduled_time=?,status='assigned' WHERE id=?",[employee.id,booking.visit_date,booking.visit_time,existing.id]);
      }else await c.query("INSERT INTO field_visits(booking_id,user_id,property_id,emp_id,scheduled_date,scheduled_time,status,visit_purpose,roof_condition,azimuth_degrees) VALUES(?,?,?,?,?,?,'assigned',?,NULL,NULL)",[booking.id,booking.user_id,booking.property_id||null,employee.id,booking.visit_date,booking.visit_time,booking.service+' site inspection']);
      await c.query('INSERT INTO operational_events(entity_type,entity_id,actor_id,event_type,details) VALUES(?,?,?,?,?)',['booking',booking.id,req.session.user.id,'assignment',JSON.stringify({employeeId:employee.id})]);
      return {status:200};
    });
    if(outcome.status!==200)return res.status(outcome.status).json({error:outcome.error});
    res.json({ success: true, message: 'Engineer assigned' });
  } catch (err) {
    res.status(err.status||500).json({ error:err.status?err.message:'Failed to assign booking' });
  }
});

// Manager review is serialized with slot reservation and dispatch; UI flags alone never authorize work.
router.put('/:id/review',requireBoss,async(req,res)=>{
 const {decision,reason,audit_fee,expected_status}=req.body;
 if(!['approve','approved_followup','reject'].includes(decision)||typeof reason!=='string'||!reason.trim()||reason.length>5000||audit_fee!==undefined&&(audit_fee===null||audit_fee===''||typeof audit_fee==='boolean'||!Number.isFinite(Number(audit_fee))||Number(audit_fee)<0||Number(audit_fee)>1000000))return res.status(400).json({error:'Valid decision, review reason and nonnegative fee required'});
 try{const outcome=await db.transaction(async c=>{
   await c.query('SELECT id FROM booking_mutex WHERE id=1 FOR UPDATE');
   const [[booking]]=await c.query('SELECT * FROM bookings WHERE id=? FOR UPDATE',[req.params.id]);
   if(!booking)return {status:404,error:'Booking not found'};
   if(booking.status==='completed'||expected_status!==undefined&&expected_status!==booking.status||booking.admin_review_status!=='pending_review')return {status:409,error:'Booking was already reviewed or changed. Refresh before review.'};
   const status=decision==='reject'?'rejected':'approved',reviewStatus=decision==='reject'?'rejected':'approved';
   if(status!=='rejected'){const [[occupied]]=await c.query("SELECT id FROM bookings WHERE visit_date=? AND visit_time=? AND status<>'rejected' AND id<>?",[booking.visit_date,booking.visit_time,booking.id]);if(occupied)return {status:409,error:'Appointment slot is no longer available'};}
   await c.query('UPDATE bookings SET status=?,audit_type=?,admin_review_status=?,admin_review_reason=?,admin_review_by=?,admin_review_at=NOW(),audit_fee=? WHERE id=?',[status,decision==='approved_followup'?'approved_followup':booking.audit_type,reviewStatus,reason.trim(),req.session.user.id,audit_fee===undefined?booking.audit_fee:Number(audit_fee),booking.id]);
   if(status==='rejected')await c.query("UPDATE field_visits SET status='cancelled' WHERE booking_id=? AND status<>'completed'",[booking.id]);
   await c.query('INSERT INTO operational_events(entity_type,entity_id,actor_id,event_type,details) VALUES(?,?,?,?,?)',['booking',booking.id,req.session.user.id,'manager_review',JSON.stringify({decision,reason:reason.trim(),audit_fee:audit_fee??booking.audit_fee})]);
   await c.query("INSERT INTO notifications(user_id,type,title,message) VALUES(?,'general','Appointment review',?)",[booking.user_id,'Your appointment #'+booking.id+' is '+status+'. '+reason.trim()]);
   return {status:200};
 });if(outcome.status!==200)return res.status(outcome.status).json({error:outcome.error});res.json({success:true,message:'Manager review recorded'});
 }catch(error){require('../services/logger').safeError('booking_review',error);res.status(500).json({error:'Unable to record manager review'});}
});

// ── GET /api/bookings/track/:ref ─────────────
// Public tracking for guests & customers with mandatory phone verification
router.get('/track/:ref', async (req, res) => {
  const ref = String(req.params.ref || '').trim();
  const phone = String(req.query.phone || '').replace(/\D/g, '').slice(-10);
  if (!phone || !/^[6-9]\d{9}$/.test(phone)) {
    return res.status(400).json({ error: 'Please enter the 10-digit mobile number associated with the booking' });
  }
  const idMatch = ref.match(/\d+$/);
  if (!idMatch) return res.status(404).json({ error: 'Invalid booking reference format' });
  const bookingId = parseInt(idMatch[0], 10);

  try {
    const [rows] = await db.query(
      `SELECT id, booking_reference, user_name, user_phone, service, visit_date, visit_time, address, city, state, pincode, status, assigned_name, audit_type, admin_review_status, created_at
       FROM bookings WHERE id = ? LIMIT 1`,
      [bookingId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Booking reference not found' });
    const b = rows[0];
    const bPhone = String(b.user_phone || '').replace(/\D/g, '').slice(-10);
    if (bPhone !== phone) {
      return res.status(404).json({ error: 'Booking reference not found or mobile number does not match' });
    }
    const year = new Date(b.created_at || Date.now()).getFullYear();
    const bookingRef = b.booking_reference || `SV-BK-${year}-${String(b.id).padStart(5, '0')}`;
    res.json({
      success: true,
      booking: {
        reference: bookingRef,
        id: b.id,
        name: b.user_name,
        service: b.service,
        visit_date: b.visit_date,
        visit_time: b.visit_time,
        address: `${b.address}, ${b.city} - ${b.pincode}`,
        status: b.status,
        audit_type: b.audit_type,
        admin_review_status: b.admin_review_status,
        assigned_engineer: b.assigned_name || 'Pending assignment',
        created_at: b.created_at
      }
    });
  } catch (err) {
    require('../services/logger').safeError('booking_track', err);
    res.status(500).json({ error: 'Failed to look up booking' });
  }
});

module.exports = router;
