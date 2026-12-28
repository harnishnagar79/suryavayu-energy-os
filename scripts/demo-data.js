// Demo/test data for SuryaVayu Energy OS.
// Every demo user has a phone starting with 90000 and an email ending in @demo.suryavayu.in.
// Every other demo row carries a DEMO marker (prefix DEMO- or [DEMO]) and is linked to a demo user.
// The seed clears only its own demo rows first, so it is safe to run more than once.
// The clear removes only demo rows and never changes or deletes a boss account or real data.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/db');

const DEMO_PHONE_PREFIX = '90000';
const DEMO_PHONE_LIKE = DEMO_PHONE_PREFIX + '%';
const DEMO_EMAIL_DOMAIN = 'demo.suryavayu.in';
const DEMO_EMAIL_LIKE = '%@' + DEMO_EMAIL_DOMAIN;
const DEMO_PASSWORD = 'DemoStaff-2026!';
const DEMO_CUSTOMER_PASSWORD = 'DemoCustomer-2026!';
const DEMO_PREFIX_LIKE = 'DEMO-%';
const DEMO_TEXT_LIKE = '[DEMO]%';
const DEMO_DEVICE_ID = 'DEMO-SOLAR-001';

const DEMO_STAFF = [
  { key: 'field1', name: 'Demo Vikram Patel', phone: '9000000001', email: 'demo.staff01@demo.suryavayu.in', designation: 'Field Engineer', department: 'Field Operations', city: 'Ahmedabad', salary: 42000 },
  { key: 'field2', name: 'Demo Rohan Desai', phone: '9000000002', email: 'demo.staff02@demo.suryavayu.in', designation: 'Senior Field Engineer', department: 'Field Operations', city: 'Surat', salary: 58000 },
  { key: 'installTech', name: 'Demo Imran Shaikh', phone: '9000000003', email: 'demo.staff03@demo.suryavayu.in', designation: 'Installation Technician', department: 'Installation', city: 'Vadodara', salary: 32000 },
  { key: 'electrician', name: 'Demo Suresh Solanki', phone: '9000000004', email: 'demo.staff04@demo.suryavayu.in', designation: 'Electrician', department: 'Installation', city: 'Rajkot', salary: 28000 },
  { key: 'salesExec', name: 'Demo Priya Mehta', phone: '9000000005', email: 'demo.staff05@demo.suryavayu.in', designation: 'Sales Executive', department: 'Sales', city: 'Ahmedabad', salary: 38000 },
  { key: 'salesMgr', name: 'Demo Nilesh Joshi', phone: '9000000006', email: 'demo.staff06@demo.suryavayu.in', designation: 'Sales Manager', department: 'Sales', city: 'Surat', salary: 72000 },
  { key: 'projectMgr', name: 'Demo Kavita Rao', phone: '9000000007', email: 'demo.staff07@demo.suryavayu.in', designation: 'Project Manager', department: 'Projects', city: 'Ahmedabad', salary: 85000 },
  { key: 'accountant', name: 'Demo Ramesh Shah', phone: '9000000008', email: 'demo.staff08@demo.suryavayu.in', designation: 'Accountant', department: 'Finance', city: 'Vadodara', salary: 48000 },
  { key: 'hr', name: 'Demo Anjali Verma', phone: '9000000009', email: 'demo.staff09@demo.suryavayu.in', designation: 'HR', department: 'Human Resources', city: 'Ahmedabad', salary: 45000 },
  { key: 'storeMgr', name: 'Demo Mahesh Prajapati', phone: '9000000010', email: 'demo.staff10@demo.suryavayu.in', designation: 'Store/Inventory Manager', department: 'Warehouse', city: 'Ahmedabad', salary: 36000 },
  { key: 'supportAgent', name: 'Demo Neha Gupta', phone: '9000000011', email: 'demo.staff11@demo.suryavayu.in', designation: 'Support Agent', department: 'Customer Support', city: 'Surat', salary: 30000 },
  { key: 'surveyEng', name: 'Demo Karan Chauhan', phone: '9000000012', email: 'demo.staff12@demo.suryavayu.in', designation: 'Survey Engineer', department: 'Field Operations', city: 'Rajkot', salary: 40000 },
  { key: 'serviceTech', name: 'Demo Arjun Sharma', phone: '9000000013', email: 'demo.staff13@demo.suryavayu.in', designation: 'Service Technician', department: 'Service', city: 'Vadodara', salary: 34000 }
];

const DEMO_CUSTOMERS = [
  { key: 'c1', name: 'Demo Rajesh Kumar', phone: '9000000021', email: 'demo.customer01@demo.suryavayu.in', state: 'Gujarat', city: 'Ahmedabad' },
  { key: 'c2', name: 'Demo Sunita Sharma', phone: '9000000022', email: 'demo.customer02@demo.suryavayu.in', state: 'Gujarat', city: 'Surat' },
  { key: 'c3', name: 'Demo Anand Patel', phone: '9000000023', email: 'demo.customer03@demo.suryavayu.in', state: 'Gujarat', city: 'Vadodara' },
  { key: 'c4', name: 'Demo Meera Deshmukh', phone: '9000000024', email: 'demo.customer04@demo.suryavayu.in', state: 'Maharashtra', city: 'Pune' }
];

const DEMO_PENDING_REQUEST = {
  name: 'Demo Pending Staff',
  phone: '9000000014',
  email: 'demo.pending@demo.suryavayu.in',
  city: 'Rajkot',
  requested_designation: 'Field Engineer'
};

function isoDate(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
}

function weekdayDate(offsetDays) {
  let d = new Date(Date.now() + offsetDays * 86400000);
  while ([0, 6].includes(d.getUTCDay())) d = new Date(d.getTime() + 86400000);
  return d.toISOString().slice(0, 10);
}

function ts(date, time = '10:30:00') {
  return date + ' ' + time;
}

async function insertRow(c, table, row) {
  const columns = Object.keys(row);
  const sql = 'INSERT INTO ' + table + ' (' + columns.join(', ') + ') VALUES (' + columns.map(() => '?').join(', ') + ')';
  const [result] = await c.query(sql, columns.map((column) => row[column]));
  return result ? result.insertId : null;
}

