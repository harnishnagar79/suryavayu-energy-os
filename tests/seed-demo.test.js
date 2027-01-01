const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Demo seed script and npm command are present with idempotent clean support', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['seed:demo'], 'node scripts/seed-demo.js');
  const script = read('scripts/seed-demo.js');
  assert.match(script, /--clean/);
  assert.match(script, /module\.exports\s*=\s*\{[\s\S]*seedDemo[\s\S]*cleanDemo/);
  assert.match(script, /is_demo: 1/);
  assert.match(script, /90001/);
  assert.match(script, /@demo\.suryavayu\.in/);
  // Required table counts are generated in the script.
  for (const snippet of [
    'length: 60', 'DEMO_STAFF_PASSWORD', 'DemoStaff-2026!', 'DemoCustomer-2026!',
    'DEMO-SUB-', 'DEMO-SR-', 'DEMO-SP-', 'DEMO-BK-', 'DEMO-PAY-', 'DEMO-QT-', 'SV_DEMO_'
  ]) assert.ok(script.includes(snippet), 'demo script missing ' + snippet);
});

test('Platform supports the extra demo staff roles and pages', () => {
  const platform = read('services/platform.js');
  for (const role of ['hr', 'solar_monitor', 'general_employee']) {
    assert.ok(platform.includes(`key: '${role}'`), 'missing role ' + role);
    assert.ok(platform.includes(`${role}:`), 'missing role defaults for ' + role);
  }
  const main = read('public/js/main.js');
  for (const label of ["hr: 'HR'", "solar_monitor: 'Solar Monitor'", "general_employee: 'General Employee'"]) {
    assert.ok(main.includes(label), 'missing profile role label ' + label);
  }
});
