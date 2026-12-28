require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../config/db');

async function seed() {
  console.log('Seeding development test accounts...');
  const adminPass = await bcrypt.hash('Admin-Secure-2026', 12);
  const employeePass = await bcrypt.hash('Employee-Pass-2026', 12);

  // 1. Executive / Boss Admin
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
  console.log('✔ Executive Admin: 9484855042 / Admin-Secure-2026');

  // 2. Employees
  const employees = [
    { name: 'Vikram Patel', phone: '9876543211', designation: 'Sales Executive', dept: 'Sales', city: 'Ahmedabad' },
    { name: 'Arjun Sharma', phone: '9876543212', designation: 'Service Technician', dept: 'Service', city: 'Surat' },
    { name: 'Neha Gupta', phone: '9876543213', designation: 'Operations Manager', dept: 'Operations', city: 'Ahmedabad' },
    { name: 'Ramesh Shah', phone: '9876543214', designation: 'Accountant', dept: 'Finance', city: 'Vadodara' },
    { name: 'Karan Mehta', phone: '9876543215', designation: 'Field Engineer', dept: 'Field', city: 'Rajkot' }
  ];

  for (const emp of employees) {
    await db.query(`
      INSERT INTO users (name, phone, role, password, auth_version)
      VALUES (?, ?, 'employee', ?, 1)
      ON DUPLICATE KEY UPDATE name=VALUES(name), password=VALUES(password), role='employee'
    `, [emp.name, emp.phone, employeePass]);

    const [[user]] = await db.query('SELECT id FROM users WHERE phone=?', [emp.phone]);

    await db.query(`
      INSERT INTO employees (user_id, name, phone, designation, department, city, salary, active, must_change_password)
      VALUES (?, ?, ?, ?, ?, ?, 45000, 1, 0)
      ON DUPLICATE KEY UPDATE name=VALUES(name), designation=VALUES(designation), department=VALUES(department), city=VALUES(city), active=1, must_change_password=0
    `, [user.id, emp.name, emp.phone, emp.designation, emp.dept, emp.city]);
    console.log(`✔ Employee (${emp.designation}): ${emp.phone} / Employee-Pass-2026`);
  }

  // 3. Customer account
  await db.query(`
    INSERT INTO users (name, phone, role)
    VALUES ('Rajesh Kumar', '9876543200', 'customer')
    ON DUPLICATE KEY UPDATE name=VALUES(name), role='customer'
  `);
  console.log('✔ Customer: 9876543200 (OTP: 123456)');

  console.log('\nAll development accounts ready!');
}

seed().catch(console.error).finally(() => db.end());