async function clearDemoRows(c) {
  const removed = {};
  const del = async (table, where, params) => {
    const [result] = await c.query('DELETE FROM ' + table + ' WHERE ' + where, params);
    const count = Number(result && result.affectedRows ? result.affectedRows : 0);
    if (count) removed[table] = (removed[table] || 0) + count;
  };
  const demoUsers = "SELECT id FROM users WHERE phone LIKE ? AND email LIKE ? AND role IN ('customer','employee')";
  const demoEmployees = 'SELECT id FROM employees WHERE phone LIKE ? AND email LIKE ?';
  const P = DEMO_PHONE_LIKE;
  const E = DEMO_EMAIL_LIKE;

  // Children first so foreign keys stay valid.
  await del('notifications', 'title LIKE ? AND user_id IN (' + demoUsers + ')', [DEMO_TEXT_LIKE, P, E]);
  await del('field_expenses',
    '(description LIKE ? AND emp_id IN (' + demoEmployees + ')) OR visit_id IN (SELECT id FROM field_visits WHERE booking_id IN (SELECT id FROM bookings WHERE booking_reference LIKE ?))',
    [DEMO_TEXT_LIKE, P, E, DEMO_PREFIX_LIKE]);
  await del('field_visits', 'booking_id IN (SELECT id FROM bookings WHERE booking_reference LIKE ?)', [DEMO_PREFIX_LIKE]);
  await del('bookings', 'booking_reference LIKE ? AND user_phone LIKE ?', [DEMO_PREFIX_LIKE, P]);
  await del('customer_notes', 'note_text LIKE ? AND customer_id IN (' + demoUsers + ')', [DEMO_TEXT_LIKE, P, E]);
  await del('performance_alerts', 'message LIKE ? AND solar_system_id IN (SELECT id FROM solar_systems WHERE customer_id IN (' + demoUsers + '))', [DEMO_TEXT_LIKE, P, E]);
  await del('support_tickets', 'ticket_ref LIKE ? AND phone LIKE ?', [DEMO_PREFIX_LIKE, P]);
  await del('service_requests', 'ticket_number LIKE ? AND user_phone LIKE ?', [DEMO_PREFIX_LIKE, P]);
  await del('subsidy_events', 'application_id IN (SELECT id FROM subsidy_applications WHERE application_no LIKE ? AND user_id IN (' + demoUsers + '))', [DEMO_PREFIX_LIKE, P, E]);
  await del('subsidy_applications', 'application_no LIKE ? AND consumer_no LIKE ? AND user_id IN (' + demoUsers + ')', [DEMO_PREFIX_LIKE, DEMO_PREFIX_LIKE, P, E]);
  await del('inventory_transactions', 'item_id IN (SELECT id FROM inventory_items WHERE sku LIKE ? AND item_name LIKE ?) OR project_id IN (SELECT id FROM projects WHERE project_code LIKE ?)', [DEMO_PREFIX_LIKE, DEMO_TEXT_LIKE, DEMO_PREFIX_LIKE]);
  await del('payments', 'project_id IN (SELECT id FROM projects WHERE project_code LIKE ?) AND transaction_ref LIKE ?', [DEMO_PREFIX_LIKE, DEMO_PREFIX_LIKE]);
  await del('project_milestones', 'project_id IN (SELECT id FROM projects WHERE project_code LIKE ?)', [DEMO_PREFIX_LIKE]);
  await del('projects', 'project_code LIKE ? AND customer_id IN (' + demoUsers + ')', [DEMO_PREFIX_LIKE, P, E]);
  await del('quotations', 'quotation_no LIKE ? AND customer_id IN (' + demoUsers + ')', [DEMO_PREFIX_LIKE, P, E]);
  await del('inventory_items', 'sku LIKE ? AND item_name LIKE ?', [DEMO_PREFIX_LIKE, DEMO_TEXT_LIKE]);
  await del('amc_contracts', 'plan_name LIKE ? AND customer_id IN (' + demoUsers + ')', [DEMO_TEXT_LIKE, P, E]);
  await del('maintenance_agreements', 'agreement_reference LIKE ? AND notes LIKE ?', [DEMO_PREFIX_LIKE, DEMO_TEXT_LIKE]);
  await del('solar_readings', "(solar_system_id IN (SELECT id FROM solar_systems WHERE customer_id IN (" + demoUsers + ")) AND source = 'manual') OR device_id = ?", [P, E, DEMO_DEVICE_ID]);
  await del('iot_telemetry_logs', 'device_id = ?', [DEMO_DEVICE_ID]);
  await del('iot_devices', "device_id = ? AND mode = 'simulation'", [DEMO_DEVICE_ID]);
  await del('solar_systems', 'customer_id IN (' + demoUsers + ')', [P, E]);
  await del('customer_engineer_assignments', 'customer_id IN (' + demoUsers + ') AND employee_id IN (' + demoEmployees + ')', [P, E, P, E]);
  await del('deals', 'title LIKE ? AND customer_id IN (' + demoUsers + ')', [DEMO_TEXT_LIKE, P, E]);
  await del('leads', 'phone LIKE ? AND email LIKE ? AND name LIKE ?', [P, E, 'Demo %']);
  await del('customer_properties', 'property_name LIKE ? AND user_id IN (' + demoUsers + ')', [DEMO_TEXT_LIKE, P, E]);
  await del('tasks', 'title LIKE ? AND emp_id IN (' + demoEmployees + ')', [DEMO_TEXT_LIKE, P, E]);
  await del('staff_access_requests', 'phone LIKE ? AND email LIKE ?', [P, E]);
  await del('employees', 'phone LIKE ? AND email LIKE ?', [P, E]);
  // The boss role is excluded here, so a real boss account is never removed.
  await del('users', "phone LIKE ? AND email LIKE ? AND role IN ('customer','employee')", [P, E]);
  return removed;
}

async function clearDemoData() {
  return db.transaction(async (c) => {
    const removed = await clearDemoRows(c);
    return { removed, totalRemoved: Object.values(removed).reduce((sum, n) => sum + n, 0) };
  });
}

