require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../config/db');

async function seedRichData() {
  console.log('Seeding rich demo data for SuryaVayu Clean Energy OS...');
  const adminPass = await bcrypt.hash('Admin-Secure-2026', 12);
  const customerPass = await bcrypt.hash('Customer-Pass-2026', 12);
  const employeePass = await bcrypt.hash('Employee-Pass-2026', 12);

  // 0. Ensure executive admin accounts exist
  await db.query(`
    INSERT INTO users (name, phone, role, password, auth_version)
    VALUES ('SuryaVayu Executive Admin', '9484855042', 'boss', ?, 1)
    ON DUPLICATE KEY UPDATE name=VALUES(name), password=VALUES(password), role='boss'
  `, [adminPass]);
  await db.query(`
    INSERT INTO users (name, phone, role, password, auth_version)
    VALUES ('SuryaVayu Executive Admin (Backup)', '9876543210', 'boss', ?, 1)
    ON DUPLICATE KEY UPDATE name=VALUES(name), password=VALUES(password), role='boss'
  `, [adminPass]);

  // 1. Ensure staff accounts exist
  const employeesData = [
    { name: 'Vikram Patel', phone: '9876543211', designation: 'Sales Executive', dept: 'Sales', city: 'Ahmedabad' },
    { name: 'Arjun Sharma', phone: '9876543212', designation: 'Service Technician', dept: 'Service', city: 'Surat' },
    { name: 'Neha Gupta', phone: '9876543213', designation: 'Operations Manager', dept: 'Operations', city: 'Ahmedabad' },
    { name: 'Ramesh Shah', phone: '9876543214', designation: 'Accountant', dept: 'Finance', city: 'Vadodara' },
    { name: 'Karan Mehta', phone: '9876543215', designation: 'Field Engineer', dept: 'Field', city: 'Rajkot' }
  ];

  const empMap = {};
  for (const emp of employeesData) {
    await db.query(`
      INSERT INTO users (name, phone, role, password, auth_version)
      VALUES (?, ?, 'employee', ?, 1)
      ON DUPLICATE KEY UPDATE name=VALUES(name), password=VALUES(password), role='employee'
    `, [emp.name, emp.phone, employeePass]);

    const [[u]] = await db.query('SELECT id FROM users WHERE phone=?', [emp.phone]);
    await db.query(`
      INSERT INTO employees (user_id, name, phone, designation, department, city, salary, active, must_change_password)
      VALUES (?, ?, ?, ?, ?, ?, 48000, 1, 0)
      ON DUPLICATE KEY UPDATE name=VALUES(name), designation=VALUES(designation), department=VALUES(department), city=VALUES(city), active=1, must_change_password=0
    `, [u.id, emp.name, emp.phone, emp.designation, emp.dept, emp.city]);

    const [[e]] = await db.query('SELECT id FROM employees WHERE user_id=?', [u.id]);
    empMap[emp.designation] = { userId: u.id, empId: e.id, name: emp.name };
  }

  // 2. Customers
  const customers = [
    { name: 'Rajesh Kumar', phone: '9876543200', email: 'rajesh.kumar@example.com', state: 'Gujarat' },
    { name: 'Sunita Sharma', phone: '9876543220', email: 'sunita.sharma@example.com', state: 'Gujarat' },
    { name: 'Anand Patel', phone: '9876543230', email: 'anand.patel@example.com', state: 'Gujarat' },
    { name: 'Meera Deshmukh', phone: '9876543240', email: 'meera.d@example.com', state: 'Maharashtra' }
  ];

  const custMap = {};
  for (const c of customers) {
    await db.query(`
      INSERT INTO users (name, phone, email, role, password, state, auth_version)
      VALUES (?, ?, ?, 'customer', ?, ?, 1)
      ON DUPLICATE KEY UPDATE name=VALUES(name), email=VALUES(email), role='customer', state=VALUES(state)
    `, [c.name, c.phone, c.email, customerPass, c.state]);

    const [[u]] = await db.query('SELECT id FROM users WHERE phone=?', [c.phone]);
    custMap[c.name] = { id: u.id, phone: c.phone, email: c.email };
  }

  // 3. Customer Properties
  const rajeshId = custMap['Rajesh Kumar'].id;
  const sunitaId = custMap['Sunita Sharma'].id;
  const anandId = custMap['Anand Patel'].id;

  await db.query(`
    INSERT INTO customer_properties (user_id, property_name, property_type, address, city, state, pincode, monthly_bill)
    VALUES 
    (?, 'Shanti Niketan Villa', 'residential', 'Plot 42, Sunrise Enclave, Bodakdev', 'Ahmedabad', 'Gujarat', '380054', 3500),
    (?, 'Sharma Family Residence', 'residential', 'B-12, Green Park Avenue, Vesu', 'Surat', 'Gujarat', '395007', 4200),
    (?, 'Patel Industrial Workshop', 'commercial', 'Shed 18, GIDC Makarpura', 'Vadodara', 'Gujarat', '390010', 14500)
    ON DUPLICATE KEY UPDATE property_name=VALUES(property_name), monthly_bill=VALUES(monthly_bill)
  `, [rajeshId, sunitaId, anandId]);

  const [props] = await db.query('SELECT id, user_id, address FROM customer_properties');
  const propRajesh = props.find(p => p.user_id === rajeshId)?.id || 1;
  const propSunita = props.find(p => p.user_id === sunitaId)?.id || 2;
  const propAnand = props.find(p => p.user_id === anandId)?.id || 3;

  // 4. Solar System for Rajesh Kumar
  await db.query(`
    INSERT INTO solar_systems (customer_id, capacity_kw, install_date, expected_daily_kwh, status)
    VALUES (?, 5.0, '2026-08-15', 22.5, 'active')
    ON DUPLICATE KEY UPDATE capacity_kw=5.0, status='active'
  `, [rajeshId]);

  // IoT Device for Rajesh Kumar
  await db.query(`
    INSERT INTO iot_devices (device_id, customer_id, mode, capacity_kw, device_key_hash)
    VALUES ('SV-IOT-GUJ-001', ?, 'hardware', 5.0, 'f69c704f479a40a8')
    ON DUPLICATE KEY UPDATE mode='hardware', capacity_kw=5.0
  `, [rajeshId]);

  await db.query(`
    INSERT INTO iot_telemetry_logs (device_id, voltage, current_amps, power_kw, energy_today_kwh, battery_soc, panel_temp, inverter_temp)
    VALUES ('SV-IOT-GUJ-001', 234.5, 16.2, 3.80, 18.40, 92.0, 41.5, 46.2)
  `);

  // 5. Bookings
  const karan = empMap['Field Engineer'];
  await db.query(`
    INSERT INTO bookings 
    (booking_reference, user_id, user_name, user_phone, user_email, service, visit_date, visit_time, address, city, state, pincode, property_type, solar_requirement, electricity_bill, notes, status, property_id, audit_type, admin_review_status, assigned_to, assigned_name)
    VALUES 
    ('SV-BK-2026-00001', ?, 'Rajesh Kumar', '9876543200', 'rajesh.kumar@example.com', 'Solar Rooftop 5kW', '2026-11-10', '10:00 AM', 'Plot 42, Sunrise Enclave, Bodakdev', 'Ahmedabad', 'Gujarat', '380054', 'Residential', '5 kW Grid-Tie', 3500, 'Audit completed. Roof in good shape.', 'completed', ?, 'new_audit', 'not_required', ?, ?),
    ('SV-BK-2026-00002', ?, 'Sunita Sharma', '9876543220', 'sunita.sharma@example.com', 'Solar Rooftop 3kW', '2026-11-25', '11:00 AM', 'B-12, Green Park Avenue, Vesu', 'Surat', 'Gujarat', '395007', 'Residential', '3 kW Mono PERC', 4200, 'Customer requesting PM Surya Ghar ₹78,000 subsidy guidance.', 'assigned', ?, 'new_audit', 'not_required', ?, ?),
    ('SV-BK-2026-00003', ?, 'Anand Patel', '9876543230', 'anand.patel@example.com', 'Commercial Solar 15kW', '2026-11-26', '02:00 PM', 'Shed 18, GIDC Makarpura', 'Vadodara', 'Gujarat', '390010', 'Commercial', '15 kW Industrial Solar', 14500, 'Factory roof. Needs heavy-duty mounting structure.', 'pending', ?, 'new_audit', 'pending_review', NULL, NULL),
    ('SV-BK-2026-00004', ?, 'Meera Deshmukh', '9876543240', 'meera.d@example.com', 'Hybrid Solar + Battery 4kW', '2026-11-27', '03:00 PM', 'Flat 402, Green Meadows', 'Pune', 'Maharashtra', '411038', 'Residential', '4 kW Hybrid', 5100, 'Frequent power cuts. High battery storage requirement.', 'pending', NULL, 'new_audit', 'pending_review', NULL, NULL)
    ON DUPLICATE KEY UPDATE status=VALUES(status), assigned_name=VALUES(assigned_name)
  `, [rajeshId, propRajesh, karan.empId, karan.name, sunitaId, propSunita, karan.empId, karan.name, anandId, propAnand, custMap['Meera Deshmukh'].id]);

  const [[bk1]] = await db.query("SELECT id FROM bookings WHERE booking_reference='SV-BK-2026-00001'");

  // 6. Field Visit Report for Karan Mehta
  if (bk1) {
    await db.query(`
      INSERT INTO field_visits 
      (booking_id, user_id, property_id, emp_id, scheduled_date, scheduled_time, status, checkin_time, checkout_time, visit_purpose, roof_type, roof_condition, shading_analysis, azimuth_degrees, structural_capacity_kw, required_materials, safety_hazards, customer_notes, followup_recommendation, customer_acknowledged, reviewed_by, reviewed_at, review_notes)
      VALUES 
      (?, ?, ?, ?, '2026-11-10', '10:00 AM', 'completed', '2026-11-10 10:05:00', '2026-11-10 11:30:00', 'Solar Feasibility & Structural Roof Audit', 'Reinforced Concrete (RCC)', 'good', 'Zero shading between 9 AM and 4:30 PM. Excellent solar window.', 180, 6.5, '10x 550W Tier-1 Mono PERC panels, 5kW Grid-tie Inverter, GI Elevated Structure', 'Standard rooftop safety anchor required during install', 'Customer confirmed willingness to proceed with 5kW system', 'Proceed to turnkey quote and DISCOM net-metering application', 1, ?, '2026-11-10 14:00:00', 'Feasibility verified. Elevated mounting structure approved.')
      ON DUPLICATE KEY UPDATE status='completed', structural_capacity_kw=6.5
    `, [bk1.id, rajeshId, propRajesh, karan.empId, empMap['Operations Manager'].userId]);
  }

  // 7. CRM Deals Pipeline for Vikram Patel (Sales Rep)
  const vikram = empMap['Sales Executive'];
  await db.query(`
    INSERT INTO deals (customer_id, title, deal_value, proposed_kw, stage, assigned_rep_id, next_followup_date, notes)
    VALUES 
    (?, '5kW On-Grid Rooftop — Rajesh Kumar', 260000, 5.0, 'closed_won', ?, '2026-11-15', 'System commissioned. Net meter installed. Subsidy processed.'),
    (?, '3kW Residential Bungalow — Sunita Sharma', 185000, 3.0, 'negotiation', ?, '2026-11-22', 'Audit assigned. Discussed SBI Surya Ghar 7% loan options.'),
    (?, '15kW Commercial Factory — Anand Patel', 750000, 15.0, 'proposal_sent', ?, '2026-11-24', 'Shared 3-year ROI payback schedule. Awaiting board approval.'),
    (?, '4kW Hybrid Solar + Lithium Storage — Meera Deshmukh', 320000, 4.0, 'lead_captured', ?, '2026-11-23', 'Inquiry via website calculator. Follow up on battery capacity needs.')
    ON DUPLICATE KEY UPDATE deal_value=VALUES(deal_value), stage=VALUES(stage)
  `, [rajeshId, vikram.userId, sunitaId, vikram.userId, anandId, vikram.userId, custMap['Meera Deshmukh'].id, vikram.userId]);

  // 8. Service Requests for Arjun Sharma (Service Technician)
  const arjun = empMap['Service Technician'];
  await db.query(`
    INSERT INTO service_requests 
    (ticket_number, user_id, user_name, user_phone, user_email, type, category, priority, description, address, preferred_date, status, assigned_to, assigned_name, technician_diagnosis, parts_used, technician_notes, resolved_at)
    VALUES 
    ('SV-SR-2026-00001', ?, 'Rajesh Kumar', '9876543200', 'rajesh.kumar@example.com', 'Inspection', 'Inverter Issue', 'high', 'Inverter error code E04 during afternoon peak generation', 'Plot 42, Sunrise Enclave, Bodakdev, Ahmedabad', '2026-11-21', 'in_progress', ?, ?, 'DC over-voltage protection tripped due to localized grid fluctuation. Firmware updated.', 'Replacement DC Surge Protector SPD Type-II', 'Calibrated inverter MPPT threshold. Unit generation back to nominal 3.8 kW.', NULL),
    ('SV-SR-2026-00002', ?, 'Sunita Sharma', '9876543220', 'sunita.sharma@example.com', 'Panel Cleaning', 'Panel Cleaning', 'medium', 'Bi-monthly scheduled demineralized water panel cleaning', 'B-12, Green Park Avenue, Vesu, Surat', '2026-11-24', 'assigned', ?, ?, NULL, NULL, 'Scheduled for morning visit prior to panel heating.', NULL),
    ('SV-SR-2026-00003', ?, 'Anand Patel', '9876543230', 'anand.patel@example.com', 'Warranty Claim', 'Repair', 'low', 'Annual maintenance contract inspection and earthing check', 'Shed 18, GIDC Makarpura, Vadodara', '2026-11-05', 'completed', ?, ?, 'All 3 earthing pits measured below 2 Ohms. Disconnect switches inspected.', 'Chemical earthing compound replenishment', 'System certified compliant with DISCOM distribution safety guidelines.', '2026-11-05 16:30:00')
    ON DUPLICATE KEY UPDATE status=VALUES(status), technician_diagnosis=VALUES(technician_diagnosis)
  `, [rajeshId, arjun.empId, arjun.name, sunitaId, arjun.empId, arjun.name, anandId, arjun.empId, arjun.name]);

  // 9. Customer Support Tickets
  await db.query(`
    INSERT INTO support_tickets 
    (ticket_ref, user_id, name, phone, email, category, priority, subject, message, status, assigned_to, assigned_name)
    VALUES 
    ('SV-SP-2026-00001', ?, 'Rajesh Kumar', '9876543200', 'rajesh.kumar@example.com', 'Subsidy Query', 'high', 'PM Surya Ghar ₹78,000 Direct Benefit Status', 'Discom net-metering inspection was approved last week. Requesting update on DBT account credit date.', 'in_progress', ?, 'Neha Gupta'),
    ('SV-SP-2026-00002', ?, 'Sunita Sharma', '9876543220', 'sunita.sharma@example.com', 'Booking Request', 'medium', 'Reschedule Audit Timing to Afternoon', 'Please arrange the site visit after 2:00 PM on Friday as rooftop keys will be available then.', 'open', NULL, NULL),
    ('SV-SP-2026-00003', ?, 'Anand Patel', '9876543230', 'anand.patel@example.com', 'Technical Query', 'low', 'Net Metering Export Credit Tariff Inquiry', 'Seeking clarification regarding MGVCL banking units adjustment in monthly bill.', 'resolved', ?, 'Vikram Patel')
    ON DUPLICATE KEY UPDATE status=VALUES(status), priority=VALUES(priority)
  `, [rajeshId, empMap['Operations Manager'].userId, sunitaId, anandId, vikram.userId]);

  // 10. PM Surya Ghar Subsidy Application for Rajesh Kumar
  await db.query(`
    INSERT INTO subsidy_applications 
    (user_id, application_no, consumer_no, discom, sanctioned_load_kw, proposed_kw, category, stage, estimated_subsidy, approved_subsidy, review_notes, assigned_emp_id, assigned_emp_name, state)
    VALUES 
    (?, 'SV-LOCAL-2026-0001', 'UGVCL-5502910', 'UGVCL', 5.0, 5.0, 'residential', 'disbursed', 78000, 78000, 'Joint physical inspection cleared. DBT transfer of ₹78,000 credited to linked bank account.', ?, 'Neha Gupta', 'Gujarat')
    ON DUPLICATE KEY UPDATE stage='disbursed', approved_subsidy=78000
  `, [rajeshId, empMap['Operations Manager'].empId]);

  console.log('✔ All rich demo data seeded successfully!');
}

seedRichData().catch(console.error).finally(() => db.end());
