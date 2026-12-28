require('../config/environment');
const db = require('../config/db');
const { seedDemoData, DEMO_PASSWORD, DEMO_STAFF } = require('./demo-data');

if (require.main === module) {
  if (process.env.HOSTED_DEMO_MODE === 'true' || process.env.RENDER === 'true') {
    console.error('Demo data is local-only and is disabled on hosted/production deployments.');
    process.exitCode = 1;
    return;
  }
  seedDemoData()
    .then((result) => {
      console.log('Demo data loaded. Your boss account was not changed. Real rows were not touched.');
      console.log('Demo staff password for every demo staff login: ' + DEMO_PASSWORD);
      for (const staff of DEMO_STAFF) {
        console.log(`  ${staff.designation} (${staff.department}, ${staff.city}) | ${staff.name} | ${staff.phone}`);
      }
      console.log('Demo customer records use OTP login, so no customer password is shown here.');
      console.log('Demo IoT device DEMO-SOLAR-001 is in Demo mode only. No IoT rows were written to solar_readings.');
      console.log('To remove all demo rows later, run: npm run demo:clear');
    })
    .catch((error) => {
      console.error('Demo data load stopped:', error.code || error.message);
      process.exitCode = 1;
    })
    .finally(() => db.end());
}

module.exports = { seedDemoData };