async function seedDemoData() {
  const staffHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const customerHash = await bcrypt.hash(DEMO_CUSTOMER_PASSWORD, 12);

  return db.transaction(async (c) => {
    const [[boss]] = await c.query("SELECT id, name FROM users WHERE role = 'boss' ORDER BY id LIMIT 1");
    if (!boss) throw new Error('No boss account found. Sign in as boss once, then run the demo seed again.');

    const removed = await clearDemoRows(c);

    // Refuse to continue if a real account already uses one of the reserved demo phone numbers.
    for (const staff of DEMO_STAFF) {
      const [[existing]] = await c.query('SELECT id FROM users WHERE phone = ? LIMIT 1', [staff.phone]);
      if (existing) throw new Error('Phone ' + staff.phone + ' belongs to an existing non-demo account. Demo data was not loaded.');
    }
    for (const customer of DEMO_CUSTOMERS) {
      const [[existing]] = await c.query('SELECT id FROM users WHERE phone = ? LIMIT 1', [customer.phone]);
      if (existing) throw new Error('Phone ' + customer.phone + ' belongs to an existing non-demo account. Demo data was not loaded.');
    }
    const [[existingRequest]] = await c.query('SELECT id FROM staff_access_requests WHERE phone = ? LIMIT 1', [DEMO_PENDING_REQUEST.phone]);
    if (existingRequest) throw new Error('Phone ' + DEMO_PENDING_REQUEST.phone + ' already has a non-demo staff access request. Demo data was not loaded.');

    const counts = {};
    const ins = async (table, row) => {
      const id = await insertRow(c, table, row);
      counts[table] = (counts[table] || 0) + 1;
      return id;
    };

    // ── Staff of all types (employee users + employee records) ──
    const staff = {};
    for (const s of DEMO_STAFF) {
      const userId = await ins('users', {
        name: s.name, phone: s.phone, email: s.email, role: 'employee', password: staffHash, state: 'Gujarat', auth_version: 1
      });
      const empId = await ins('employees', {
        user_id: userId, name: s.name, phone: s.phone, email: s.email, department: s.department, designation: s.designation,
        city: s.city, salary: s.salary, sal_paid: 0, active: 1, must_change_password: 0
      });
      staff[s.key] = { userId, empId, name: s.name, phone: s.phone, designation: s.designation, department: s.department, city: s.city };
    }

    // ── One pending staff access request for the approval screen ──
    await ins('staff_access_requests', {
      name: DEMO_PENDING_REQUEST.name, phone: DEMO_PENDING_REQUEST.phone, email: DEMO_PENDING_REQUEST.email,
      city: DEMO_PENDING_REQUEST.city, password_hash: staffHash, requested_designation: DEMO_PENDING_REQUEST.requested_designation, status: 'pending'
    });

    // ── Customers (customer users) ──
    const customers = {};
    for (const cust of DEMO_CUSTOMERS) {
      const userId = await ins('users', {
        name: cust.name, phone: cust.phone, email: cust.email, role: 'customer', password: customerHash, state: cust.state, auth_version: 1
      });
      customers[cust.key] = { userId, name: cust.name, phone: cust.phone, email: cust.email, state: cust.state, city: cust.city };
    }
    const c1 = customers.c1, c2 = customers.c2, c3 = customers.c3, c4 = customers.c4;

    // ── Customer properties ──
    const props = {
      p1: await ins('customer_properties', {
        user_id: c1.userId, property_name: '[DEMO] Shanti Niketan Villa', property_type: 'residential',
        address: 'Plot 42, Demo Sunrise Enclave, Bodakdev', city: 'Ahmedabad', state: 'Gujarat', pincode: '380054',
        roof_area_sqft: 1800, monthly_bill: 3500, consumer_no: 'DEMO-UGVCL-1001', discom: 'UGVCL'
      }),
      p2: await ins('customer_properties', {
        user_id: c2.userId, property_name: '[DEMO] Sharma Family Residence', property_type: 'residential',
        address: 'B-12, Demo Green Park Avenue, Vesu', city: 'Surat', state: 'Gujarat', pincode: '395007',
        roof_area_sqft: 1200, monthly_bill: 4200, consumer_no: 'DEMO-DGVCL-1002', discom: 'DGVCL'
      }),
      p3: await ins('customer_properties', {
        user_id: c3.userId, property_name: '[DEMO] Patel Industrial Workshop', property_type: 'factory',
        address: 'Shed 18, Demo GIDC Makarpura', city: 'Vadodara', state: 'Gujarat', pincode: '390010',
        roof_area_sqft: 6000, monthly_bill: 14500, consumer_no: 'DEMO-MGVCL-1003', discom: 'MGVCL'
      }),
      p4: await ins('customer_properties', {
        user_id: c4.userId, property_name: '[DEMO] Deshmukh Bungalow', property_type: 'residential',
        address: 'Flat 402, Demo Green Meadows, Kothrud', city: 'Pune', state: 'Maharashtra', pincode: '411038',
        roof_area_sqft: 1500, monthly_bill: 5100, consumer_no: 'DEMO-MSEDCL-1004', discom: 'MSEDCL'
      })
    };

    // ── Engineer assignments so demo staff can see demo customers ──
    for (const [empKey, cust] of [['field1', c1], ['field1', c2], ['field2', c3], ['surveyEng', c4]]) {
      await ins('customer_engineer_assignments', {
        customer_id: cust.userId, employee_id: staff[empKey].empId, assigned_by: boss.id, status: 'active'
      });
    }

    // ── Leads in every status ──
    const leadDefs = [
      { key: 'l1', name: 'Demo Lead Rakesh', phone: '9000000041', email: 'demo.lead01@demo.suryavayu.in', state: 'Gujarat', status: 'new' },
      { key: 'l2', name: 'Demo Lead Pooja', phone: '9000000042', email: 'demo.lead02@demo.suryavayu.in', state: 'Gujarat', status: 'contacted' },
      { key: 'l3', name: 'Demo Lead Hiren', phone: '9000000043', email: 'demo.lead03@demo.suryavayu.in', state: 'Gujarat', status: 'scheduled' },
      { key: 'l4', name: 'Demo Lead Sneha', phone: '9000000044', email: 'demo.lead04@demo.suryavayu.in', state: 'Maharashtra', status: 'completed' },
      { key: 'l5', name: 'Demo Lead Kirit', phone: '9000000045', email: 'demo.lead05@demo.suryavayu.in', state: 'Gujarat', status: 'rejected' }
    ];
    const leads = {};
    for (const lead of leadDefs) {
      leads[lead.key] = await ins('leads', {
        name: lead.name, phone: lead.phone, email: lead.email, state: lead.state, status: lead.status
      });
    }

    // ── Deals in every pipeline stage ──
    const dealDefs = [
      { lead: 'l1', customer: c4, title: '[DEMO] 4 kW Hybrid Rooftop - Deshmukh', deal_value: 320000, proposed_kw: 4, stage: 'lead_captured', rep: 'salesExec', followup: isoDate(3), notes: '[DEMO] New enquiry from demo website form.' },
      { lead: 'l2', customer: c3, title: '[DEMO] 15 kW Factory Rooftop - Patel', deal_value: 750000, proposed_kw: 15, stage: 'site_audit_scheduled', rep: 'salesExec', followup: isoDate(5), notes: '[DEMO] Survey scheduled with demo survey engineer.' },
      { lead: 'l3', customer: c2, title: '[DEMO] 3 kW Residential Rooftop - Sharma', deal_value: 185000, proposed_kw: 3, stage: 'site_audit_completed', rep: 'salesExec', followup: isoDate(4), notes: '[DEMO] Sample roof audit completed.' },
      { lead: 'l4', customer: c3, title: '[DEMO] 10 kW Warehouse Rooftop - Patel', deal_value: 520000, proposed_kw: 10, stage: 'proposal_sent', rep: 'salesMgr', followup: isoDate(6), notes: '[DEMO] Sample proposal sent for review.' },
      { lead: 'l2', customer: c2, title: '[DEMO] 2 kW Rooftop Upgrade - Sharma', deal_value: 130000, proposed_kw: 2, stage: 'negotiation', rep: 'salesMgr', followup: isoDate(2), notes: '[DEMO] Commercial terms under discussion.' },
      { lead: 'l3', customer: c1, title: '[DEMO] 5 kW On-Grid Rooftop - Kumar', deal_value: 300000, proposed_kw: 5, stage: 'closed_won', rep: 'salesExec', followup: null, notes: '[DEMO] Sample deal won and moved to project.' },
      { lead: 'l5', customer: c4, title: '[DEMO] 5 kW Rooftop - Deshmukh', deal_value: 290000, proposed_kw: 5, stage: 'closed_lost', rep: 'salesExec', followup: null, loss_reason: '[DEMO] Customer chose a competing sample quote.', notes: '[DEMO] Closed lost for demonstration.' }
    ];
    for (const deal of dealDefs) {
      await ins('deals', {
        lead_id: leads[deal.lead], customer_id: deal.customer.userId, title: deal.title, deal_value: deal.deal_value,
        proposed_kw: deal.proposed_kw, stage: deal.stage, assigned_rep_id: staff[deal.rep].empId,
        loss_reason: deal.loss_reason || null, next_followup_date: deal.followup, notes: deal.notes
      });
    }

    // ── Bookings across statuses (with field visits and expenses) ──
    const b1Date = isoDate(-45), b2Date = weekdayDate(2), b3Date = weekdayDate(3), b4Date = weekdayDate(5), b5Date = weekdayDate(8);
    const b1 = await ins('bookings', {
      booking_reference: 'DEMO-BK-001', user_id: c1.userId, user_name: c1.name, user_phone: c1.phone, user_email: c1.email,
      service: 'Solar Rooftop 5 kW', visit_date: b1Date, visit_time: '10:00 AM',
      address: 'Plot 42, Demo Sunrise Enclave, Bodakdev', city: 'Ahmedabad', state: 'Gujarat', pincode: '380054',
      property_type: 'Residential', solar_requirement: '5 kW Grid-Tie', electricity_bill: 3500,
      notes: '[DEMO] Completed sample audit.', status: 'completed', assigned_to: staff.field1.empId, assigned_name: staff.field1.name,
      property_id: props.p1, audit_type: 'new_audit', admin_review_status: 'not_required', audit_fee: 0, is_duplicate_warning: 0
    });
    const b2 = await ins('bookings', {
      booking_reference: 'DEMO-BK-002', user_id: c2.userId, user_name: c2.name, user_phone: c2.phone, user_email: c2.email,
      service: 'Solar Rooftop 3 kW', visit_date: b2Date, visit_time: '11:00 AM',
      address: 'B-12, Demo Green Park Avenue, Vesu', city: 'Surat', state: 'Gujarat', pincode: '395007',
      property_type: 'Residential', solar_requirement: '3 kW Mono PERC', electricity_bill: 4200,
      notes: '[DEMO] Assigned sample booking with an upcoming visit.', status: 'assigned', assigned_to: staff.field2.empId, assigned_name: staff.field2.name,
      property_id: props.p2, audit_type: 'new_audit', admin_review_status: 'not_required', audit_fee: 0, is_duplicate_warning: 0
    });
    const b3 = await ins('bookings', {
      booking_reference: 'DEMO-BK-003', user_id: c3.userId, user_name: c3.name, user_phone: c3.phone, user_email: c3.email,
      service: 'Commercial Solar 15 kW', visit_date: b3Date, visit_time: '02:00 PM',
      address: 'Shed 18, Demo GIDC Makarpura', city: 'Vadodara', state: 'Gujarat', pincode: '390010',
      property_type: 'Commercial', solar_requirement: '15 kW Industrial Solar', electricity_bill: 14500,
      notes: '[DEMO] Approved sample booking, ready for dispatch.', status: 'approved',
      property_id: props.p3, audit_type: 'new_audit', admin_review_status: 'not_required', audit_fee: 0, is_duplicate_warning: 0
    });
    const b4 = await ins('bookings', {
      booking_reference: 'DEMO-BK-004', user_id: c4.userId, user_name: c4.name, user_phone: c4.phone, user_email: c4.email,
      service: 'Hybrid Solar + Battery 4 kW', visit_date: b4Date, visit_time: '03:00 PM',
      address: 'Flat 402, Demo Green Meadows, Kothrud', city: 'Pune', state: 'Maharashtra', pincode: '411038',
      property_type: 'Residential', solar_requirement: '4 kW Hybrid', electricity_bill: 5100,
      notes: '[DEMO] Sample duplicate booking that needs manager review.', status: 'pending',
      property_id: props.p4, audit_type: 'duplicate_flagged', admin_review_status: 'pending_review',
      admin_review_reason: '[DEMO] Sample duplicate review case.', audit_fee: 0, is_duplicate_warning: 1
    });
    await ins('bookings', {
      booking_reference: 'DEMO-BK-005', user_id: c4.userId, user_name: c4.name, user_phone: c4.phone, user_email: c4.email,
      service: 'Solar Water Heater Survey', visit_date: b5Date, visit_time: '04:00 PM',
      address: 'Flat 402, Demo Green Meadows, Kothrud', city: 'Pune', state: 'Maharashtra', pincode: '411038',
      property_type: 'Residential', solar_requirement: 'Solar Water Heater', electricity_bill: 5100,
      notes: '[DEMO] Rejected sample booking.', status: 'rejected',
      property_id: props.p4, audit_type: 'new_audit', admin_review_status: 'rejected',
      admin_review_reason: '[DEMO] Sample rejected booking.', admin_review_by: boss.id, admin_review_at: ts(isoDate(-1), '12:00:00'),
      audit_fee: 0, is_duplicate_warning: 0
    });

    const visit1 = await ins('field_visits', {
      booking_id: b1, user_id: c1.userId, property_id: props.p1, emp_id: staff.field1.empId,
      scheduled_date: b1Date, scheduled_time: '10:00 AM', status: 'completed',
      checkin_time: ts(b1Date, '10:05:00'), checkout_time: ts(b1Date, '11:30:00'),
      visit_purpose: '[DEMO] Solar feasibility and roof audit', roof_type: 'Reinforced Concrete (RCC)', roof_condition: 'good',
      shading_analysis: '[DEMO] No major shading observed on the sample roof.', azimuth_degrees: 180, structural_capacity_kw: 6.5,
      required_materials: '[DEMO] 10 x 550W panels, 5 kW inverter, galvanized structure',
      safety_hazards: '[DEMO] Standard rooftop edge protection needed.',
      customer_notes: '[DEMO] Customer agreed to proceed with the sample quotation.',
      followup_recommendation: '[DEMO] Proceed to quotation and DISCOM application.',
      customer_acknowledged: 1, reviewed_by: boss.id, reviewed_at: ts(b1Date, '14:00:00'), review_notes: '[DEMO] Sample report approved.'
    });
    const visit2 = await ins('field_visits', {
      booking_id: b2, user_id: c2.userId, property_id: props.p2, emp_id: staff.field2.empId,
      scheduled_date: b2Date, scheduled_time: '11:00 AM', status: 'assigned',
      visit_purpose: '[DEMO] Site inspection for 3 kW rooftop system', customer_acknowledged: 0
    });
    await ins('field_expenses', {
      visit_id: visit1, emp_id: staff.field1.empId, category: 'fuel', amount: 450, distance_km: 22,
      description: '[DEMO] Fuel for sample site visit', status: 'approved', review_notes: '[DEMO] Approved sample claim.',
      approved_by: boss.id, approved_at: ts(b1Date, '15:00:00')
    });
    await ins('field_expenses', {
      visit_id: visit1, emp_id: staff.field1.empId, category: 'food', amount: 180, distance_km: 0,
      description: '[DEMO] Meal during sample site visit', status: 'rejected', review_notes: '[DEMO] Sample rejected claim.',
      approved_by: boss.id, approved_at: ts(b1Date, '15:05:00')
    });
    await ins('field_expenses', {
      visit_id: visit2, emp_id: staff.field2.empId, category: 'travel_km', amount: 320, distance_km: 35,
      description: '[DEMO] Travel for scheduled sample survey', status: 'pending'
    });

    // ── Solar systems and manual daily readings (never IoT rows) ──
    const ss1 = await ins('solar_systems', {
      customer_id: c1.userId, capacity_kw: 5.0, install_date: isoDate(-180), expected_daily_kwh: 22.5, status: 'active'
    });
    const ss2 = await ins('solar_systems', {
      customer_id: c2.userId, capacity_kw: 3.0, install_date: isoDate(-90), expected_daily_kwh: 13.5, status: 'active'
    });
    const c1Prod = [22.4, 21.8, 22.9, 22.1, 21.6, 22.6, 22.0];
    const c1Cons = [18.2, 17.6, 19.1, 18.4, 17.9, 18.8, 18.0];
    const c2Prod = [13.1, 12.9, 13.4, 13.0, 12.7, 13.2, 13.3];
    const c2Cons = [11.5, 11.8, 11.2, 11.6, 11.9, 11.4, 11.7];
    for (let i = 1; i <= 7; i++) {
      await ins('solar_readings', {
        solar_system_id: ss1, reading_date: isoDate(-i), production_kwh: c1Prod[i - 1], consumption_kwh: c1Cons[i - 1],
        source: 'manual', recorded_by: boss.id
      });
    }
    for (let i = 1; i <= 7; i++) {
      await ins('solar_readings', {
        solar_system_id: ss2, reading_date: isoDate(-i), production_kwh: c2Prod[i - 1], consumption_kwh: c2Cons[i - 1],
        source: 'manual', recorded_by: boss.id
      });
    }
    const alert1 = await ins('performance_alerts', {
      solar_system_id: ss1, performance_pct: 78.5, threshold_pct: 80, window_days: 5,
      message: '[DEMO] Sample alert: output is below the demo baseline. This is sample data, not a real fault.', status: 'open'
    });

    // ── One demo-mode IoT device. It writes no solar_readings and no telemetry logs. ──
    await ins('iot_devices', {
      device_id: DEMO_DEVICE_ID, device_name: '[DEMO] Rooftop Demo Monitor', device_key: 'REDACTED',
      device_key_hash: crypto.createHash('sha256').update('DEMO-DEVICE-TOKEN-DISABLED').digest('hex'),
      solar_system_id: ss1, customer_id: c1.userId, label: '[DEMO] Rooftop Demo Monitor',
      mode: 'simulation', status: 'offline', capacity_kw: 5.0,
      voltage: 0, current_amps: 0, power_kw: 0, energy_today_kwh: 0, energy_total_kwh: 0,
      grid_import_kw: 0, grid_export_kw: 0, battery_soc: 0, panel_temp: 0, inverter_temp: 0,
      health: 'offline', connection_status: 'disconnected'
    });

    // ── Quotations with line items ──
    const q1 = await ins('quotations', {
      quotation_no: 'DEMO-QT-001', customer_id: c1.userId, property_id: props.p1, booking_id: b1,
      system_size_kw: 5.0, panel_type: '[DEMO] Mono PERC Half-Cut 550W (DCR Approved)', panel_count: 10,
      inverter_spec: '[DEMO] 5 kW Grid-Tied String Inverter (IP65)',
      structure_type: '[DEMO] Hot-Dip Galvanized Elevated Structure (1.5m)',
      gross_amount: 300000, subsidy_amount: 78000, net_payable: 222000,
      estimated_annual_units_kwh: 7300, estimated_annual_savings: 51100, payback_years: 4.3,
      status: 'accepted', valid_until: isoDate(15), notes: '[DEMO] Sample accepted quotation.'
    });
    const q2 = await ins('quotations', {
      quotation_no: 'DEMO-QT-002', customer_id: c2.userId, property_id: props.p2, booking_id: b2,
      system_size_kw: 3.0, panel_type: '[DEMO] Mono PERC Half-Cut 550W (DCR Approved)', panel_count: 6,
      inverter_spec: '[DEMO] 3 kW Grid-Tied String Inverter (IP65)',
      structure_type: '[DEMO] Hot-Dip Galvanized Elevated Structure (1.5m)',
      gross_amount: 195000, subsidy_amount: 78000, net_payable: 117000,
      estimated_annual_units_kwh: 4380, estimated_annual_savings: 30660, payback_years: 3.8,
      status: 'sent', valid_until: isoDate(10), notes: '[DEMO] Sample quotation sent to customer.'
    });
    const q3 = await ins('quotations', {
      quotation_no: 'DEMO-QT-003', customer_id: c3.userId, property_id: props.p3, booking_id: b3,
      system_size_kw: 15.0, panel_type: '[DEMO] Mono PERC Half-Cut 550W', panel_count: 28,
      inverter_spec: '[DEMO] 15 kW Three-Phase String Inverter',
      structure_type: '[DEMO] Industrial Galvanized Mounting Structure',
      gross_amount: 780000, subsidy_amount: 0, net_payable: 780000,
      estimated_annual_units_kwh: 21900, estimated_annual_savings: 153300, payback_years: 5.1,
      status: 'draft', valid_until: isoDate(20), notes: '[DEMO] Sample commercial draft quotation.'
    });
    await ins('quotations', {
      quotation_no: 'DEMO-QT-004', customer_id: c4.userId, property_id: props.p4, booking_id: b4,
      system_size_kw: 4.0, panel_type: '[DEMO] Mono PERC Half-Cut 550W (DCR Approved)', panel_count: 8,
      inverter_spec: '[DEMO] 4 kW Hybrid Inverter with Battery Input',
      structure_type: '[DEMO] Elevated Galvanized Structure (1.5m)',
      gross_amount: 330000, subsidy_amount: 78000, net_payable: 252000,
      estimated_annual_units_kwh: 5840, estimated_annual_savings: 40880, payback_years: 6.2,
      status: 'rejected', valid_until: isoDate(-2), notes: '[DEMO] Sample rejected quotation.'
    });

    // ── Projects with milestones ──
    const prj1 = await ins('projects', {
      project_code: 'DEMO-PRJ-001', customer_id: c1.userId, property_id: props.p1, quotation_id: q1,
      system_size_kw: 5.0, project_manager_id: staff.projectMgr.empId, status: 'commissioned', progress_pct: 100,
      start_date: isoDate(-120), target_completion_date: isoDate(-60), actual_completion_date: isoDate(-58),
      notes: '[DEMO] Sample completed project.'
    });
    const prj2 = await ins('projects', {
      project_code: 'DEMO-PRJ-002', customer_id: c2.userId, property_id: props.p2, quotation_id: q2,
      system_size_kw: 3.0, project_manager_id: staff.projectMgr.empId, status: 'electrical_install', progress_pct: 65,
      start_date: isoDate(-30), target_completion_date: isoDate(20),
      notes: '[DEMO] Sample project in electrical installation.'
    });
    const prj3 = await ins('projects', {
      project_code: 'DEMO-PRJ-003', customer_id: c3.userId, property_id: props.p3, quotation_id: q3,
      system_size_kw: 15.0, project_manager_id: staff.projectMgr.empId, status: 'planning', progress_pct: 10,
      start_date: isoDate(-5), target_completion_date: isoDate(75),
      notes: '[DEMO] Sample project in planning.'
    });
    const milestones = [
      'Site survey and feasibility', 'Design and engineering', 'DISCOM application and approval',
      'Material procurement and dispatch', 'Structure and civil work', 'Electrical installation and wiring',
      'Quality inspection and testing', 'Net metering and commissioning'
    ];
    const addMilestones = async (projectId, states, targets) => {
      for (let i = 0; i < milestones.length; i++) {
        const status = states[i];
        await ins('project_milestones', {
          project_id: projectId, milestone_order: i + 1, milestone_name: '[DEMO] ' + milestones[i], status,
          target_date: targets[i], completed_at: status === 'completed' ? ts(targets[i], '17:00:00') : null,
          notes: '[DEMO] Sample milestone.', verified_by: status === 'completed' ? staff.projectMgr.name : null
        });
      }
    };
    await addMilestones(prj1, Array(8).fill('completed'), [-115, -105, -95, -85, -75, -68, -62, -60].map(isoDate));
    await addMilestones(prj2, ['completed', 'completed', 'completed', 'completed', 'completed', 'in_progress', 'pending', 'pending'], [-27, -22, -15, -8, -2, 8, 15, 20].map(isoDate));
    await addMilestones(prj3, ['in_progress', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending'], [3, 15, 25, 35, 45, 55, 65, 75].map(isoDate));

    // ── Inventory items and stock movements ──
    const items = {};
    const itemDefs = [
      { key: 'panel', sku: 'DEMO-INV-001', item_name: '[DEMO] 550W Mono PERC DCR Panel', category: 'solar_module', brand: 'DemoSun', specification: '550 Wp, 12-year product warranty', stock_qty: 85, min_threshold_qty: 20, unit: 'Nos', unit_cost: 14500 },
      { key: 'inverter', sku: 'DEMO-INV-002', item_name: '[DEMO] 5 kW Grid-Tie String Inverter', category: 'inverter', brand: 'DemoVolt', specification: '5 kW, IP65, single phase', stock_qty: 13, min_threshold_qty: 5, unit: 'Nos', unit_cost: 42000 },
      { key: 'structure', sku: 'DEMO-INV-003', item_name: '[DEMO] GI Mounting Structure Set', category: 'structure_gi', brand: 'DemoSteel', specification: 'Hot-dip galvanized, 5 kW rooftop set', stock_qty: 19, min_threshold_qty: 10, unit: 'Set', unit_cost: 18500 },
      { key: 'cable', sku: 'DEMO-INV-004', item_name: '[DEMO] 4 sq mm DC Solar Cable (100 m)', category: 'solar_cable', brand: 'DemoCable', specification: '100 m roll, UV resistant', stock_qty: 16, min_threshold_qty: 10, unit: 'Roll', unit_cost: 7800 },
      { key: 'switchgear', sku: 'DEMO-INV-005', item_name: '[DEMO] 5 kW AC/DC Distribution Box', category: 'switchgear_box', brand: 'DemoSwitch', specification: 'IP65 box with SPD and MCB', stock_qty: 17, min_threshold_qty: 5, unit: 'Nos', unit_cost: 9500 },
      { key: 'earthing', sku: 'DEMO-INV-006', item_name: '[DEMO] Chemical Earthing Kit', category: 'earthing_kit', brand: 'DemoEarth', specification: 'Complete kit with backfill compound', stock_qty: 30, min_threshold_qty: 10, unit: 'Set', unit_cost: 3200 }
    ];
    for (const item of itemDefs) {
      const { key, ...row } = item;
      items[key] = await ins('inventory_items', { ...row, warehouse_location: '[DEMO] Central Store, Ahmedabad' });
    }
    const stockMoves = [
      ['panel', 100, 'stock_in', null, '[DEMO] Opening demo stock'],
      ['inverter', 15, 'stock_in', null, '[DEMO] Opening demo stock'],
      ['structure', 20, 'stock_in', null, '[DEMO] Opening demo stock'],
      ['cable', 20, 'stock_in', null, '[DEMO] Opening demo stock'],
      ['switchgear', 18, 'stock_in', null, '[DEMO] Opening demo stock'],
      ['earthing', 30, 'stock_in', null, '[DEMO] Opening demo stock'],
      ['panel', 10, 'allocated_to_project', prj1, '[DEMO] Allocated to DEMO-PRJ-001'],
      ['inverter', 1, 'allocated_to_project', prj1, '[DEMO] Allocated to DEMO-PRJ-001'],
      ['structure', 1, 'allocated_to_project', prj1, '[DEMO] Allocated to DEMO-PRJ-001'],
      ['cable', 4, 'consumed', prj1, '[DEMO] Consumed at DEMO-PRJ-001'],
      ['panel', 1, 'returned', prj1, '[DEMO] One unused panel returned'],
      ['panel', 6, 'allocated_to_project', prj2, '[DEMO] Allocated to DEMO-PRJ-002'],
      ['inverter', 1, 'allocated_to_project', prj2, '[DEMO] Allocated to DEMO-PRJ-002'],
      ['switchgear', 1, 'allocated_to_project', prj2, '[DEMO] Allocated to DEMO-PRJ-002']
    ];
    for (const [itemKey, qty, txType, projectId, notes] of stockMoves) {
      await ins('inventory_transactions', {
        item_id: items[itemKey], project_id: projectId, tx_type: txType, qty, notes, created_by: boss.id
      });
    }

    // ── Payments (paid and pending) ──
    const paymentDefs = [
      [prj1, c1, 'advance_token', 66000, 'upi', 'DEMO-UTR-0001', 'DEMO-RCPT-001', isoDate(-118), 'verified', '[DEMO] Advance received for sample project.'],
      [prj1, c1, 'material_dispatch', 66000, 'neft', 'DEMO-UTR-0002', 'DEMO-RCPT-002', isoDate(-80), 'verified', '[DEMO] Material payment received for sample project.'],
      [prj1, c1, 'installation_complete', 45000, 'upi', 'DEMO-UTR-0003', 'DEMO-RCPT-003', isoDate(-55), 'received', '[DEMO] Installation payment received for sample project.'],
      [prj1, c1, 'net_metering_commissioning', 45000, 'rtgs', 'DEMO-UTR-0004', null, null, 'pending', '[DEMO] Final payment pending for sample project.'],
      [prj2, c2, 'advance_token', 39000, 'upi', 'DEMO-UTR-0005', 'DEMO-RCPT-004', isoDate(-30), 'verified', '[DEMO] Advance received for sample project.'],
      [prj2, c2, 'material_dispatch', 39000, 'neft', 'DEMO-UTR-0006', 'DEMO-RCPT-005', isoDate(-12), 'received', '[DEMO] Material payment received for sample project.'],
      [prj2, c2, 'installation_complete', 19500, 'upi', 'DEMO-UTR-0007', null, null, 'pending', '[DEMO] Installation payment pending for sample project.'],
      [prj2, c2, 'net_metering_commissioning', 19500, 'upi', 'DEMO-UTR-0008', null, null, 'pending', '[DEMO] Final payment pending for sample project.']
    ];
    for (const [projectId, customer, milestone, amount, mode, ref, receipt, payDate, status, notes] of paymentDefs) {
      await ins('payments', {
        project_id: projectId, customer_id: customer.userId, milestone_name: milestone, amount, payment_mode: mode,
        transaction_ref: ref, payment_date: payDate, status, receipt_no: receipt,
        verified_by: ['verified', 'received'].includes(status) ? boss.id : null, notes
      });
    }

    // ── AMC contracts and one maintenance agreement record ──
    await ins('amc_contracts', {
      customer_id: c1.userId, solar_system_id: ss1, plan_name: '[DEMO] Gold Shield Comprehensive',
      start_date: isoDate(-30), end_date: isoDate(335), annual_fee: 4999, visits_per_year: 4,
      visits_completed: 1, next_scheduled_visit: isoDate(60), status: 'active'
    });
    await ins('amc_contracts', {
      customer_id: c2.userId, solar_system_id: ss2, plan_name: '[DEMO] Silver Care Basic',
      start_date: isoDate(-20), end_date: isoDate(345), annual_fee: 2999, visits_per_year: 2,
      visits_completed: 0, next_scheduled_visit: isoDate(90), status: 'active'
    });
    await ins('amc_contracts', {
      customer_id: c4.userId, solar_system_id: null, plan_name: '[DEMO] Basic Care (Expired Sample)',
      start_date: isoDate(-400), end_date: isoDate(-35), annual_fee: 2999, visits_per_year: 2,
      visits_completed: 2, next_scheduled_visit: null, status: 'expired'
    });
    await ins('maintenance_agreements', {
      company_id: 1, agreement_reference: 'DEMO-MA-001', starts_on: isoDate(-60), ends_on: isoDate(305),
      support_hours: '[DEMO] Mon-Sat 9 AM to 6 PM', response_target: '[DEMO] 24 hours',
      notes: '[DEMO] Sample maintenance agreement for demonstration only.'
    });

    // ── Service requests, support tickets, subsidy records, notifications, notes, tasks ──
    const serviceDefs = [
      ['DEMO-SR-001', c1, 'Inverter Issue', 'Inverter Issue', 'high', '[DEMO] Inverter shows error code E04 during afternoon peak generation.', 'Plot 42, Demo Sunrise Enclave, Bodakdev, Ahmedabad', weekdayDate(2), '10:00 AM', 'in_progress', staff.serviceTech],
      ['DEMO-SR-002', c2, 'Panel Cleaning', 'Panel Cleaning', 'medium', '[DEMO] Scheduled sample panel cleaning with demineralized water.', 'B-12, Demo Green Park Avenue, Vesu, Surat', weekdayDate(3), '11:00 AM', 'assigned', staff.serviceTech],
      ['DEMO-SR-003', c3, 'Warranty Claim', 'Repair', 'low', '[DEMO] Sample annual maintenance check and earthing inspection.', 'Shed 18, Demo GIDC Makarpura, Vadodara', isoDate(-10), '03:00 PM', 'completed', staff.serviceTech],
      ['DEMO-SR-004', c4, 'Inspection', 'Inspection', 'medium', '[DEMO] Sample request for a rooftop inspection before purchase.', 'Flat 402, Demo Green Meadows, Kothrud, Pune', weekdayDate(4), '02:00 PM', 'pending', null]
    ];
    for (const [ticket, customer, type, category, priority, description, address, date, time, status, emp] of serviceDefs) {
      await ins('service_requests', {
        ticket_number: ticket, user_id: customer.userId, user_name: customer.name, user_phone: customer.phone, user_email: customer.email,
        type, category, priority, description, address, preferred_date: date, preferred_time: time, status, source: 'customer',
        assigned_to: emp ? emp.empId : null, assigned_name: emp ? emp.name : null,
        technician_diagnosis: status === 'completed' ? '[DEMO] Earthing pits measured below 2 ohms. Sample diagnosis.' : status === 'in_progress' ? '[DEMO] Sample diagnosis: DC surge protector needs replacement.' : null,
        parts_used: status === 'completed' ? '[DEMO] Earthing compound replenishment' : status === 'in_progress' ? '[DEMO] DC Surge Protector SPD Type-II' : null,
        technician_notes: status === 'completed' ? '[DEMO] Sample work completed and checked.' : status === 'in_progress' ? '[DEMO] Sample part ordered for the demo visit.' : null,
        resolved_at: status === 'completed' ? ts(isoDate(-10), '16:30:00') : null
      });
    }

    const ticketDefs = [
      ['DEMO-ST-001', c1, 'subsidy', 'high', '[DEMO] Subsidy status question', '[DEMO] Requesting a sample update on the demo subsidy application status.', 'in_progress', staff.supportAgent, null],
      ['DEMO-ST-002', c2, 'booking', 'medium', '[DEMO] Reschedule requested', '[DEMO] Please move the sample site visit to the afternoon slot.', 'open', null, null],
      ['DEMO-ST-003', c3, 'technical', 'low', '[DEMO] Net meter reading question', '[DEMO] Sample question about exported units on the monthly bill.', 'resolved', staff.supportAgent, '[DEMO] Sample answer shared with the demo customer.'],
      ['DEMO-ST-004', c4, 'general', 'low', '[DEMO] General enquiry', '[DEMO] Sample enquiry about upcoming maintenance plans.', 'closed', staff.supportAgent, '[DEMO] Sample enquiry closed.']
    ];
    for (const [ref, customer, category, priority, subject, message, status, emp, resolution] of ticketDefs) {
      await ins('support_tickets', {
        ticket_ref: ref, user_id: customer.userId, name: customer.name, phone: customer.phone, email: customer.email,
        category, priority, subject, message, status, assigned_to: emp ? emp.empId : null, assigned_name: emp ? emp.name : null,
        resolution_notes: resolution
      });
    }

    const subsidyDefs = [
      ['DEMO-SUB-001', c1, 'DEMO-CONS-001', 'UGVCL', 5.0, 5.0, 'residential', 'eligibility_checked', 78000, null, 'Gujarat', '[DEMO] Sample eligibility record. Official portal submission is separate.', staff.field1],
      ['DEMO-SUB-002', c2, 'DEMO-CONS-002', 'DGVCL', 3.0, 3.0, 'residential', 'rejected', 78000, null, 'Gujarat', '[DEMO] Sample rejected application for demonstration.', staff.salesExec],
      ['DEMO-SUB-003', c3, 'DEMO-CONS-003', 'MGVCL', 15.0, 15.0, 'commercial', 'eligibility_checked', 0, null, 'Gujarat', '[DEMO] Commercial rooftop sample. Central household subsidy is not applicable.', staff.projectMgr]
    ];
    for (const [appNo, customer, consumerNo, discom, sanctioned, proposed, category, stage, estimated, approved, state, notes, emp] of subsidyDefs) {
      const appId = await ins('subsidy_applications', {
        user_id: customer.userId, application_no: appNo, consumer_no: consumerNo, discom, sanctioned_load_kw: sanctioned,
        proposed_kw: proposed, category, stage, estimated_subsidy: estimated, approved_subsidy: approved,
        review_notes: notes, assigned_emp_id: emp.empId, assigned_emp_name: emp.name, state
      });
      await ins('subsidy_events', {
        application_id: appId, actor_id: boss.id, event_type: stage === 'rejected' ? 'rejected' : 'created',
        details: JSON.stringify({ demo: true, stage, notes })
      });
    }

    await ins('notifications', {
      user_id: c1.userId, type: 'performance_alert', title: '[DEMO] Sample solar performance alert',
      message: '[DEMO] This is sample demo data, not a real system warning. A performance check is recommended in the demo story.',
      related_alert_id: alert1
    });
    await ins('notifications', {
      user_id: c2.userId, type: 'general', title: '[DEMO] Sample service update',
      message: '[DEMO] Your sample service request DEMO-SR-002 is assigned to a demo service technician.'
    });
    await ins('notifications', {
      user_id: c3.userId, type: 'general', title: '[DEMO] Sample welcome message',
      message: '[DEMO] This notification belongs to demo customer Demo Anand Patel.'
    });
    await ins('notifications', {
      user_id: staff.field1.userId, type: 'general', title: '[DEMO] Sample task reminder',
      message: '[DEMO] You have sample demo tasks in your workspace.'
    });

    await ins('customer_notes', {
      customer_id: c1.userId, author_id: boss.id, author_name: boss.name,
      note_text: '[DEMO] Sample site note: roof has good access and no major shading.'
    });
    await ins('customer_notes', {
      customer_id: c2.userId, author_id: boss.id, author_name: boss.name,
      note_text: '[DEMO] Sample follow-up note: customer asked about the sample EMI plan.'
    });

    const taskDefs = [
      [staff.field1, '[DEMO] Complete site survey for Sharma residence', 'Check roof access, shading and earthing point for the sample 3 kW system.', isoDate(2), 'in_progress'],
      [staff.salesExec, '[DEMO] Follow up with demo lead Pooja', 'Call the demo lead and record the sample follow-up outcome.', isoDate(3), 'pending'],
      [staff.serviceTech, '[DEMO] Attend sample inverter service request', 'Review the DEMO-SR-001 sample request and update the demo ticket.', isoDate(4), 'pending'],
      [staff.storeMgr, '[DEMO] Check low stock sample cable', 'Confirm sample stock count for DEMO-INV-004 solar cable.', isoDate(1), 'pending'],
      [staff.projectMgr, '[DEMO] Review sample project milestones', 'Check the demo milestones for DEMO-PRJ-002.', isoDate(-1), 'completed'],
      [staff.accountant, '[DEMO] Reconcile sample payment receipts', 'Verify the sample receipts for DEMO-PRJ-001.', isoDate(-2), 'completed']
    ];
    for (const [emp, title, description, due, status] of taskDefs) {
      await ins('tasks', {
        emp_id: emp.empId, emp_name: emp.name, title, description, due_date: due, status, created_by: boss.id
      });
    }

    return {
      counts,
      removed: Object.values(removed).reduce((sum, n) => sum + n, 0),
      bossName: boss.name,
      staff: DEMO_STAFF.map((s) => ({ phone: s.phone, designation: s.designation, department: s.department, city: s.city, name: s.name }))
    };
  });
}

module.exports = {
  DEMO_PASSWORD,
  DEMO_CUSTOMER_PASSWORD,
  DEMO_STAFF,
  DEMO_CUSTOMERS,
  DEMO_DEVICE_ID,
  seedDemoData,
  clearDemoData
};
