// Idempotent demo data for SuryaVayu Energy OS. Portable across MySQL and Postgres.
// Every demo row is tagged with is_demo=1 where the table has that flag, and/or with
// the 90001 mobile range + @demo.suryavayu.in email / SV_DEMO_ device / [DEMO] text markers.
// Run: node scripts/seed-demo.js          -> clears all demo rows, then inserts fresh demo data
//      node scripts/seed-demo.js --clean  -> removes all demo rows only
// Real rows and real accounts are never touched.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/db');
const { businessToday } = require('../middleware/validation');

const DEMO_EMAIL_DOMAIN = '@demo.suryavayu.in';
const DEMO_PHONE_PREFIX = '90001';
const DEMO_STAFF_PASSWORD = 'DemoStaff-2026!';
const DEMO_CUSTOMER_PASSWORD = 'DemoCustomer-2026!';

const STAFF = [
  { key: 'hr', name: 'Aarti Desai', phone: '9000110001', email: 'demo.aarti@demo.suryavayu.in', role: 'hr', designation: 'HR', department: 'Human Resources', city: 'Ahmedabad', salary: 45000 },
  { key: 'ops', name: 'Manoj Patel', phone: '9000110002', email: 'demo.manoj@demo.suryavayu.in', role: 'operations_manager', designation: 'Operations Manager', department: 'Operations', city: 'Ahmedabad', salary: 62000 },
  { key: 'sales1', name: 'Priya Nair', phone: '9000110003', email: 'demo.priya@demo.suryavayu.in', role: 'sales_executive', designation: 'Sales Executive', department: 'Sales', city: 'Ahmedabad', salary: 38000 },
  { key: 'sales2', name: 'Karan Solanki', phone: '9000110004', email: 'demo.karan@demo.suryavayu.in', role: 'sales_executive', designation: 'Sales Executive', department: 'Sales', city: 'Gandhinagar', salary: 36000 },
  { key: 'field1', name: 'Rakesh Vaghela', phone: '9000110005', email: 'demo.rakesh@demo.suryavayu.in', role: 'field_engineer', designation: 'Field Engineer', department: 'Field Operations', city: 'Ahmedabad', salary: 42000 },
  { key: 'field2', name: 'Dinesh Parmar', phone: '9000110006', email: 'demo.dinesh@demo.suryavayu.in', role: 'field_engineer', designation: 'Field Engineer', department: 'Field Operations', city: 'Surat', salary: 40000 },
  { key: 'service1', name: 'Vikram Rathod', phone: '9000110007', email: 'demo.vikram@demo.suryavayu.in', role: 'service_technician', designation: 'Service Technician', department: 'Service', city: 'Ahmedabad', salary: 35000 },
  { key: 'service2', name: 'Suresh Prajapati', phone: '9000110008', email: 'demo.suresh@demo.suryavayu.in', role: 'service_technician', designation: 'Service Technician', department: 'Service', city: 'Vadodara', salary: 33000 },
  { key: 'accounts', name: 'Bhavna Shah', phone: '9000110009', email: 'demo.bhavna@demo.suryavayu.in', role: 'accountant', designation: 'Accountant & Finance', department: 'Finance', city: 'Ahmedabad', salary: 50000 },
  { key: 'subsidy', name: 'Chetan Bhatt', phone: '9000110010', email: 'demo.chetan@demo.suryavayu.in', role: 'subsidy_officer', designation: 'Subsidy Officer', department: 'Subsidy', city: 'Ahmedabad', salary: 41000 },
  { key: 'monitor', name: 'Kiran Pandya', phone: '9000110011', email: 'demo.kiran@demo.suryavayu.in', role: 'solar_monitor', designation: 'Solar Monitor', department: 'Solar Monitoring', city: 'Ahmedabad', salary: 39000 },
  { key: 'general', name: 'Pankaj Chauhan', phone: '9000110012', email: 'demo.pankaj@demo.suryavayu.in', role: 'general_employee', designation: 'General Employee', department: 'Operations Support', city: 'Ahmedabad', salary: 28000 }
];

const AREAS = [
  { name: 'Bopal', pincode: '380058' }, { name: 'Nikol', pincode: '382350' },
  { name: 'Vastrapur', pincode: '380015' }, { name: 'Maninagar', pincode: '380008' },
  { name: 'Chandkheda', pincode: '382424' }, { name: 'Gota', pincode: '382481' },
  { name: 'Satellite', pincode: '380015' }, { name: 'Naroda', pincode: '382330' },
  { name: 'Vejalpur', pincode: '380051' }, { name: 'Bapunagar', pincode: '382345' }
];
const FIRST_NAMES = ['Rakesh', 'Meena', 'Kiran', 'Dinesh', 'Sonal', 'Amit', 'Nikunj', 'Sanjay', 'Priya', 'Manoj', 'Pooja', 'Rohit', 'Vijay', 'Anita', 'Ramesh', 'Neha', 'Kavita', 'Jignesh', 'Bhavna', 'Chetan', 'Aarti', 'Pankaj', 'Hetal', 'Nilesh', 'Rupal', 'Tushar', 'Dhara', 'Hardik', 'Shreya', 'Yogesh'];
const LAST_NAMES = ['Sharma', 'Patel', 'Joshi', 'Desai', 'Mehta', 'Trivedi', 'Solanki', 'Bhatt', 'Thakkar', 'Vora', 'Shah', 'Parmar', 'Rathod', 'Prajapati', 'Chauhan', 'Pandya', 'Vaghela', 'Nair', 'Iyer', 'Tiwari', 'Dave', 'Mistry', 'Gandhi', 'Kapadia'];
const LOGIN_CUSTOMER_SLUGS = ['rakesh.sharma', 'meena.patel', 'kiran.joshi', 'dinesh.desai', 'sonal.mehta', 'amit.trivedi'];

const CUSTOMERS = Array.from({ length: 60 }, (_, i) => {
  const first = FIRST_NAMES[i % FIRST_NAMES.length];
  const last = LAST_NAMES[i % LAST_NAMES.length];
  const name = first + ' ' + last;
  const slug = LOGIN_CUSTOMER_SLUGS[i] || ('customer' + String(i + 1).padStart(2, '0'));
  return {
    name,
    phone: DEMO_PHONE_PREFIX + String(20001 + i),
    email: slug + DEMO_EMAIL_DOMAIN,
    area: AREAS[i % AREAS.length],
    login: i < 6,
    logicalStatus: i < 40 ? 'active' : (i < 52 ? 'pending' : 'lead'),
    capacity: [3, 5, 2, 4, 3, 6][i] || ((i % 10) + 1),
    installOffset: i < 40 ? -(45 + i * 5) : (i < 52 ? -(10 - (i - 40)) : (10 + (i - 52) * 3))
  };
});

