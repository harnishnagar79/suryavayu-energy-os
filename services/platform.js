const db = require('../config/db');
const { subsidyEstimate } = require('../public/js/energy-calculations');

const WORK_AREAS = [
  { key: 'overview', label: 'Executive overview & profit' },
  { key: 'bookings', label: 'Bookings & site visits' },
  { key: 'leads', label: 'Leads & sales CRM' },
  { key: 'field', label: 'Field visits, photos & petrol' },
  { key: 'service', label: 'Service tickets & AMC' },
  { key: 'monitor', label: 'Solar monitor / IoT devices' },
  { key: 'customers', label: 'Customers & documents' },
  { key: 'payments', label: 'Payments, invoices & profit' },
  { key: 'subsidy', label: 'Subsidy papers' },
  { key: 'staff', label: 'Staff, salary & roles' }
];
const AREA_KEYS = WORK_AREAS.map(a => a.key);
const ROLE_DEFAULTS = {
  boss: AREA_KEYS.slice(),
  operations_manager: AREA_KEYS.slice(),
  field_engineer: ['bookings', 'field', 'monitor', 'customers'],
  sales_executive: ['leads', 'customers'],
  service_technician: ['bookings', 'service', 'monitor', 'customers'],
  accountant: ['payments', 'subsidy'],
  subsidy_officer: ['subsidy', 'customers'],
  hr: ['overview', 'staff', 'customers'],
  solar_monitor: ['monitor', 'customers'],
  general_employee: ['bookings', 'field', 'customers']
};
const ROLES = [
  { key: 'field_engineer', label: 'Field Engineer', page: 'field.html' },
  { key: 'sales_executive', label: 'Sales Executive', page: 'sales.html' },
  { key: 'service_technician', label: 'Service Technician', page: 'technician.html' },
  { key: 'operations_manager', label: 'Operations Manager', page: 'operations.html' },
  { key: 'accountant', label: 'Accountant & Finance', page: 'accounting.html' },
  { key: 'subsidy_officer', label: 'Subsidy Officer', page: 'subsidy-manage.html' },
  { key: 'hr', label: 'HR', page: 'operations.html' },
  { key: 'solar_monitor', label: 'Solar Monitor', page: 'iot.html' },
  { key: 'general_employee', label: 'General Employee', page: 'field.html' }
];
const ROLE_PAGE = Object.fromEntries(ROLES.map(r => [r.key, r.page]));
const ROLE_LABEL = Object.fromEntries(ROLES.map(r => [r.key, r.label]));
const SUBSIDY_DEFAULTS = { r1: 30000, r2: 60000, r3: 78000, scheme: 'PM Surya Ghar', effective: '2026-04-01', updated: '2026-04-01' };

