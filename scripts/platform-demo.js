// Platform v3 demo seed. Portable across MySQL and Postgres.
// Only rows tagged with the 90001 phone range + @demo.suryavayu.in email are cleared and re-created.
// Demo IoT devices have no readings or telemetry logs. All rows are marked is_demo.
const bcrypt = require('bcryptjs'), crypto = require('crypto');
const db = require('../config/db');
const { businessToday } = require('../middleware/validation');

const DEMO_STAFF_PASSWORD = 'DemoStaff-2026!';
const DEMO_CUSTOMER_PASSWORD = 'DemoCustomer-2026!';
const DEMO_STAFF = [
  { key: 'field', name: 'Rohit Kumar', phone: '9000100001', email: 'demo.rohit@demo.suryavayu.in', role: 'field_engineer', designation: 'Field Engineer', department: 'Field Operations', city: 'Ahmedabad', salary: 42000 },
  { key: 'sales', name: 'Pooja Shah', phone: '9000100002', email: 'demo.pooja@demo.suryavayu.in', role: 'sales_executive', designation: 'Sales Executive', department: 'Sales', city: 'Ahmedabad', salary: 38000 },
  { key: 'service', name: 'Vijay Jadhav', phone: '9000100003', email: 'demo.vijay@demo.suryavayu.in', role: 'service_technician', designation: 'Service Technician', department: 'Service', city: 'Surat', salary: 34000 },
  { key: 'ops', name: 'Anita Mehta', phone: '9000100004', email: 'demo.anita@demo.suryavayu.in', role: 'operations_manager', designation: 'Operations Manager', department: 'Operations', city: 'Ahmedabad', salary: 65000 },
  { key: 'accounts', name: 'Ramesh Iyer', phone: '9000100005', email: 'demo.ramesh@demo.suryavayu.in', role: 'accountant', designation: 'Accountant & Finance', department: 'Finance', city: 'Vadodara', salary: 48000 },
  { key: 'subsidy', name: 'Neha Trivedi', phone: '9000100006', email: 'demo.neha@demo.suryavayu.in', role: 'subsidy_officer', designation: 'Subsidy Officer', department: 'Subsidy', city: 'Ahmedabad', salary: 40000 }
];
const DEMO_CUSTOMERS = [
  { key: 'rakesh', name: 'Rakesh Sharma', phone: '9000100101', email: 'rakesh.sharma@demo.suryavayu.in', city: 'Ahmedabad' },
  { key: 'meena', name: 'Meena Patel', phone: '9000100102', email: 'meena.patel@demo.suryavayu.in', city: 'Gandhinagar' },
  { key: 'kiran', name: 'Kiran Joshi', phone: '9000100103', email: 'kiran.joshi@demo.suryavayu.in', city: 'Sanand' },
  { key: 'dinesh', name: 'Dinesh Patel', phone: '9000100104', email: 'dinesh.patel@demo.suryavayu.in', city: 'Ahmedabad' },
  { key: 'sonal', name: 'Sonal Patel', phone: '9000100105', email: 'sonal.patel@demo.suryavayu.in', city: 'Surat' },
  { key: 'amit', name: 'Amit Desai', phone: '9000100106', email: 'amit.desai@demo.suryavayu.in', city: 'Ahmedabad' },
  { key: 'nikunj', name: 'Nikunj Vora', phone: '9000100107', email: 'nikunj.vora@demo.suryavayu.in', city: 'Nadiad' },
  { key: 'sanjay', name: 'Sanjay Mehta', phone: '9000100108', email: 'sanjay.mehta@demo.suryavayu.in', city: 'Vadodara' }
];
function day(offset) { return new Date(Date.parse(businessToday() + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10); }
async function ins(c, table, row) { const cols = Object.keys(row); const [r] = await c.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map(k => row[k])); return r.insertId; }
async function safeDel(c, table, where, params) { try { await c.query(`DELETE FROM ${table} WHERE ${where}`, params); } catch (e) { if (!/no such table|ER_NO_SUCH_TABLE|42P01/.test(String(e.code || e.message))) throw e; } }
async function clearPlatformDemo() {
  const U = "SELECT id FROM users WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in' AND role IN ('customer','employee')";
  const E = "SELECT id FROM employees WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in'";
  return db.transaction(async c => {
    await safeDel(c, 'notifications', `user_id IN (${U})`, []);
    await safeDel(c, 'staff_access_requests', `email LIKE '%@demo.suryavayu.in' AND phone LIKE '90001%'`, []);
    await safeDel(c, 'subsidy_events', `application_id IN (SELECT id FROM subsidy_applications WHERE user_id IN (${U}))`, []);
    await safeDel(c, 'private_documents', `application_id IN (SELECT id FROM subsidy_applications WHERE user_id IN (${U}))`, []);
    await safeDel(c, 'subsidy_applications', `user_id IN (${U})`, []);
    await safeDel(c, 'support_tickets', `phone LIKE '90001%' OR user_id IN (${U})`, []);
    await safeDel(c, 'service_requests', `user_phone LIKE '90001%' OR user_id IN (${U})`, []);
    await safeDel(c, 'field_expenses', `emp_id IN (${E}) OR visit_id IN (SELECT id FROM field_visits WHERE emp_id IN (${E}))`, []);
    await safeDel(c, 'field_visits', `emp_id IN (${E})`, []);
    await safeDel(c, 'employee_work_entries', `emp_id IN (${E})`, []);
    await safeDel(c, 'tasks', `emp_id IN (${E})`, []);
    await safeDel(c, 'customer_engineer_assignments', `employee_id IN (${E}) OR customer_id IN (${U})`, []);
    await safeDel(c, 'amc_contracts', `customer_id IN (${U})`, []);
    await safeDel(c, 'payments', `customer_id IN (${U})`, []);
    await safeDel(c, 'project_milestones', `project_id IN (SELECT id FROM projects WHERE customer_id IN (${U}))`, []);
    await safeDel(c, 'projects', `customer_id IN (${U})`, []);
    await safeDel(c, 'quotations', `customer_id IN (${U})`, []);
    await safeDel(c, 'performance_alerts', `solar_system_id IN (SELECT id FROM solar_systems WHERE customer_id IN (${U}))`, []);
    await safeDel(c, 'solar_readings', `solar_system_id IN (SELECT id FROM solar_systems WHERE customer_id IN (${U})) OR device_id LIKE 'SV_DEMO_%'`, []);
    await safeDel(c, 'iot_telemetry_logs', `device_id LIKE 'SV_DEMO_%'`, []);
    await safeDel(c, 'iot_devices', `device_id LIKE 'SV_DEMO_%' OR customer_id IN (${U})`, []);
    await safeDel(c, 'solar_systems', `customer_id IN (${U})`, []);
    await safeDel(c, 'deals', `assigned_rep_id IN (${E}) OR customer_id IN (${U})`, []);
    await safeDel(c, 'leads', `phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in'`, []);
    await safeDel(c, 'inventory_transactions', `item_id IN (SELECT id FROM inventory_items WHERE sku LIKE 'DEMOV3-%')`, []);
    await safeDel(c, 'inventory_items', `sku LIKE 'DEMOV3-%'`, []);
    await safeDel(c, 'customer_notes', `customer_id IN (${U})`, []);
    await safeDel(c, 'customer_properties', `user_id IN (${U})`, []);
    await safeDel(c, 'bookings', `user_id IN (${U})`, []);
    await safeDel(c, 'employees', `phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in'`, []);
    await safeDel(c, 'users', `phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in' AND role IN ('customer','employee')`, []);
  });
}
async function seedPlatformDemo() {
  // Remove the three old test audit leads requested by the owner.
  await db.query("DELETE FROM leads WHERE (phone='9000000091' AND name='Buffy Test Audit') OR (phone='9000000092' AND name='2') OR (phone='9000000093' AND name='3')");
  await clearPlatformDemo();
  const staffHash = await bcrypt.hash(DEMO_STAFF_PASSWORD, 12), customerHash = await bcrypt.hash(DEMO_CUSTOMER_PASSWORD, 12);
  const out = await db.transaction(async c => {
    const [[boss]] = await c.query("SELECT id,name FROM users WHERE role='boss' ORDER BY id LIMIT 1");
    const staff = {};
    for (const s of DEMO_STAFF) {
      const userId = await ins(c, 'users', { name: s.name, phone: s.phone, email: s.email, role: 'employee', password: staffHash, auth_version: 1, is_demo: 1 });
      const empId = await ins(c, 'employees', { user_id: userId, name: s.name, phone: s.phone, email: s.email, department: s.department, designation: s.designation, city: s.city, salary: s.salary, active: 1, must_change_password: 0, work_role: s.role, is_demo: 1 });
      staff[s.key] = { userId, empId, ...s };
    }
    const cust = {};
    for (const x of DEMO_CUSTOMERS) {
      const userId = await ins(c, 'users', { name: x.name, phone: x.phone, email: x.email, role: 'customer', password: customerHash, state: 'Gujarat', auth_version: 1, is_demo: 1 });
      cust[x.key] = { userId, ...x };
    }
    await ins(c, 'staff_access_requests', { name: 'Demo Pending Staff', phone: '9000199999', email: 'pending.staff@demo.suryavayu.in', city: 'Rajkot', password_hash: staffHash, requested_designation: 'Field Engineer', status: 'pending' }).catch(() => {});
    const prop = {};
    for (const [key, customer, city, name, bill] of [['rakesh', 'rakesh', 'Ahmedabad', 'Shanti Niketan Villa', 3500], ['meena', 'meena', 'Gandhinagar', 'Meena Bungalow', 4200], ['amit', 'amit', 'Ahmedabad', 'Desai Rooftop Home', 2753], ['sonal', 'sonal', 'Surat', 'Sonal Residence', 3100], ['kiran', 'kiran', 'Sanand', 'Joshi House', 2400]]) {
      prop[key] = await ins(c, 'customer_properties', { user_id: cust[customer].userId, property_name: `[DEMO] ${name}`, property_type: 'residential', address: `[DEMO] ${key} address, ${city}`, city, state: 'Gujarat', pincode: '380015', roof_area_sqft: 1200, monthly_bill: bill, consumer_no: `DEMO-TP-${key}`, discom: 'Torrent Power', is_demo: 1 });
    }
    for (const k of ['rakesh', 'meena', 'amit', 'sonal', 'kiran', 'dinesh']) await ins(c, 'customer_engineer_assignments', { customer_id: cust[k].userId, employee_id: staff.field.empId, assigned_by: boss?.id || null, status: 'active' });
    for (const k of ['dinesh', 'sonal', 'amit']) await ins(c, 'customer_engineer_assignments', { customer_id: cust[k].userId, employee_id: staff.ops.empId, assigned_by: boss?.id || null, status: 'active' });

    // Leads and deals
    const leadDefs = [['Rakesh Sharma', 'rakesh', 'new'], ['Pooja Trivedi', null, 'contacted'], ['Manish Solanki', null, 'scheduled'], ['Kavita Bhatt', null, 'completed'], ['Jignesh Thakkar', null, 'rejected']];
    for (let i = 0; i < leadDefs.length; i++) {
      const [name, ck, status] = leadDefs[i], phone = '90001002' + String(i + 1).padStart(2, '0'), email = `lead${i + 1}@demo.suryavayu.in`;
      await ins(c, 'leads', { name: `[DEMO] ${name}`, phone, email, state: 'Gujarat', status, is_demo: 1 });
      if (i < 4) await ins(c, 'deals', { lead_id: null, customer_id: ck ? cust[ck].userId : null, title: `[DEMO] ${name} rooftop solar`, deal_value: 186000 + i * 30000, proposed_kw: 3 + i, stage: i === 0 ? 'closed_won' : i === 1 ? 'proposal_sent' : i === 2 ? 'negotiation' : 'site_audit_scheduled', assigned_rep_id: staff.sales.empId, next_followup_date: day(i - 1), notes: 'Demo opportunity for sales pipeline testing', is_demo: 1 });
    }

    // Bookings and field visits
    const bookingDefs = [
      ['rakesh', '3 kW rooftop', 0, '09:00 AM', 'approved', 'rakesh'],
      ['meena', '5 kW rooftop', 1, '11:00 AM', 'pending', 'meena'],
      ['kiran', '2 kW rooftop', 2, '10:00 AM', 'pending', 'kiran'],
      ['amit', '3 kW rooftop', 0, '02:00 PM', 'approved', 'amit'],
      ['sonal', '3 kW rooftop', -1, '10:00 AM', 'completed', 'sonal'],
      ['dinesh', '5 kW rooftop', 3, '03:00 PM', 'assigned', 'dinesh'],
      ['nikunj', '10 kW commercial', 4, '11:00 AM', 'pending', 'nikunj'],
      ['sanjay', '3 kW rooftop', 1, '04:00 PM', 'pending', 'sanjay']
    ];
    const bookings = {};
    for (let i = 0; i < bookingDefs.length; i++) {
      const [ck, req, offset, time, status, pk] = bookingDefs[i], cu = cust[ck];
      bookings[ck] = await ins(c, 'bookings', { user_id: cu.userId, user_name: cu.name, user_phone: cu.phone, user_email: cu.email, service: 'Solar Panels', visit_date: day(offset), visit_time: time, address: `[DEMO] ${ck} address`, city: cu.city, state: 'Gujarat', pincode: '380015', property_type: ck === 'nikunj' ? 'Commercial' : 'Residential', electricity_bill: 2753, solar_requirement: req, notes: 'Demo booking for testing', status, assigned_to: ['approved', 'assigned', 'completed'].includes(status) ? (ck === 'dinesh' ? staff.service.empId : staff.field.empId) : null, assigned_name: ['approved', 'assigned', 'completed'].includes(status) ? (ck === 'dinesh' ? staff.service.name : staff.field.name) : null, booking_reference: `DEMOV3-BK-${i + 1}`, is_demo: 1 });
    }
    const visits = [];
    for (const [ck, offset, status, purpose] of [['rakesh', 0, 'assigned', 'Site solar feasibility audit'], ['amit', 0, 'arrived', 'Roof and meter inspection'], ['sonal', -1, 'completed', 'Post-installation inspection'], ['meena', 1, 'assigned', 'Site survey for 5 kW rooftop']]) {
      const cu = cust[ck]; const id = await ins(c, 'field_visits', { booking_id: bookings[ck], user_id: cu.userId, property_id: prop[ck] || null, emp_id: staff.field.empId, scheduled_date: day(offset), scheduled_time: offset === 0 ? '09:00 AM' : '11:00 AM', status, visit_purpose: purpose, roof_type: 'Concrete', roof_condition: 'good', customer_notes: 'Demo visit generated for testing', followup_recommendation: 'Proceed with proposal', is_demo: 1 });
      visits.push({ id, ck });
    }
    const vToday = visits.find(v => v.ck === 'amit') || visits[0];
    await ins(c, 'field_expenses', { visit_id: vToday.id, emp_id: staff.field.empId, category: 'fuel', amount: 210, distance_km: 14, description: '[DEMO] Petrol for today site visits at ₹15/km', status: 'approved', is_demo: 1 });
    await ins(c, 'field_expenses', { visit_id: visits[0].id, emp_id: staff.field.empId, category: 'food', amount: 120, distance_km: 0, description: '[DEMO] Lunch during field visits', status: 'pending', is_demo: 1 });
    await ins(c, 'field_expenses', { visit_id: visits[2].id, emp_id: staff.field.empId, category: 'travel_km', amount: 150, distance_km: 10, description: '[DEMO] Travel for yesterday inspection', status: 'approved', is_demo: 1 });

    // Staff work entries: some sent today, one pending
    const work = [
      [staff.field, 'site_visit', 'Two site visits completed', 'Rakesh Sharma', 'Visited Rakesh Sharma and Amit Desai. Roof photos uploaded.', null, 34, 0],
      [staff.field, 'petrol', 'Petrol for 34 km', null, 'Field travel today at ₹15/km', 510, 34, 0],
      [staff.sales, 'work_note', 'Today calls completed', 'Meena Patel', 'Five customer calls completed. One booking follow-up done.', null, null, 0],
      [staff.sales, 'booking', 'Booking done for Meena Patel', 'Meena Patel', 'Booking confirmed for 5 kW rooftop.', 186000, null, 0],
      [staff.accounts, 'payment', 'Payments entered today', 'Rakesh Sharma', 'Recorded received and pending payments.', 54000, null, 0],
      [staff.ops, 'work_note', 'Work board updated', null, 'Assigned two visits and checked project progress.', null, null, 0],
      [staff.subsidy, 'work_note', 'Papers checked', 'Dinesh Patel', 'Checked subsidy papers and updated next steps.', null, null, 0]
    ];
    for (const [s, type, title, cname, desc, amount, dist, offset] of work) await ins(c, 'employee_work_entries', { emp_id: s.empId, user_id: s.userId, entry_type: type, title, customer_name: cname, description: desc, amount, distance_km: dist, work_date: day(offset), is_demo: 1 });
    await ins(c, 'employee_work_entries', { emp_id: staff.service.empId, user_id: staff.service.userId, entry_type: 'work_note', title: 'Yesterday service visit closed', customer_name: 'Sonal Patel', description: 'Closed inverter check after cleaning.', work_date: day(-1), is_demo: 1 });

    // Service and support tickets
    const serviceDefs = [
      ['rakesh', 'Inverter check', 'Inverter shows error 03', 'emergency', 'assigned', staff.service.empId, staff.service.name, 0],
      ['dinesh', 'Panel cleaning', 'Panels need cleaning after dust', 'medium', 'pending', null, null, -1],
      ['meena', 'Annual maintenance', 'AMC visit requested', 'high', 'in_progress', staff.service.empId, staff.service.name, 0],
      ['sonal', 'Inverter repair', 'Inverter fan noisy', 'low', 'completed', staff.service.empId, staff.service.name, -3]
    ];
    for (let i = 0; i < serviceDefs.length; i++) {
      const [ck, type, desc, priority, status, assignedTo, assignedName, offset] = serviceDefs[i], cu = cust[ck];
      await ins(c, 'service_requests', { ticket_number: `DEMOV3-SR-${i + 1}`, user_id: cu.userId, user_name: cu.name, user_phone: cu.phone, user_email: cu.email, type, category: type, description: `[DEMO] ${desc}`, address: `[DEMO] ${ck} address`, preferred_date: day(offset), preferred_time: '10:00 AM', status, priority, source: 'customer', assigned_to: assignedTo, assigned_name: assignedName, technician_diagnosis: status === 'completed' ? 'Demo diagnosis recorded' : null, technician_notes: status === 'completed' ? 'Demo service completed' : null, resolved_at: status === 'completed' ? `${day(offset)} 12:00:00` : null, is_demo: 1 });
    }
    const supportDefs = [
      ['amit', 'technical', 'high', 'open', 'Device offline at home', 'No reading from my panel monitor since yesterday.', 0],
      ['sonal', 'billing', 'medium', 'open', 'Bill not reduced after net meter', 'My bill is still high after solar installation.', -1],
      ['sanjay', 'subsidy', 'medium', 'in_progress', 'Subsidy bank details missing', 'Need help to update bank details.', -2],
      ['rakesh', 'general', 'low', 'resolved', 'Thank you for the visit', 'The site visit was helpful.', -4]
    ];
    for (let i = 0; i < supportDefs.length; i++) {
      const [ck, category, priority, status, subject, message, offset] = supportDefs[i], cu = cust[ck];
      await ins(c, 'support_tickets', { ticket_ref: `DEMOV3-SP-${i + 1}`, user_id: cu.userId, name: cu.name, phone: cu.phone, email: cu.email, category, priority, subject: `[DEMO] ${subject}`, message: `[DEMO] ${message}`, status, assigned_to: category === 'subsidy' ? staff.subsidy.empId : null, assigned_name: category === 'subsidy' ? staff.subsidy.name : null, is_demo: 1 });
    }

    // Solar systems, historical sample daily readings, alerts, devices with no live readings
    const systems = [];
    for (const [ck, cap, expected] of [['rakesh', 3, 12], ['meena', 5, 20], ['amit', 3, 12]]) {
      const id = await ins(c, 'solar_systems', { customer_id: cust[ck].userId, capacity_kw: cap, install_date: day(-120), expected_daily_kwh: expected, status: 'active', is_demo: 1 });
      systems.push({ id, ck, cap });
    }
    for (const sys of systems.slice(0, 2)) {
      for (let i = 1; i <= 30; i++) await ins(c, 'solar_readings', { solar_system_id: sys.id, reading_date: day(-i), production_kwh: Number((sys.cap * (0.5 + ((i * 37) % 10) / 100) * 4).toFixed(2)), consumption_kwh: Number((sys.cap * 3.2 + ((i * 13) % 7)).toFixed(2)), source: 'manual', is_demo: 1 });
    }
    await ins(c, 'performance_alerts', { solar_system_id: systems[0].id, performance_pct: 72, threshold_pct: 80, window_days: 5, message: '[DEMO] Average output is below the configured threshold. Please check panel cleaning.', status: 'open', is_demo: 1 });
    await ins(c, 'performance_alerts', { solar_system_id: systems[1].id, performance_pct: 76, threshold_pct: 80, window_days: 5, message: '[DEMO] Output dipped this week. A service visit is suggested.', status: 'notified', is_demo: 1 });
    const deviceDefs = [['rakesh', 'SV_DEMO_01', 'Rakesh rooftop monitor', 3], ['meena', 'SV_DEMO_02', 'Meena rooftop monitor', 5], ['kiran', 'SV_DEMO_03', 'Kiran rooftop monitor', 2], ['dinesh', 'SV_DEMO_04', 'Dinesh rooftop monitor', 5], ['sonal', 'SV_DEMO_05', 'Sonal rooftop monitor', 3], ['amit', 'SV_DEMO_06', 'Amit rooftop monitor', 3], ['amit', 'SV_DEMO_07', 'Amit terrace monitor 2', 3], ['sanjay', 'SV_DEMO_08', 'Sanjay rooftop monitor', 3]];
    for (const [ck, deviceId, name, cap] of deviceDefs) {
      await ins(c, 'iot_devices', { device_id: deviceId, device_name: `[DEMO] ${name}`, device_key: 'REDACTED', device_key_hash: crypto.createHash('sha256').update('demo-v3-' + deviceId).digest('hex'), mode: 'hardware', connection_status: 'disconnected', status: 'offline', health: 'offline', capacity_kw: cap, customer_id: cust[ck].userId, label: `[DEMO] ${name}`, last_seen: null, is_demo: 1 });
    }
    await ins(c, 'amc_contracts', { customer_id: cust.rakesh.userId, solar_system_id: systems[0].id, plan_name: 'Plus AMC', start_date: day(-60), end_date: day(305), annual_fee: 4999, visits_per_year: 4, visits_completed: 1, next_scheduled_visit: day(5), status: 'active', is_demo: 1 });
    await ins(c, 'amc_contracts', { customer_id: cust.meena.userId, solar_system_id: systems[1].id, plan_name: 'Basic AMC', start_date: day(-30), end_date: day(335), annual_fee: 2999, visits_per_year: 2, visits_completed: 0, next_scheduled_visit: day(12), status: 'active', is_demo: 1 });

    // Subsidy files across stages
    const subDefs = [
      ['dinesh', 'disbursed', 78000, 78000, 'Payment credited to bank', 'Closed'],
      ['rakesh', 'document_review', 78000, null, 'Bank passbook photo pending', 'Collect bank passbook photo'],
      ['meena', 'portal_application', 78000, null, 'Applied on national portal', 'Feasibility call from DISCOM'],
      ['kiran', 'installation_commissioning', 60000, null, 'System installed', 'Request net meter'],
      ['amit', 'meter_installation', 78000, null, 'Net meter installed', 'Wait for inspection'],
      ['nikunj', 'rejected', 0, null, 'Commercial connection is not eligible for household subsidy', 'Explain rule to customer'],
      ['sanjay', 'eligibility_checked', 78000, null, 'Papers received', 'Verify electricity bill']
    ];
    for (let i = 0; i < subDefs.length; i++) {
      const [ck, stage, est, appr, notes, next] = subDefs[i], cu = cust[ck], kw = ck === 'kiran' ? 2 : ck === 'nikunj' ? 10 : 3;
      const appId = await ins(c, 'subsidy_applications', { user_id: cu.userId, application_no: `DEMOV3-SUB-${i + 1}`, consumer_no: `DEMO-TP-${1000 + i}`, discom: 'Torrent Power', sanctioned_load_kw: kw, proposed_kw: kw, category: ck === 'nikunj' ? 'commercial' : 'residential', stage, estimated_subsidy: est, approved_subsidy: appr, review_notes: `[DEMO] ${notes}`, assigned_emp_id: stage === 'rejected' ? (boss?.id || staff.subsidy.empId) : staff.subsidy.empId, assigned_emp_name: stage === 'rejected' ? (boss?.name || staff.subsidy.name) : staff.subsidy.name, state: 'Gujarat', email: cu.email, city: cu.city, monthly_bill: 2753, roof_type: 'Concrete', next_step: next, applicant_name: cu.name, applicant_phone: cu.phone, doc_bill_status: stage === 'eligibility_checked' ? 'uploaded' : 'verified', doc_aadhaar_status: stage === 'eligibility_checked' ? 'uploaded' : 'verified', doc_passbook_status: ['eligibility_checked', 'document_review'].includes(stage) ? 'missing' : 'verified', doc_tax_status: ['eligibility_checked', 'document_review'].includes(stage) ? 'missing' : 'verified', is_demo: 1 });
      await ins(c, 'subsidy_events', { application_id: appId, actor_id: staff.subsidy.userId, event_type: 'created', details: JSON.stringify({ demo: true, stage }) });
    }

    // Projects, milestones, payments, inventory
    const projects = [];
    for (let i = 0; i < 3; i++) {
      const ck = ['rakesh', 'meena', 'sonal'][i], cu = cust[ck];
      const id = await ins(c, 'projects', { project_code: `DEMOV3-PRJ-${i + 1}`, customer_id: cu.userId, property_id: prop[ck]?.id || null, system_size_kw: [3, 5, 3][i], project_manager_id: staff.ops.empId, status: ['electrical_install', 'discom_liaisoning', 'commissioned'][i], progress_pct: [65, 40, 100][i], start_date: day(-20 + i * 3), target_completion_date: day(15 - i * 2), notes: '[DEMO] Project for testing', is_demo: 1 });
      projects.push({ id, ck });
      for (let m = 1; m <= 3; m++) await ins(c, 'project_milestones', { project_id: id, milestone_order: m, milestone_name: ['Advance received', 'Material dispatch', 'Installation complete'][m - 1], status: m <= [2, 1, 3][i] ? 'completed' : 'pending', target_date: day(-10 + m * 5), notes: '[DEMO] milestone', is_demo: 1 });
    }
    const payDefs = [
      ['rakesh', 'advance_token', 54000, 'received', 0], ['rakesh', 'material_dispatch', 86000, 'pending', -2], ['meena', 'advance_token', 40000, 'verified', 0], ['meena', 'material_dispatch', 60000, 'pending', 0], ['sonal', 'installation_complete', 108000, 'received', -1], ['sonal', 'net_metering_commissioning', 26000, 'pending', 0]
    ];
    for (let i = 0; i < payDefs.length; i++) {
      const [ck, milestone, amount, status, offset] = payDefs[i], pr = projects.find(p => p.ck === ck) || projects[0];
      await ins(c, 'payments', { project_id: pr.id, customer_id: cust[ck].userId, milestone_name: milestone, amount, payment_mode: 'upi', transaction_ref: `DEMOV3-PAY-${i + 1}`, payment_date: day(offset), status, receipt_no: status === 'pending' ? null : `DEMOV3-RCPT-${i + 1}`, notes: '[DEMO] payment row', is_demo: 1 });
    }
    const invDefs = [['DEMOV3-INV-001', '550W Mono PERC DCR Panel', 'solar_module', 'DemoSun', 85, 20, 'Nos', 14500], ['DEMOV3-INV-002', '5 kW String Inverter', 'inverter', 'DemoVolt', 12, 5, 'Nos', 32000], ['DEMOV3-INV-003', 'Galvanized mounting structure', 'structure_gi', 'DemoStruct', 40, 10, 'Set', 6500], ['DEMOV3-INV-004', '4 sq mm DC Solar Cable (100 m)', 'solar_cable', 'DemoCable', 16, 10, 'Roll', 7800], ['DEMOV3-INV-005', 'ACDB + DCDB switchgear box', 'switchgear_box', 'DemoSafe', 18, 8, 'Nos', 4200]];
    for (const [sku, item_name, category, brand, stock_qty, min_threshold_qty, unit, unit_cost] of invDefs) await ins(c, 'inventory_items', { sku, item_name: `[DEMO] ${item_name}`, category, brand, specification: 'Demo stock item', stock_qty, min_threshold_qty, unit, unit_cost, warehouse_location: '[DEMO] Central Store, Ahmedabad', is_demo: 1 });

    // Tasks and notifications
    const taskDefs = [[staff.field, 'Check roof photos for Rakesh Sharma', 'pending', 0], [staff.sales, 'Follow up with Meena Patel', 'pending', 0], [staff.service, 'Close inverter ticket DEMOV3-SR-1', 'in_progress', 0], [staff.ops, 'Review project DEMOV3-PRJ-1', 'pending', 0], [staff.accounts, 'Send pending payment reminders', 'pending', 0], [staff.subsidy, 'Verify subsidy papers for Dinesh Patel', 'pending', 0]];
    for (const [s, title, status, offset] of taskDefs) await ins(c, 'tasks', { emp_id: s.empId, emp_name: s.name, title: `[DEMO] ${title}`, description: 'Demo task for role workspace testing', due_date: day(offset + 1), status, created_by: boss?.id || staff.ops.userId, is_demo: 1 });
    for (const u of [staff.field, staff.sales, staff.service, staff.ops, staff.accounts, staff.subsidy]) await ins(c, 'notifications', { user_id: u.userId, type: 'general', title: '[DEMO] Sample notification', message: `Demo update for ${u.name}. Real notifications are not marked Demo.`, is_demo: 1 });
    return { staff: Object.keys(staff).length, customers: Object.keys(cust).length, devices: deviceDefs.length };
  });
  return { ...out, staffPassword: DEMO_STAFF_PASSWORD, customerPassword: DEMO_CUSTOMER_PASSWORD };
}
module.exports = { seedPlatformDemo, clearPlatformDemo, DEMO_STAFF, DEMO_CUSTOMERS, DEMO_STAFF_PASSWORD, DEMO_CUSTOMER_PASSWORD };
