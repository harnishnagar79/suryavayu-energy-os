const platform = require('../services/platform');
// Server-side work-area guard for employee accounts. Boss and customers pass through;
// each route keeps its existing requireBoss/requireStaff/requireCustomer checks.
function areaForRequest(method, path) {
  const p = String(path || '').replace(/^\/+/, '');
  if (!p || p.startsWith('auth/') || p.startsWith('notifications') || p === 'users/me') return null;
  if (p === 'employees/directory') return null;
  if (p.startsWith('platform/')) return null;
  if (p.startsWith('quotes')) return null; // route enforces Sales / Boss / own-customer rules itself
  if (p.startsWith('employees')) return 'staff';
  if (p.startsWith('users/overview') || p.startsWith('users/stats')) return 'overview';
  if (p.startsWith('users')) return 'customers';
  if (p.startsWith('bookings')) return 'bookings';
  if (p.startsWith('field')) return 'field';
  if (p.startsWith('work')) return null;
  if (p.startsWith('leads') || p.startsWith('crm')) return 'leads';
  if (p.startsWith('solar')) return 'monitor';
  if (p.startsWith('iot')) { if (p === 'iot/readings' || p === 'iot/demo') return null; return 'monitor'; }
  if (p.startsWith('service') || p.startsWith('support')) return 'service';
  if (p.startsWith('subsidy')) return 'subsidy';
  if (p.startsWith('tasks')) return null;
  if (p.startsWith('properties') || p.startsWith('commercial')) return null;
  return null;
}
async function employeeAreaGuard(req, res, next) {
  try {
    const user = req.session?.user;
    if (!user || user.role !== 'employee') return next();
    const area = areaForRequest(req.method, req.path);
    if (!area) return next();
    if (!await platform.can(user, area)) return res.status(403).json({ error: 'You do not have access to this work area. Ask the boss for permission.' });
    next();
  } catch (error) { require('../services/logger').safeError('permission_guard', error); res.status(503).json({ error: 'Unable to check access permissions' }); }
}
module.exports = { areaForRequest, employeeAreaGuard };