function roleFromDesignation(designation) {
  const d = String(designation || '').toLowerCase();
  if (d.includes('human resource') || /\bhr\b/.test(d)) return 'hr';
  if (d.includes('solar monitor') || d.includes('monitoring')) return 'solar_monitor';
  if (d.includes('general employee')) return 'general_employee';
  if (d.includes('subsidy')) return 'subsidy_officer';
  if (d.includes('sales')) return 'sales_executive';
  if (d.includes('service') || d.includes('technician')) return 'service_technician';
  if (d.includes('operation') || d.includes('project') || d.includes('manager')) return 'operations_manager';
  if (d.includes('account') || d.includes('finance')) return 'accountant';
  return 'field_engineer';
}
function normalizeRole(role, designation) {
  if (role === 'boss') return 'boss';
  if (ROLES.some(r => r.key === role)) return role;
  return roleFromDesignation(designation);
}
async function getSetting(key, fallback = '') {
  try { const [[row]] = await db.query('SELECT setting_value FROM settings WHERE setting_key=?', [key]); return row ? row.setting_value : fallback; } catch (_) { return fallback; }
}
async function setSetting(key, value, user) {
  const old = await getSetting(key, null);
  const exists = (await db.query('SELECT setting_key FROM settings WHERE setting_key=?', [key]))[0].length > 0;
  if (exists) await db.query('UPDATE settings SET setting_value=? WHERE setting_key=?', [String(value), key]);
  else await db.query('INSERT INTO settings(setting_key,setting_value) VALUES(?,?)', [key, String(value)]);
  await db.query('INSERT INTO settings_changes(setting_key,old_value,new_value,changed_by,changed_by_name) VALUES(?,?,?,?,?)', [key, old == null ? null : String(old), String(value), user?.id || null, user?.name || null]);
}
async function getSubsidyRates() {
  const [r1, r2, r3, scheme, effective, updated] = await Promise.all([
    getSetting('subsidy_rate_1kw', SUBSIDY_DEFAULTS.r1), getSetting('subsidy_rate_2kw', SUBSIDY_DEFAULTS.r2),
    getSetting('subsidy_rate_3kw', SUBSIDY_DEFAULTS.r3), getSetting('subsidy_scheme_name', SUBSIDY_DEFAULTS.scheme),
    getSetting('subsidy_effective_date', SUBSIDY_DEFAULTS.effective), getSetting('subsidy_updated_at', SUBSIDY_DEFAULTS.updated)
  ]);
  return { rate1kw: Number(r1) || 0, rate2kw: Number(r2) || 0, rate3kw: Number(r3) || 0, schemeName: scheme, effectiveDate: effective, lastUpdated: updated };
}
function estimateFromRates(kW, rates) {
  const kw = Number(kW) || 0;
  if (kw <= 0) return 0;
  let value;
  if (kw <= 1) value = rates.rate1kw * kw;
  else if (kw <= 2) value = rates.rate1kw + (rates.rate2kw - rates.rate1kw) * (kw - 1);
  else if (kw <= 3) value = rates.rate2kw + (rates.rate3kw - rates.rate2kw) * (kw - 2);
  else value = rates.rate3kw;
  return Math.round(value);
}
async function employeeForUser(userId) {
  const [[e]] = await db.query('SELECT * FROM employees WHERE user_id=? AND active=1 LIMIT 1', [userId]);
  return e || null;
}
async function permissionsForEmployee(emp) {
  // Employees created before roles existed (or without an assigned role) keep legacy full staff access until the boss assigns a role.
  const legacy = emp.work_role == null || emp.work_role === '' || emp.work_role === 'legacy';
  const role = legacy ? (emp.work_role === 'legacy' ? 'legacy' : normalizeRole(emp.work_role, emp.designation)) : normalizeRole(emp.work_role, emp.designation);
  let allowed = legacy ? AREA_KEYS.slice() : (ROLE_DEFAULTS[role] || []).slice();
  try {
    const [rows] = await db.query('SELECT work_area,allowed FROM employee_permissions WHERE emp_id=?', [emp.id]);
    if (rows.length) {
      const map = Object.fromEntries(rows.map(r => [r.work_area, !!Number(r.allowed)]));
      allowed = AREA_KEYS.filter(a => (a in map ? map[a] : allowed.includes(a)));
    }
  } catch (_) {}
  return { role, permissions: allowed };
}
async function can(user, area) {
  if (!user) return false;
  if (user.role === 'boss') return true;
  if (user.role !== 'employee') return ['bookings', 'service'].includes(area) ? false : false;
  const emp = await employeeForUser(user.id);
  if (!emp) return false;
  const { permissions } = await permissionsForEmployee(emp);
  return permissions.includes(area);
}
function pageForRole(role) { return ROLE_PAGE[role] || 'field.html'; }
async function getLanguages(includeDisabled = false) {
  const [langs] = await db.query('SELECT id,name,code,enabled,is_default FROM platform_languages ORDER BY is_default DESC,id');
  const [rows] = await db.query('SELECT lang_code,trans_key,trans_value FROM platform_translations ORDER BY id');
  const translations = {};
  for (const row of rows) { (translations[row.lang_code] ||= {})[row.trans_key] = row.trans_value; }
  return langs.filter(l => includeDisabled || Number(l.enabled)).map(l => ({ ...l, enabled: !!Number(l.enabled), is_default: !!Number(l.is_default), words: translations[l.code] || {} }));
}
module.exports = { WORK_AREAS, AREA_KEYS, ROLE_DEFAULTS, ROLES, ROLE_PAGE, ROLE_LABEL, SUBSIDY_DEFAULTS, roleFromDesignation, normalizeRole, getSetting, setSetting, getSubsidyRates, estimateFromRates, employeeForUser, permissionsForEmployee, can, pageForRole, getLanguages, subsidyEstimate };
