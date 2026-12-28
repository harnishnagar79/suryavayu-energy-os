const db = require('../config/db');
const bcrypt = require('bcryptjs');

async function updateAdmin() {
  const adminPass = await bcrypt.hash('Admin-Secure-2026', 12);
  
  // 1. Update or insert 9484855042 as Executive Admin
  await db.query(`
    INSERT INTO users (name, phone, role, password, auth_version)
    VALUES ('SuryaVayu Executive Admin', '9484855042', 'boss', ?, 1)
    ON DUPLICATE KEY UPDATE name=VALUES(name), password=VALUES(password), role='boss', auth_version=auth_version+1
  `, [adminPass]);

  // 2. Ensure 9876543210 is also retained as boss for any legacy tests
  await db.query(`
    INSERT INTO users (name, phone, role, password, auth_version)
    VALUES ('Backup Admin', '9876543210', 'boss', ?, 1)
    ON DUPLICATE KEY UPDATE role='boss'
  `, [adminPass]);

  const [rows] = await db.query("SELECT id, name, phone, role FROM users WHERE phone IN ('9484855042', '9876543210')");
  console.log('✔ Updated admin users in DB:');
  console.log(rows);
}

updateAdmin()
  .catch(console.error)
  .finally(() => db.end());