const LEAD_LOGICAL = [
  ['new', 'new', 'lead_captured'],
  ['contacted', 'contacted', 'lead_captured'],
  ['audit_scheduled', 'scheduled', 'site_audit_scheduled'],
  ['audit_done', 'completed', 'site_audit_completed'],
  ['proposal_sent', 'completed', 'proposal_sent'],
  ['negotiation', 'completed', 'negotiation'],
  ['won', 'completed', 'closed_won'],
  ['lost', 'rejected', 'closed_lost']
];
// 60 leads: 8 new, 8 contacted, 8 audit scheduled, 7 audit done, 7 proposal sent, 7 negotiation, 8 won, 7 lost = 60
const LEAD_STAGE_ORDER = [
  ...Array(8).fill(0), ...Array(8).fill(1), ...Array(8).fill(2), ...Array(7).fill(3),
  ...Array(7).fill(4), ...Array(7).fill(5), ...Array(8).fill(6), ...Array(7).fill(7)
];

function dayOf(today, offset) {
  return new Date(Date.parse(today + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
}
function tsOf(today, offset, time = '10:00:00') {
  return dayOf(today, offset) + ' ' + time;
}
function subsidyFor(kw) {
  const n = Number(kw) || 0;
  if (n <= 1) return 30000;
  if (n <= 2) return 60000;
  return 78000;
}
async function del(c, table, where, params = []) {
  try { await c.query(`DELETE FROM ${table} WHERE ${where}`, params); }
  catch (e) {
    if (!/no such table|ER_NO_SUCH_TABLE|42P01|does not exist/i.test(String(e.code || e.message))) throw e;
  }
}
async function put(c, table, row, counts) {
  const cols = Object.keys(row);
  const [r] = await c.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map(k => row[k]));
  if (counts) counts[table] = (counts[table] || 0) + 1;
  return r.insertId;
}

const U = "SELECT id FROM users WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in' AND role IN ('customer','employee')";
const E = "SELECT id FROM employees WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in'";
const D = "SELECT device_id FROM iot_devices WHERE is_demo=TRUE OR device_id LIKE 'SV_DEMO_%' OR customer_id IN (" + U + ")";
const SS = "SELECT id FROM solar_systems WHERE is_demo=TRUE OR customer_id IN (" + U + ")";
const PR = "SELECT id FROM projects WHERE is_demo=TRUE OR customer_id IN (" + U + ")";
const FV = "SELECT id FROM field_visits WHERE is_demo=TRUE OR emp_id IN (" + E + ") OR user_id IN (" + U + ")";
const SA = "SELECT id FROM subsidy_applications WHERE is_demo=TRUE OR user_id IN (" + U + ")";
const II = "SELECT id FROM inventory_items WHERE is_demo=TRUE OR sku LIKE 'DEMO-%' OR sku LIKE 'DEMOV3-%'";
const LL = "SELECT id FROM leads WHERE is_demo=TRUE OR (phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in')";

async function clearDemoTx(c) {
  // Child tables first, then parent rows. Demo rows are found by demo flag and/or demo markers.
  await del(c, 'notifications', `is_demo=TRUE OR user_id IN (${U}) OR title LIKE '[DEMO]%'`);
  await del(c, 'staff_access_requests', `phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in'`);
  await del(c, 'subsidy_events', `application_id IN (${SA})`);
  await del(c, 'private_documents', `application_id IN (${SA})`);
  await del(c, 'field_documents', `visit_id IN (${FV}) OR owner_id IN (${U})`);
  await del(c, 'field_expenses', `is_demo=TRUE OR emp_id IN (${E}) OR visit_id IN (${FV})`);
  await del(c, 'field_visits', `is_demo=TRUE OR emp_id IN (${E}) OR user_id IN (${U})`);
  await del(c, 'service_requests', `is_demo=TRUE OR user_phone LIKE '90001%' OR user_id IN (${U}) OR ticket_number LIKE 'DEMO-%'`);
  await del(c, 'support_tickets', `is_demo=TRUE OR phone LIKE '90001%' OR user_id IN (${U}) OR ticket_ref LIKE 'DEMO-%'`);
  await del(c, 'performance_alerts', `is_demo=TRUE OR solar_system_id IN (${SS})`);
  await del(c, 'amc_contracts', `is_demo=TRUE OR customer_id IN (${U}) OR solar_system_id IN (${SS})`);
  await del(c, 'payments', `is_demo=TRUE OR customer_id IN (${U}) OR project_id IN (${PR})`);
  await del(c, 'project_milestones', `is_demo=TRUE OR project_id IN (${PR})`);
  await del(c, 'inventory_transactions', `item_id IN (${II}) OR project_id IN (${PR}) OR notes LIKE '[DEMO]%'`);
  await del(c, 'inventory_items', `is_demo=TRUE OR sku LIKE 'DEMO-%' OR sku LIKE 'DEMOV3-%'`);
  await del(c, 'projects', `is_demo=TRUE OR customer_id IN (${U})`);
  await del(c, 'quotation_items', `quotation_id IN (SELECT id FROM quotations WHERE customer_id IN (${U}) OR quotation_no LIKE 'DEMO-%' OR notes LIKE '[DEMO]%')`);
  await del(c, 'quotations', `customer_id IN (${U}) OR quotation_no LIKE 'DEMO-%' OR notes LIKE '[DEMO]%'`);
  await del(c, 'iot_telemetry_logs', `device_id LIKE 'SV_DEMO_%' OR device_id IN (${D})`);
  await del(c, 'solar_readings', `is_demo=TRUE OR device_id LIKE 'SV_DEMO_%' OR solar_system_id IN (${SS})`);
  await del(c, 'iot_devices', `is_demo=TRUE OR device_id LIKE 'SV_DEMO_%' OR customer_id IN (${U})`);
  await del(c, 'solar_systems', `is_demo=TRUE OR customer_id IN (${U})`);
  await del(c, 'deals', `is_demo=TRUE OR assigned_rep_id IN (${E}) OR customer_id IN (${U}) OR lead_id IN (${LL})`);
  await del(c, 'leads', `is_demo=TRUE OR (phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in')`);
  await del(c, 'tasks', `is_demo=TRUE OR emp_id IN (${E}) OR title LIKE '[DEMO]%'`);
  await del(c, 'employee_work_entries', `is_demo=TRUE OR emp_id IN (${E}) OR title LIKE '[DEMO]%'`);
  await del(c, 'customer_engineer_assignments', `employee_id IN (${E}) OR customer_id IN (${U})`);
  await del(c, 'customer_notes', `customer_id IN (${U}) OR note_text LIKE '[DEMO]%'`);
  await del(c, 'subsidy_applications', `is_demo=TRUE OR user_id IN (${U}) OR (applicant_phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in')`);
  await del(c, 'bookings', `is_demo=TRUE OR user_id IN (${U}) OR (user_phone LIKE '90001%' AND user_email LIKE '%@demo.suryavayu.in')`);
  await del(c, 'customer_properties', `is_demo=TRUE OR user_id IN (${U})`);
  await del(c, 'employee_permissions', `emp_id IN (${E})`);
  await del(c, 'employees', `is_demo=TRUE OR (phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in')`);
  await del(c, 'users', `(is_demo=TRUE OR (phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in')) AND role IN ('customer','employee')`);
}

async function cleanDemo() {
  await db.transaction(c => clearDemoTx(c));
  return { success: true, message: 'All demo rows removed. Real rows and real accounts were not touched.' };
}

async function seedDemo() {
  const today = businessToday();
  const [staffHash, customerHash] = await Promise.all([
    bcrypt.hash(DEMO_STAFF_PASSWORD, 12),
    bcrypt.hash(DEMO_CUSTOMER_PASSWORD, 12)
  ]);

  const result = await db.transaction(async c => {
    await clearDemoTx(c);
    const counts = {};
    const [[boss]] = await c.query("SELECT id,name FROM users WHERE role='boss' ORDER BY id LIMIT 1");
    const createdBy = boss?.id || null;

    // 12 extra staff accounts across all roles, approved and active.
    const staff = {};
    for (const s of STAFF) {
      const userId = await put(c, 'users', { name: s.name, phone: s.phone, email: s.email, role: 'employee', password: staffHash, auth_version: 1, is_demo: 1 }, counts);
      const empId = await put(c, 'employees', { user_id: userId, name: s.name, phone: s.phone, email: s.email, department: s.department, designation: s.designation, city: s.city, salary: s.salary, active: 1, must_change_password: 0, work_role: s.role, is_demo: 1 }, counts);
      staff[s.key] = { ...s, userId, empId };
    }
    // Two pending staff access requests so the approval screen also shows rows.
    for (const [i, reqDef] of [
      { name: 'Demo Pending Surveyor', phone: '9000199901', email: 'pending.surveyor@demo.suryavayu.in', city: 'Rajkot', designation: 'Field Engineer' },
      { name: 'Demo Pending HR', phone: '9000199902', email: 'pending.hr@demo.suryavayu.in', city: 'Ahmedabad', designation: 'HR' }
    ].entries()) {
      await put(c, 'staff_access_requests', { name: reqDef.name, phone: reqDef.phone, email: reqDef.email, city: reqDef.city, password_hash: staffHash, requested_designation: reqDef.designation, status: 'pending' }, counts);
    }

    // 60 customers across the 10 Ahmedabad areas, with 6 demo login customers.
    const customers = [];
    for (let i = 0; i < CUSTOMERS.length; i++) {
      const x = CUSTOMERS[i];
      const userId = await put(c, 'users', { name: x.name, phone: x.phone, email: x.email, role: 'customer', password: x.login ? customerHash : null, state: 'Gujarat', auth_version: 1, is_demo: 1 }, counts);
      const customer = { ...x, userId, index: i, propertyId: null, systemId: null };
      customers.push(customer);
    }
    // Properties, engineer assignments and Customer 360 notes.
    for (let i = 0; i < customers.length; i++) {
      const x = customers[i];
      const addr = `[DEMO] ${12 + (i % 80)}, ${x.area.name} Road, ${x.area.name}, Ahmedabad`;
      x.address = addr;
      x.propertyId = await put(c, 'customer_properties', {
        user_id: x.userId, property_name: `[DEMO] ${x.name.split(' ').slice(-1)[0]} Residence, ${x.area.name}`,
        property_type: 'residential', address: addr, city: 'Ahmedabad', state: 'Gujarat', pincode: x.area.pincode,
        roof_area_sqft: 800 + (i * 37) % 1400, monthly_bill: 1800 + (i * 211) % 5500,
        consumer_no: `DEMO-TP-${String(1000 + i)}`, discom: 'Torrent Power', is_demo: 1
      }, counts);
      const eng = i % 3 === 0 ? staff.field1 : (i % 3 === 1 ? staff.field2 : staff.general);
      await put(c, 'customer_engineer_assignments', { customer_id: x.userId, employee_id: eng.empId, assigned_by: createdBy, status: 'active' }, counts);
      // The Solar Monitor can see every demo plant and device.
      await put(c, 'customer_engineer_assignments', { customer_id: x.userId, employee_id: staff.monitor.empId, assigned_by: createdBy, status: 'active' }, counts);
      await put(c, 'customer_notes', {
        customer_id: x.userId, author_id: eng.userId, author_name: eng.name,
        note_text: `[DEMO] Customer status: ${x.logicalStatus}. Area: ${x.area.name}. System: ${x.capacity} kW.`
      }, counts);
    }

    // Solar systems for all 60 customers: 40 active, 12 pending (inactive), 8 lead/planned (inactive).
    for (let i = 0; i < customers.length; i++) {
      const x = customers[i];
      x.systemId = await put(c, 'solar_systems', {
        customer_id: x.userId, capacity_kw: x.capacity, install_date: dayOf(today, x.installOffset),
        expected_daily_kwh: Number((x.capacity * 4.2).toFixed(2)),
        status: x.logicalStatus === 'active' ? 'active' : 'inactive', is_demo: 1
      }, counts);
    }
    // 12 systems x 7 days = 84 daily readings (includes all 6 demo login customers).
    for (let s = 0; s < 12; s++) {
      const x = customers[s];
      for (let d = 6; d >= 0; d--) {
        const wave = 1 + ((s * 3 + d * 5) % 9 - 4) / 20;
        const prod = Number((x.capacity * 4.35 * wave).toFixed(2));
        const cons = Number((x.capacity * (2.6 + ((s + d * 2) % 7) / 10)).toFixed(2));
        await put(c, 'solar_readings', {
          solar_system_id: x.systemId, reading_date: dayOf(today, -d), production_kwh: prod,
          consumption_kwh: cons, source: 'manual', recorded_by: staff.monitor.userId, is_demo: 1
        }, counts);
      }
    }
    // Performance alerts on a few active systems.
    const alertDefs = [[0, 72, 'open', 'Output is below threshold. Check panel cleaning.'], [1, 76, 'notified', 'Output dipped this week. A service visit is suggested.'], [2, 79, 'notified', 'Shading may be reducing generation.'], [4, 74, 'open', 'Inverter efficiency dropped today.']];
    for (const [idx, pct, status, msg] of alertDefs) {
      await put(c, 'performance_alerts', { solar_system_id: customers[idx].systemId, performance_pct: pct, threshold_pct: 80, window_days: 5, message: `[DEMO] ${msg}`, status, is_demo: 1 }, counts);
    }
    // IoT devices: 2 with recent telemetry, 2 offline so alerts show.
    const nowMs = Date.now();
    const nowTs = new Date(nowMs).toISOString().slice(0, 19).replace('T', ' ');
    const deviceDefs = [
      { idx: 0, id: 'SV_DEMO_101', cap: customers[0].capacity, status: 'online', health: 'optimal', conn: 'connected', offset: 0 },
      { idx: 1, id: 'SV_DEMO_102', cap: customers[1].capacity, status: 'online', health: 'optimal', conn: 'connected', offset: 0 },
      { idx: 2, id: 'SV_DEMO_103', cap: customers[2].capacity, status: 'offline', health: 'offline', conn: 'disconnected', offset: -2 },
      { idx: 3, id: 'SV_DEMO_104', cap: customers[3].capacity, status: 'offline', health: 'offline', conn: 'disconnected', offset: -3 }
    ];
    for (const d of deviceDefs) {
      const x = customers[d.idx];
      await put(c, 'iot_devices', {
        device_id: d.id, device_name: `[DEMO] ${x.name} rooftop monitor`, device_key: 'REDACTED',
        device_key_hash: crypto.createHash('sha256').update('demo-seed-' + d.id).digest('hex'),
        mode: 'hardware', connection_status: d.conn, status: d.status, health: d.health,
        capacity_kw: d.cap, customer_id: x.userId, solar_system_id: x.systemId,
        label: `[DEMO] ${x.name} rooftop monitor`,
        last_seen: d.status === 'online' ? nowTs : tsOf(today, d.offset, '16:00:00'), is_demo: 1
      }, counts);
    }
    // 60 IoT telemetry rows (legacy logs) + 60 high-frequency solar_readings rows over 5 days
    // for the two connected devices, so IoT and customer charts show real curves.
    const onlineDefs = deviceDefs.slice(0, 2);
    for (const d of onlineDefs) {
      for (let s = 29; s >= 0; s--) {
        const stamp = new Date(nowMs - s * 4 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
        const cycle = (29 - s) % 6;
        const sun = 0.25 + 0.6 * Math.sin((cycle / 5) * Math.PI);
        const powerKw = Number((d.cap * sun * (0.9 + ((s % 3) / 50))).toFixed(3));
        const voltage = Number((229 + (s % 7)).toFixed(2));
        const currentA = Number((powerKw * 1000 / voltage).toFixed(2));
        const energy = Number((powerKw * (cycle + 1) * 0.9).toFixed(2));
        await put(c, 'iot_telemetry_logs', {
          device_id: d.id, voltage, current_amps: currentA, power_kw: powerKw, energy_today_kwh: energy,
          grid_import_kw: 0, grid_export_kw: Number(Math.max(0, powerKw * 0.6).toFixed(3)),
          battery_soc: 85, panel_temp: Number((34 + cycle * 2.1).toFixed(2)), inverter_temp: Number((38 + cycle * 1.7).toFixed(2)),
          created_at: stamp
        }, counts);
        await put(c, 'solar_readings', {
          device_id: d.id, voltage, current: Number((currentA * 1000).toFixed(2)), power: Number((powerKw * 1000000).toFixed(2)),
          energy_wh: Number((powerKw * 1.8 * 1000).toFixed(3)), reading_timestamp: stamp, source: 'iot', is_demo: 1
        }, counts);
      }
    }

    // 60 leads across every stage, with 60 matching deals and follow-ups today, tomorrow and overdue.
    const leads = [];
    for (let i = 0; i < 60; i++) {
      const [logicalStage, leadStatus, dealStage] = LEAD_LOGICAL[LEAD_STAGE_ORDER[i]];
      const x = customers[i];
      const phone = DEMO_PHONE_PREFIX + String(30001 + i);
      const email = `lead.${String(i + 1).padStart(2, '0')}@demo.suryavayu.in`;
      const followOffset = i % 3 === 0 ? 0 : (i % 3 === 1 ? 1 : -(1 + (i % 5)));
      const leadId = await put(c, 'leads', {
        name: x.name, phone, email, state: 'Gujarat', status: leadStatus,
        created_at: tsOf(today, i < 8 ? 0 : -(1 + (i % 15)), '09:30:00'), is_demo: 1
      }, counts);
      leads.push({ id: leadId, ...x, logicalStage, phone, email });
      const dealValue = Math.round(x.capacity * 62000);
      await put(c, 'deals', {
        lead_id: leadId, customer_id: x.userId, title: `[DEMO] ${x.name} ${x.capacity} kW rooftop solar`,
        deal_value: dealValue, proposed_kw: x.capacity, stage: dealStage,
        assigned_rep_id: i % 2 === 0 ? staff.sales1.empId : staff.sales2.empId,
        loss_reason: dealStage === 'closed_lost' ? 'Chose another vendor / price' : null,
        next_followup_date: dayOf(today, followOffset),
        notes: `[DEMO] Logical stage: ${logicalStage}. Follow-up: ${followOffset === 0 ? 'today' : followOffset === 1 ? 'tomorrow' : 'overdue'}.`,
        created_at: tsOf(today, -(i % 20), '11:00:00'), is_demo: 1
      }, counts);
    }

    // 50 site bookings: pending 10, approved 15, completed 20, rejected 5.
    const bookingSpecs = [
      ...([0, 1, 2, 3, 4, 5, 6, -1, 0, 1].map(o => ({ status: 'pending', offset: o }))),
      ...([0, 1, 2, 3, 4, 5, 6, 7, -2, -3, -4, -5, -6, -7, -8].map(o => ({ status: 'approved', offset: o }))),
      ...([-1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13, -14, -15, -16, -17, -18, -19, -20].map(o => ({ status: 'completed', offset: o }))),
      ...([-25, -26, -27, -28, -29].map(o => ({ status: 'rejected', offset: o })))
    ];
    const bookingCustomer = i => customers[(i + 25) % customers.length];
    // Today's visits are spread across both field engineers and the general employee.
    const visitEmployee = i => (i === 8 ? staff.field2 : (i === 10 ? staff.general : [staff.field1, staff.field2, staff.general][i % 3]));
    const timeSlots = ['10:00 AM', '11:00 AM', '12:00 PM', '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM'];
    const bookings = [];
    for (let i = 0; i < bookingSpecs.length; i++) {
      const spec = bookingSpecs[i], x = bookingCustomer(i), eng = visitEmployee(i);
      const svc = ['Solar Panels', 'Hybrid System', 'Solar Inspection'][i % 3];
      const createdOffset = spec.offset >= 0 ? 0 : spec.offset - 1;
      const status = spec.status;
      const assigned = ['approved', 'completed'].includes(status) ? eng : null;
      const id = await put(c, 'bookings', {
        user_id: x.userId, user_name: x.name, user_phone: x.phone, user_email: x.email,
        service: svc, visit_date: dayOf(today, spec.offset), visit_time: timeSlots[i % timeSlots.length],
        address: x.address, city: 'Ahmedabad', state: 'Gujarat', pincode: x.area.pincode,
        property_type: 'Residential', electricity_bill: 1800 + (i * 211) % 5500,
        solar_requirement: `${x.capacity} kW`,
        notes: `[DEMO] ${svc} site visit for ${x.name}, ${x.area.name}.`,
        status, assigned_to: assigned?.empId || null, assigned_name: assigned?.name || null,
        booking_reference: `DEMO-BK-${String(i + 1).padStart(4, '0')}`,
        created_at: tsOf(today, createdOffset, '10:15:00'), is_demo: 1
      }, counts);
      bookings.push({ id, spec, x, eng, status });
    }

    // 50 field visits (one per booking) with statuses and linked petrol/travel expenses.
    const visits = [];
    for (let i = 0; i < bookings.length; i++) {
      const b = bookings[i], x = b.x, spec = b.spec;
      let vStatus;
      if (b.status === 'completed') vStatus = 'completed';
      else if (b.status === 'rejected') vStatus = 'cancelled';
      else if (b.status === 'approved') vStatus = spec.offset === 0 ? (i % 2 === 0 ? 'accepted' : 'traveling') : (spec.offset > 0 ? 'assigned' : 'report_submitted');
      else vStatus = 'assigned';
      const checkin = ['arrived', 'report_submitted', 'completed'].includes(vStatus) ? tsOf(today, spec.offset, '10:15:00') : null;
      const checkout = vStatus === 'completed' ? tsOf(today, spec.offset, '12:45:00') : null;
      const id = await put(c, 'field_visits', {
        booking_id: b.id, user_id: x.userId, property_id: x.propertyId, emp_id: b.eng.empId,
        scheduled_date: dayOf(today, spec.offset), scheduled_time: timeSlots[i % timeSlots.length],
        status: vStatus, checkin_time: checkin, checkout_time: checkout,
        visit_purpose: vStatus === 'cancelled' ? 'Cancelled site audit' : 'Site Solar Feasibility & Structural Audit',
        roof_type: ['Concrete', 'Metal sheet', 'Terrace'][i % 3], roof_condition: ['good', 'good', 'fair', 'needs_repair'][i % 4],
        azimuth_degrees: 180 + (i % 5) * 5, structural_capacity_kw: x.capacity,
        customer_notes: `[DEMO] Site visit for ${x.name} at ${x.area.name}, Ahmedabad.`,
        followup_recommendation: vStatus === 'cancelled' ? 'Customer postponed the audit' : 'Proceed with proposal',
        customer_acknowledged: vStatus === 'completed' ? 1 : 0, is_demo: 1
      }, counts);
      visits.push({ id, x, eng: b.eng, visitDate: spec.offset, bookingId: b.id, status: vStatus });
    }
    // One petrol/travel expense per visit (50 rows): all visits get distance, km rate and petrol cost.
    const fuelStatus = i => (i === 0 ? 'pending' : (i === 1 || i === 10 ? 'approved' : (i % 17 === 0 ? 'rejected' : (i % 5 === 0 || i % 7 === 0 ? 'pending' : 'approved'))));
    for (let i = 0; i < visits.length; i++) {
      const v = visits[i];
      const category = i < 40 ? 'fuel' : 'travel_km';
      const distance = 8 + ((i * 7) % 30);
      const amount = distance * 15;
      const status = fuelStatus(i);
      await put(c, 'field_expenses', {
        visit_id: v.id, emp_id: v.eng.empId, category, amount, distance_km: distance,
        description: `[DEMO] ${category === 'fuel' ? 'Petrol' : 'Travel'} for ${v.x.name} site visit (${distance} km at ₹15/km)`,
        status, review_notes: status === 'pending' ? null : `[DEMO] ${status}`,
        approved_by: status === 'pending' ? null : (createdBy || staff.ops.userId),
        approved_at: status === 'pending' ? null : tsOf(today, v.visitDate, '18:00:00'),
        created_at: tsOf(today, v.visitDate, '17:00:00'), is_demo: 1
      }, counts);
    }
    // 10 more non-fuel expenses (food, parking, toll, materials, other), some pending.
    const otherCats = ['food', 'parking', 'toll', 'materials', 'other'];
    for (let i = 0; i < 10; i++) {
      const v = visits[i];
      const status = i % 2 === 0 ? 'pending' : 'approved';
      await put(c, 'field_expenses', {
        visit_id: v.id, emp_id: v.eng.empId, category: otherCats[i % otherCats.length],
        amount: [120, 60, 80, 450, 180, 220, 90, 350, 150, 200][i], distance_km: 0,
        description: `[DEMO] ${otherCats[i % otherCats.length]} bill for ${v.x.name} site visit`,
        status, review_notes: status === 'pending' ? null : '[DEMO] approved',
        approved_by: status === 'pending' ? null : (createdBy || staff.ops.userId),
        approved_at: status === 'pending' ? null : tsOf(today, v.visitDate, '18:30:00'),
        created_at: tsOf(today, v.visitDate, '16:30:00'), is_demo: 1
      }, counts);
    }

    // 50 service tickets: 20 open, 15 in progress, 15 solved, with priority, technician and solved notes.
    const serviceOpenStatuses = ['pending', 'assigned', 'pending', 'assigned', 'accepted', 'pending', 'assigned', 'on_hold'];
    const serviceTypes = ['Inverter check', 'Panel cleaning', 'Annual maintenance', 'Performance alert', 'AMC visit', 'Net meter issue', 'Battery check', 'Wiring check'];
    const priorities = ['low', 'medium', 'high', 'emergency'];
    for (let i = 0; i < 50; i++) {
      const x = customers[i % customers.length];
      const tech = i % 2 === 0 ? staff.service1 : staff.service2;
      let status, notes = null, diagnosis = null, parts = null, resolvedAt = null;
      if (i < 20) status = serviceOpenStatuses[i % serviceOpenStatuses.length];
      else if (i < 35) status = 'in_progress';
      else {
        status = 'completed';
        diagnosis = `[DEMO] ${serviceTypes[i % serviceTypes.length]} fault diagnosed on site`;
        parts = i % 3 === 0 ? 'Fuse replaced' : (i % 3 === 1 ? 'No parts needed, cleaned panels' : 'MCB replaced');
        notes = `[DEMO] Service completed for ${x.name}. ${parts}. Output restored and customer informed.`;
        resolvedAt = tsOf(today, -(i - 34), '15:30:00');
      }
      const dayOffset = -Math.min(12, i % 12) + (i % 5 === 0 ? 1 : 0);
      await put(c, 'service_requests', {
        ticket_number: `DEMO-SR-${String(i + 1).padStart(4, '0')}`,
        user_id: x.userId, user_name: x.name, user_phone: x.phone, user_email: x.email,
        type: serviceTypes[i % serviceTypes.length], category: serviceTypes[i % serviceTypes.length],
        description: `[DEMO] ${serviceTypes[i % serviceTypes.length]} request for ${x.capacity} kW system at ${x.area.name}.`,
        address: x.address, preferred_date: dayOf(today, dayOffset), preferred_time: timeSlots[i % timeSlots.length],
        status, priority: priorities[i % priorities.length], source: 'customer',
        assigned_to: tech.empId, assigned_name: tech.name,
        technician_diagnosis: diagnosis, parts_used: parts, technician_notes: notes, resolved_at: resolvedAt,
        created_at: tsOf(today, -Math.min(15, i % 15), '11:20:00'), is_demo: 1
      }, counts);
    }

    // 50 support tickets: 30 open and 20 resolved.
    const supportCategories = ['booking', 'installation', 'subsidy', 'billing', 'technical', 'general'];
    const supportSubjects = ['Site visit time confirmation', 'Installation status update', 'Subsidy papers question', 'Bill not reduced after net meter', 'Device offline at home', 'General service feedback'];
    const supportPriorities = ['low', 'medium', 'high', 'urgent'];
    for (let i = 0; i < 50; i++) {
      const x = customers[i % customers.length];
      const status = i < 30 ? 'open' : 'resolved';
      const assignee = [staff.ops, staff.subsidy, staff.service1, staff.accounts][i % 4];
      await put(c, 'support_tickets', {
        ticket_ref: `DEMO-SP-${String(i + 1).padStart(4, '0')}`,
        user_id: x.userId, name: x.name, phone: x.phone, email: x.email,
        category: supportCategories[i % supportCategories.length], priority: supportPriorities[i % supportPriorities.length],
        subject: `[DEMO] ${supportSubjects[i % supportSubjects.length]}`,
        message: `[DEMO] Customer ${x.name} from ${x.area.name} asked about ${supportSubjects[i % supportSubjects.length].toLowerCase()}.`,
        status, assigned_to: status === 'resolved' ? assignee.empId : null, assigned_name: status === 'resolved' ? assignee.name : null,
        resolution_notes: status === 'resolved' ? `[DEMO] Resolved after call with ${x.name}. Shared the updated status.` : null,
        created_at: tsOf(today, -(i % 20), '10:40:00'), is_demo: 1
      }, counts);
    }

    // 50 work entries across all 12 staff, dates over the last 14 days + today, hours in title and details.
    const workTypes = ['site_visit', 'work_note', 'booking', 'customer', 'payment', 'petrol'];
    const workLabels = { site_visit: 'Site visit completed', work_note: 'Daily work note', booking: 'Booking confirmed', customer: 'Customer follow-up', payment: 'Payment entry', petrol: 'Petrol bill submitted' };
    for (let i = 0; i < 50; i++) {
      const s = STAFF[i % STAFF.length], st = staff[s.key], x = customers[i % customers.length];
      const type = workTypes[i % workTypes.length];
      const workDate = dayOf(today, i < 12 ? 0 : -(1 + ((i - 12) % 14)));
      const hours = 1 + ((i * 7) % 8) / 2;
      const amount = type === 'payment' ? [25000, 35000, 54000, 18000][i % 4] : (type === 'petrol' ? 180 + (i % 5) * 60 : null);
      const distance = type === 'petrol' ? 12 + (i % 5) * 6 : null;
      await put(c, 'employee_work_entries', {
        emp_id: st.empId, user_id: st.userId, entry_type: type,
        title: `[DEMO] ${workLabels[type]} (${hours} hrs)`,
        customer_name: ['booking', 'customer', 'payment'].includes(type) ? x.name : null,
        customer_phone: ['booking', 'customer', 'payment'].includes(type) ? x.phone : null,
        description: `Hours: ${hours}. [DEMO] ${workLabels[type]} for ${x.name} (${x.area.name}) on ${workDate}.`,
        amount, distance_km: distance, work_date: workDate, is_demo: 1
      }, counts);
    }

    // 55 subsidy applications: verify 20, applied 20, received 15; several papers missing.
    const verifyStages = ['eligibility_checked', 'documents_uploaded', 'document_review'];
    const appliedStages = ['portal_application', 'technical_feasibility'];
    for (let i = 0; i < 55; i++) {
      const x = customers[i], kw = x.capacity;
      const estimate = subsidyFor(kw);
      let stage, approved = null, nextStep;
      if (i < 20) {
        stage = verifyStages[i % verifyStages.length];
        nextStep = stage === 'eligibility_checked' ? 'Collect pending papers' : (stage === 'documents_uploaded' ? 'Verify uploaded papers' : 'Send to portal');
      } else if (i < 40) {
        stage = appliedStages[i % appliedStages.length];
        nextStep = stage === 'portal_application' ? 'Wait for DISCOM feasibility call' : 'Schedule feasibility check';
      } else {
        stage = 'disbursed';
        approved = estimate;
        nextStep = 'Subsidy received and recorded';
      }
      const missingPapers = i % 4 === 0 || i % 9 === 0;
      await put(c, 'subsidy_applications', {
        user_id: x.userId, application_no: `DEMO-SUB-${String(i + 1).padStart(4, '0')}`,
        consumer_no: `DEMO-TP-${String(2000 + i)}`, discom: 'Torrent Power',
        sanctioned_load_kw: kw, proposed_kw: kw, category: 'residential', stage,
        estimated_subsidy: estimate, approved_subsidy: approved,
        review_notes: `[DEMO] ${stage.replaceAll('_', ' ')}${missingPapers ? ' - some papers pending' : ''}`,
        assigned_emp_id: staff.subsidy.empId, assigned_emp_name: staff.subsidy.name,
        state: 'Gujarat', email: x.email, city: 'Ahmedabad', monthly_bill: 1800 + (i * 211) % 5500,
        roof_type: ['Concrete', 'Metal sheet', 'Terrace'][i % 3], next_step: nextStep,
        applicant_name: x.name, applicant_phone: x.phone,
        doc_bill_status: stage === 'eligibility_checked' && i % 3 === 0 ? 'missing' : (i < 20 ? 'uploaded' : 'verified'),
        doc_aadhaar_status: i < 20 && i % 5 === 0 ? 'missing' : (i < 20 ? 'uploaded' : 'verified'),
        doc_passbook_status: stage === 'eligibility_checked' ? 'missing' : (missingPapers ? 'missing' : (i < 20 ? 'uploaded' : 'verified')),
        doc_tax_status: stage === 'eligibility_checked' ? 'missing' : (missingPapers ? 'missing' : (i < 20 ? 'uploaded' : 'verified')),
        created_at: tsOf(today, -(i % 25), '12:10:00'), is_demo: 1
      }, counts);
    }
    // Subsidy events for every demo application (tagged through the demo application rows above).
    {
      const [apps] = await c.query('SELECT id, stage FROM subsidy_applications WHERE application_no LIKE ?', ['DEMO-SUB-%']);
      for (const app of apps) {
        await put(c, 'subsidy_events', {
          application_id: app.id, actor_id: staff.subsidy.userId, event_type: 'created',
          details: JSON.stringify({ demo: true, stage: app.stage })
        }, counts);
      }
    }

    // 12 projects, 36 milestones, 24 payments so admin/accounts/operations pages show live figures.
    const projectStatuses = ['planning', 'procurement', 'structure_civil', 'electrical_install', 'discom_liaisoning', 'discom_inspection', 'commissioned', 'electrical_install', 'planning', 'discom_liaisoning', 'commissioned', 'procurement'];
    const projects = [];
    for (let i = 0; i < 12; i++) {
      const x = customers[i];
      const isDone = projectStatuses[i] === 'commissioned';
      const id = await put(c, 'projects', {
        project_code: `DEMO-PRJ-${String(i + 1).padStart(2, '0')}`,
        customer_id: x.userId, property_id: x.propertyId, system_size_kw: x.capacity,
        project_manager_id: staff.ops.empId, status: projectStatuses[i],
        progress_pct: isDone ? 100 : [15, 30, 45, 60, 75, 90][i % 6],
        start_date: dayOf(today, -(35 - i)), target_completion_date: dayOf(today, 10 + i * 2),
        actual_completion_date: isDone ? dayOf(today, -(2 + i % 5)) : null,
        notes: `[DEMO] ${x.capacity} kW project for ${x.name}, ${x.area.name}.`, is_demo: 1
      }, counts);
      projects.push({ id, x, isDone });
      const milestones = ['Advance received', 'Material dispatch', 'Installation complete'];
      for (let m = 0; m < 3; m++) {
        let mStatus = 'pending';
        if (isDone) mStatus = 'completed';
        else if (i % 6 >= m) mStatus = 'completed';
        else if (i % 6 === m - 1) mStatus = 'in_progress';
        await put(c, 'project_milestones', {
          project_id: id, milestone_order: m + 1, milestone_name: milestones[m], status: mStatus,
          target_date: dayOf(today, -20 + m * 10), completed_at: mStatus === 'completed' ? tsOf(today, -18 + m * 9, '14:00:00') : null,
          notes: `[DEMO] ${milestones[m]} for ${x.name}`, is_demo: 1
        }, counts);
      }
    }
    const paymentMilestones = ['advance_token', 'material_dispatch', 'installation_complete', 'net_metering_commissioning'];
    for (let i = 0; i < 24; i++) {
      const p = projects[i % projects.length];
      const milestone = paymentMilestones[i % paymentMilestones.length];
      const amount = Math.round(p.x.capacity * 62000 / 4 / 500) * 500;
      const isPending = i % 4 === 3;
      const status = isPending ? 'pending' : (i % 5 === 0 ? 'verified' : 'received');
      const payOffset = isPending ? 2 + (i % 5) : (i < 4 ? 0 : -(i % 12));
      await put(c, 'payments', {
        project_id: p.id, customer_id: p.x.userId, milestone_name: milestone, amount,
        payment_mode: ['upi', 'neft', 'rtgs', 'cheque'][i % 4], transaction_ref: `DEMO-PAY-${String(i + 1).padStart(4, '0')}`,
        payment_date: dayOf(today, payOffset), status,
        receipt_no: status === 'pending' ? null : `DEMO-RCPT-${String(i + 1).padStart(4, '0')}`,
        notes: `[DEMO] ${milestone.replaceAll('_', ' ')} payment for ${p.x.name}`, is_demo: 1
      }, counts);
    }

    // 8 quotations across draft, sent, accepted, rejected, linked to field visits with line items.
    const quoteStatuses = ['draft', 'draft', 'sent', 'sent', 'accepted', 'accepted', 'rejected', 'rejected'];
    for (let i = 0; i < 8; i++) {
      const x = customers[i], kw = x.capacity;
      const gross = kw * 62000;
      const subsidy = subsidyFor(kw);
      const net = gross - subsidy;
      const units = Math.round(kw * 4.2 * 365);
      const savings = Math.round(units * 8);
      const panelCount = Math.max(2, Math.ceil(kw * 1000 / 550));
      const visit = visits.find(v => v.x.userId === x.userId && v.status !== 'cancelled') || null;
      const status = quoteStatuses[i];
      const line1 = Math.round(gross * 0.55), line2 = Math.round(gross * 0.20), line3 = gross - line1 - line2;
      const quoteItems = [
        { item_name: `Solar PV modules ${panelCount} x 550W DCR`, description: '[DEMO] Mono PERC half-cut DCR approved modules', quantity: panelCount, unit: 'Nos', unit_price: Number((line1 / panelCount).toFixed(2)), line_total: line1 },
        { item_name: 'Grid-tied string inverter (IP65)', description: '[DEMO] String inverter with 5-year warranty', quantity: 1, unit: 'Nos', unit_price: line2, line_total: line2 },
        { item_name: 'Mounting structure, BOS & installation', description: '[DEMO] Galvanised structure, cabling, ACDB/DCDB, installation and commissioning', quantity: 1, unit: 'Set', unit_price: line3, line_total: line3 }
      ];
      const quoteId = await put(c, 'quotations', {
        quotation_no: `DEMO-QT-${String(i + 1).padStart(3, '0')}`, customer_id: x.userId, property_id: x.propertyId,
        booking_id: visit ? visit.bookingId : (bookings[i]?.id || null), field_visit_id: visit ? visit.id : null,
        created_by: staff.sales1.userId, created_by_name: staff.sales1.name,
        system_size_kw: kw, panel_count: panelCount,
        gross_amount: gross, subsidy_amount: subsidy, net_payable: net,
        subtotal: gross, discount_amount: 0, gst_percent: 0, gst_amount: 0, total_amount: gross,
        estimated_annual_units_kwh: units, estimated_annual_savings: savings,
        payback_years: Number((net / Math.max(1, savings)).toFixed(1)),
        status, valid_until: dayOf(today, 15 + i),
        notes: `[DEMO] Quotation for ${x.name}, ${kw} kW at ${x.area.name}.`,
        sent_at: status === 'draft' ? null : tsOf(today, -(i + 1), '14:00:00'),
        responded_at: ['accepted', 'rejected'].includes(status) ? tsOf(today, -(i + 1) + 1, '11:00:00') : null,
        emi_months: status === 'accepted' ? 12 : null,
        emi_monthly: status === 'accepted' ? Number((net / 12).toFixed(2)) : null,
        created_at: tsOf(today, -(i + 1), '13:00:00'), is_demo: 1
      }, counts);
      for (let k = 0; k < quoteItems.length; k++) {
        await put(c, 'quotation_items', { quotation_id: quoteId, sort_order: k + 1, ...quoteItems[k], is_demo: 1 }, counts);
      }
    }

    // 8 AMC contracts with visits due soon so technician workspace shows AMC due.
    for (let i = 0; i < 8; i++) {
      const x = customers[i];
      await put(c, 'amc_contracts', {
        customer_id: x.userId, solar_system_id: x.systemId,
        plan_name: i % 2 === 0 ? 'Plus AMC' : 'Basic AMC',
        start_date: dayOf(today, -(60 + i * 5)), end_date: dayOf(today, 305 - i * 5),
        annual_fee: i % 2 === 0 ? 4999 : 2999, visits_per_year: i % 2 === 0 ? 4 : 2,
        visits_completed: i % 3, next_scheduled_visit: dayOf(today, 3 + i * 3),
        status: 'active', is_demo: 1
      }, counts);
    }

    // 6 inventory items + 8 stock transactions.
    const invDefs = [
      ['DEMO-INV-001', '550W Mono PERC DCR Panel', 'solar_module', 'DemoSun', 85, 20, 'Nos', 14500],
      ['DEMO-INV-002', '5 kW String Inverter', 'inverter', 'DemoVolt', 12, 5, 'Nos', 32000],
      ['DEMO-INV-003', 'Galvanized mounting structure', 'structure_gi', 'DemoStruct', 40, 10, 'Set', 6500],
      ['DEMO-INV-004', '4 sq mm DC Solar Cable (100 m)', 'solar_cable', 'DemoCable', 16, 10, 'Roll', 7800],
      ['DEMO-INV-005', 'ACDB + DCDB switchgear box', 'switchgear_box', 'DemoSafe', 18, 8, 'Nos', 4200],
      ['DEMO-INV-006', 'Copper earthing kit', 'earthing_kit', 'DemoEarth', 22, 8, 'Kit', 3600]
    ];
    const inventoryIds = [];
    for (const [sku, item_name, category, brand, stock_qty, min_threshold_qty, unit, unit_cost] of invDefs) {
      const id = await put(c, 'inventory_items', {
        sku, item_name: `[DEMO] ${item_name}`, category, brand, specification: '[DEMO] Demo stock item',
        stock_qty, min_threshold_qty, unit, unit_cost, warehouse_location: '[DEMO] Central Store, Ahmedabad', is_demo: 1
      }, counts);
      inventoryIds.push(id);
    }
    for (let i = 0; i < 8; i++) {
      const p = projects[i % projects.length];
      await put(c, 'inventory_transactions', {
        item_id: inventoryIds[i % inventoryIds.length], project_id: p.id, tx_type: i % 3 === 0 ? 'stock_in' : 'allocated_to_project',
        qty: i % 3 === 0 ? 20 + i : 2 + (i % 4), notes: `[DEMO] ${i % 3 === 0 ? 'Stock inward' : 'Allocated to ' + p.x.name}`, created_by: staff.ops.userId,
        created_at: tsOf(today, -(i % 10), '14:30:00')
      }, counts);
    }

    // 24 tasks for operations/workspaces, with due dates today/tomorrow/overdue.
    const taskTitles = ['Check roof photos', 'Follow up with customer', 'Close service ticket', 'Review project progress', 'Send payment reminder', 'Verify subsidy papers', 'Confirm site visit', 'Update material dispatch', 'Check inverter report', 'Call new lead', 'Collect bank passbook', 'Review AMC visit'];
    for (let i = 0; i < 24; i++) {
      const s = STAFF[i % STAFF.length], st = staff[s.key], x = customers[i % 12];
      const status = i % 6 === 0 ? 'completed' : (i % 3 === 0 ? 'in_progress' : 'pending');
      await put(c, 'tasks', {
        emp_id: st.empId, emp_name: st.name, title: `[DEMO] ${taskTitles[i % taskTitles.length]} - ${x.name}`,
        description: `[DEMO] Demo task for ${st.designation} workspace.`, due_date: dayOf(today, i % 3 === 0 ? 0 : (i % 3 === 1 ? 1 : -(1 + (i % 4)))),
        status, created_by: createdBy || staff.ops.userId, is_demo: 1
      }, counts);
    }

    // Notifications for all staff and the 6 login customers, so bell dropdowns show data.
    const notifRecipients = [...STAFF.map(s => staff[s.key]), ...customers.slice(0, 6).map(x => ({ name: x.name, userId: x.userId }))];
    for (let i = 0; i < notifRecipients.length; i++) {
      const u = notifRecipients[i];
      await put(c, 'notifications', {
        user_id: u.userId, type: 'general', title: '[DEMO] Sample notification',
        message: `Demo update for ${u.name}. Real notifications are not marked Demo.`,
        read_at: i % 3 === 0 ? tsOf(today, 0, '09:00:00') : null, is_demo: 1
      }, counts);
    }

    counts.users = counts.users; // includes 12 staff + 60 customer accounts
    return {
      counts,
      staffLogins: STAFF.map(s => ({ name: s.name, phone: s.phone, role: s.role, designation: s.designation, password: DEMO_STAFF_PASSWORD })),
      customerLogins: customers.filter(x => x.login).map(x => ({ name: x.name, phone: x.phone, email: x.email, password: DEMO_CUSTOMER_PASSWORD }))
    };
  });

  return {
    success: true,
    today,
    counts: result.counts,
    demoUsers: { staff: result.staffLogins.length, customers: result.customerLogins.length },
    staffLogins: result.staffLogins,
    customerLogins: result.customerLogins,
    staffPassword: DEMO_STAFF_PASSWORD,
    customerPassword: DEMO_CUSTOMER_PASSWORD
  };
}

// Startup-safe demo seed: cheap check first; seeds only when the full demo set is absent.
// Never duplicates rows on restart because seedDemo() clears old demo rows inside one transaction.
async function ensureDemoData() {
  const [[c]] = await db.query("SELECT COUNT(*) n FROM users WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in' AND role='customer' AND is_demo=TRUE");
  const [[e]] = await db.query("SELECT COUNT(*) n FROM employees WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in' AND is_demo=TRUE");
  const customers = Number(c && c.n || 0), staff = Number(e && e.n || 0);
  if (customers >= 60 && staff >= 12) return { seeded: false, skipped: true, customers, staff };
  const out = await seedDemo();
  return { seeded: true, skipped: false, customers: 60, staff: 12, today: out.today, counts: out.counts };
}

module.exports = {
  seedDemo, cleanDemo, clearDemoTx, ensureDemoData,
  DEMO_STAFF: STAFF, DEMO_CUSTOMERS: CUSTOMERS,
  DEMO_STAFF_PASSWORD, DEMO_CUSTOMER_PASSWORD, DEMO_EMAIL_DOMAIN, DEMO_PHONE_PREFIX
};

if (require.main === module) {
  (async () => {
    try {
      if (process.argv.includes('--clean')) {
        const out = await cleanDemo();
        console.log(out.message);
      } else {
        const out = await seedDemo();
        console.log('Demo data seeded for ' + out.today + '.');
        console.log('Rows per table:');
        for (const [table, count] of Object.entries(out.counts)) console.log(`  ${table}: ${count}`);
        console.log(`Staff logins (${out.demoUsers.staff}) - password ${out.staffPassword}:`);
        for (const s of out.staffLogins) console.log(`  ${s.phone}  ${s.name}  ${s.designation}`);
        console.log(`Customer logins (${out.demoUsers.customers}) - password ${out.customerPassword}:`);
        for (const c of out.customerLogins) console.log(`  ${c.phone} / ${c.email}  ${c.name}`);
        console.log('Clean command: node scripts/seed-demo.js --clean');
      }
      process.exit(0);
    } catch (error) {
      console.error('Demo data command failed:', error.message);
      process.exit(1);
    }
  })();
}
