require('../config/environment');
const db = require('../config/db');
const { clearDemoData } = require('./demo-data');

if (require.main === module) {
  clearDemoData()
    .then((result) => {
      const tables = Object.keys(result.removed).length;
      console.log(`Demo data removed: ${result.totalRemoved} demo rows from ${tables} tables.`);
      console.log('Only rows with the demo marker were removed. Your boss account and real data were not changed.');
    })
    .catch((error) => {
      console.error('Demo data clear stopped:', error.code || error.message);
      process.exitCode = 1;
    })
    .finally(() => db.end());
}

module.exports = { clearDemoData };
