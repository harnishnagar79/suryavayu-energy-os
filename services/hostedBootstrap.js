const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { phoneNumber, emailAddress, validPassword } = require('./otp');

// Starter staff accounts for the live database. Names are simple so the boss can rename them later.
// Passwords are accepted only from host environment settings and never stored in the repo.
const STAFF_ACCOUNTS = [
  { name: 'Site Engineer', phone: '8800000001', designation: 'Site Engineer', department: 'Field Operations', city: 'Ahmedabad' },
  { name: 'Accountant', phone: '8800000002', designation: 'Accountant', department: 'Finance', city: 'Ahmedabad' },
  { name: 'Operations Manager', phone: '8800000003', designation: 'Operations', department: 'Operations', city: 'Ahmedabad' },
  { name: 'Sales Executive', phone: '8800000004', designation: 'Sales', department: 'Sales', city: 'Ahmedabad' },
  { name: 'Subsidy Officer', phone: '8800000005', designation: 'Subsidy', department: 'Subsidy', city: 'Ahmedabad' },
  { name: 'Service Technician', phone: '8800000006', designation: 'Technician', department: 'Service', city: 'Ahmedabad' },
  { name: 'Manager', phone: '8800000007', designation: 'Manager', department: 'Management', city: 'Ahmedabad' }
];

// Starter customer login accounts. They are accounts only, not sample bookings or business rows.
const CUSTOMER_ACCOUNTS = [
  { name: 'Ramesh Patel', phone: '8800000101', email: 'ramesh.patel@example.com', state: 'Gujarat' },
  { name: 'Priya Shah', phone: '8800000102', email: 'priya.shah@example.com', state: 'Gujarat' },
  { name: 'Amit Desai', phone: '8800000103', email: 'amit.desai@example.com', state: 'Gujarat' }
];

function isSet(value) { return typeof value === 'string' && value.trim().length > 0; }

// Optional one-time boss account for hosted installs. Values come from host env settings only.
// It never overwrites an existing account and never prints the password.
async function bootstrapAdminFromEnv() {
  const phone = phoneNumber(process.env.BOOTSTRAP_ADMIN_PHONE || '');
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || '';
  const name = (process.env.BOOTSTRAP_ADMIN_NAME || 'SuryaVayu Admin').trim();
  if (!isSet(process.env.BOOTSTRAP_ADMIN_PHONE) && !password) return { skipped: true };
  if (!phone) throw new Error('BOOTSTRAP_ADMIN_PHONE must be a valid 10-digit Indian mobile number');
  if (!validPassword(password)) throw new Error('BOOTSTRAP_ADMIN_PASSWORD must have 12 to 72 bytes');
  if (!name || name.length > 100) throw new Error('BOOTSTRAP_ADMIN_NAME must be 1 to 100 characters');
  const [[existing]] = await db.query('SELECT id, role FROM users WHERE phone=? LIMIT 1', [phone]);
  if (existing) return { skipped: true, reason: 'account_exists' };
  const hash = await bcrypt.hash(password, 12);
  await db.query("INSERT INTO users(name,phone,role,password,auth_version) VALUES(?,?,'boss',?,1)", [name, phone, hash]);
  return { created: true };
}

// Idempotent starter staff and customer accounts for the live database.
// Triggered by BOOTSTRAP_ACCOUNTS=true and per-role passwords in host env.
async function bootstrapAccountsFromEnv() {
  const flag = process.env.BOOTSTRAP_ACCOUNTS === 'true';
  const staffPassword = process.env.BOOTSTRAP_STAFF_PASSWORD || '';
  const customerPassword = process.env.BOOTSTRAP_CUSTOMER_PASSWORD || '';
  if (!flag && !staffPassword && !customerPassword) return { skipped: true };
  if (staffPassword && !validPassword(staffPassword)) throw new Error('BOOTSTRAP_STAFF_PASSWORD must have 12 to 72 bytes');
  if (customerPassword && !validPassword(customerPassword)) throw new Error('BOOTSTRAP_CUSTOMER_PASSWORD must have 12 to 72 bytes');
  let staffCreated = 0, customersCreated = 0;
  if (staffPassword) {
    const hash = await bcrypt.hash(staffPassword, 12);
    for (const account of STAFF_ACCOUNTS) {
      const phone = phoneNumber(account.phone);
      if (!phone) throw new Error('Invalid staff phone in starter account list');
      const [[existing]] = await db.query('SELECT id FROM users WHERE phone=? LIMIT 1', [phone]);
      if (existing) continue;
      await db.transaction(async c => {
        const [user] = await c.query("INSERT INTO users(name,phone,role,password,auth_version) VALUES(?,?,'employee',?,1)", [account.name, phone, hash]);
        await c.query('INSERT INTO employees(user_id,name,phone,designation,department,city,salary,active,must_change_password) VALUES(?,?,?,?,?,?,0,1,0)', [user.insertId, account.name, phone, account.designation, account.department, account.city]);
      });
      staffCreated += 1;
    }
  }
  if (customerPassword) {
    const hash = await bcrypt.hash(customerPassword, 12);
    for (const account of CUSTOMER_ACCOUNTS) {
      const phone = phoneNumber(account.phone), email = emailAddress(account.email);
      if (!phone || !email) throw new Error('Invalid customer details in starter account list');
      const [[existing]] = await db.query('SELECT id FROM users WHERE phone=? OR LOWER(email)=? LIMIT 1', [phone, email]);
      if (existing) continue;
      await db.query("INSERT INTO users(name,phone,email,role,password,auth_version,state) VALUES(?,?,?,'customer',?,1,?)", [account.name, phone, email, hash, account.state || 'Gujarat']);
      customersCreated += 1;
    }
  }
  return { staffCreated, customersCreated };
}

module.exports = { STAFF_ACCOUNTS, CUSTOMER_ACCOUNTS, bootstrapAdminFromEnv, bootstrapAccountsFromEnv };
