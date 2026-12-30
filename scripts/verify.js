const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const failures = [];
const requiredPages = [
  'public/index.html',
  'public/pages/accounting.html',
  'public/pages/admin.html',
  'public/pages/booking.html',
  'public/pages/calculator.html',
  'public/pages/dashboard.html',
  'public/pages/emi.html',
  'public/pages/field.html',
  'public/pages/iot.html',
  'public/pages/login.html',
  'public/pages/operations.html',
  'public/pages/sales.html',
  'public/pages/service.html',
  'public/pages/subsidy.html',
  'public/pages/support.html',
  'public/pages/technician.html',
  'public/pages/website-settings.html',
];

function read(relativePath) {
  const file = path.join(root, relativePath);
  if (!fs.existsSync(file)) {
    failures.push(`Missing file: ${relativePath}`);
    return '';
  }
  return fs.readFileSync(file, 'utf8');
}

for (const page of requiredPages) {
  const html = read(page);
  if (!html.includes('css/style.css')) failures.push(`${page} does not load the shared stylesheet`);
  if (!html.includes('js/main.js')) failures.push(`${page} does not load the shared frontend runtime`);
}

for (const script of ['app.js', 'server.js', 'config/db.js', 'middleware/auth.js', 'public/js/main.js', ...fs.readdirSync(path.join(root, 'routes')).map(file => `routes/${file}`)]) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, script)], { encoding: 'utf8' });
  if (result.status !== 0) failures.push(`JavaScript syntax error in ${script}: ${result.stderr.trim()}`);
}

const vm=require('vm');
for(const page of requiredPages){for(const match of read(page).matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)){if(!match[1].trim())continue;try{new vm.Script(match[1],{filename:page});}catch(error){failures.push('Inline script syntax: '+page+' '+error.message);}}}
const server = read('app.js');
for (const route of ['/api/auth', '/api/bookings', '/api/tasks', '/api/solar', '/api/health']) {
  if (!server.includes(route) && !server.includes('`/api/${name}`')) failures.push(`Server route missing: ${route}`);
}

const schema = read('database/schema.sql');
for (const table of ['users', 'bookings', 'employees', 'tasks', 'solar_systems', 'solar_readings', 'performance_alerts', 'notifications']) {
  if (!schema.includes(`TABLE ${table}`) && !schema.includes(`TABLE IF NOT EXISTS ${table}`)) failures.push(`Schema table missing: ${table}`);
}

if (failures.length) {
  console.error(`Verification failed with ${failures.length} issue(s):`);
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`Verification passed: ${requiredPages.length} pages, shared assets, JavaScript syntax, API routes, and schema tables checked.`);
