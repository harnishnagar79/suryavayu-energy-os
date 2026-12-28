// Startup schema changes and demo seeding were removed.
// Run npm run db:migrate explicitly; see docs/03-SETUP-DEPLOYMENT.md.
module.exports = require("../scripts/migrate").migrate;
