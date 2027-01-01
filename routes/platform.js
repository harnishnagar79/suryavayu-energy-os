// Platform v3 API: DB subsidy rates, languages, role permissions, officer files and workspaces.
const express = require('express'), crypto = require('crypto'), multer = require('multer');
const router = express.Router(), db = require('../config/db');
const { requireLogin, requireBoss, requireStaff } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');
const { phoneNumber, emailAddress, issueEmail, consume } = require('../services/otp');
const { createInAppNotification } = require('../services/notifications');
const { businessToday, validDate } = require('../middleware/validation');
const docs = require('../services/documents');
const flow = require('../services/subsidy-workflow');
const P = require('../services/platform');
const { safeError } = require('../services/logger');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 4, fieldSize: 200 } });
const otpLimit = rateLimit('platform-otp', 8, 900, req => emailAddress(req.body.email) || req.ip);
const otpVerifyLimit = rateLimit('platform-otp-verify', 15, 900, req => emailAddress(req.body.email) || req.ip);
const BOOL = v => (v ? 1 : 0);
function fail(message, status = 400) { const e = new Error(message); e.status = status; throw e; }
function clean(value, name, max, required = true) { if (value === undefined || value === null) value = ''; if (typeof value !== 'string') fail('Enter ' + name); const out = value.trim(); if (out.length > max || (required && !out) || /[<>\u0000-\u001f]/.test(out)) fail('Enter a valid ' + name); return out; }
function num(value, name, min, max, required = true) { if (value === '' || value === null || value === undefined || typeof value === 'boolean') { if (!required) return null; fail('Enter ' + name); } const n = Number(value); if (!Number.isFinite(n) || n < min || n > max) fail('Enter a valid ' + name); return n; }
function error(res, e, label) { safeError(label, e); return res.status(e.status || 500).json({ error: e.status ? e.message : 'Unable to complete the request' }); }
async function bodyLimit(req, res, next) { next(); }

// ── Public: languages and subsidy rates ───────────────────────────────
router.get('/languages', async (req, res) => {
  try { res.json({ success: true, languages: await P.getLanguages(false) }); } catch (e) { error(res, e, 'languages_public'); }
});
router.get('/subsidy-rates', async (req, res) => {
  try { res.json({ success: true, rates: await P.getSubsidyRates() }); } catch (e) { error(res, e, 'subsidy_rates_public'); }
});

// ── Public subsidy application with email OTP ─────────────────────────
router.post('/subsidy/send-otp', otpLimit, async (req, res) => {
  const email = emailAddress(req.body.email);
  if (!email) return res.status(400).json({ error: 'Enter a valid email address' });
  try {
    await issueEmail(email, 'subsidy_email', 'subsidy');
    res.json({ success: true, email, message: 'Verification code sent to your email. It is valid for 1 minute 30 seconds.', expiresInSeconds: 90 });
  } catch (e) { safeError('subsidy_otp_send', e); res.status(e.status || 500).json({ error: e.status ? e.message : 'Unable to send OTP' }); }
});
router.post('/subsidy/apply', otpVerifyLimit, async (req, res) => {
  try {
    const name = clean(req.body.name, 'full name', 100), phone = phoneNumber(req.body.phone), email = emailAddress(req.body.email);
    if (name.length < 2) fail('Enter your full name');
    if (!phone) fail('Enter a valid 10-digit Indian mobile number');
    if (!email) fail('Enter a valid email address');
    const consumer = clean(req.body.consumer_no, 'consumer number', 50);
    const discom = clean(req.body.discom || 'Torrent Power', 'DISCOM', 100);
    const city = clean(req.body.city || 'Ahmedabad', 'city', 100);
    const size = num(req.body.system_size_kw, 'system size', 0.1, 999);
    const bill = num(req.body.monthly_bill, 'monthly bill', 0, 10000000, false);
    const roof = clean(req.body.roof_type || 'Concrete', 'roof type', 50);
    const otp = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';
    if (!/^\d{6}$/.test(otp)) fail('Enter the 6-digit email verification code');
    if (!await consume(email, 'subsidy_email', otp)) fail('Invalid or expired verification code', 400);
    const rates = await P.getSubsidyRates();
    const estimate = P.estimateFromRates(size, rates);
    const result = await db.transaction(async c => {
      let [[user]] = await c.query('SELECT id,name,phone,email,role FROM users WHERE LOWER(email)=? OR phone=? LIMIT 1 FOR UPDATE', [email, phone]);
      if (user && user.role !== 'customer') fail('This email or mobile belongs to a staff account. Use a customer account.', 409);
      if (!user) {
        const [created] = await c.query("INSERT INTO users(name,phone,email,role,auth_version,is_demo) VALUES(?,?,?,'customer',1,?)", [name, phone, email, BOOL(false)]);
        user = { id: created.insertId, name, phone, email, role: 'customer' };
      } else {
        const newPhone = user.phone || phone, newEmail = user.email || email;
        if (newPhone !== user.phone || String(newEmail).toLowerCase() !== String(user.email || '').toLowerCase()) await c.query('UPDATE users SET phone=?,email=? WHERE id=?', [newPhone, newEmail, user.id]);
      }
      const [[officer]] = await c.query("SELECT id,name FROM employees WHERE active=1 AND (work_role='subsidy_officer' OR LOWER(COALESCE(designation,'')) LIKE '%subsidy%') ORDER BY id LIMIT 1");
      const appNo = 'SV-SUB-' + crypto.randomBytes(5).toString('hex').toUpperCase();
      const [made] = await c.query(
        "INSERT INTO subsidy_applications(user_id,application_no,consumer_no,discom,city,state,sanctioned_load_kw,proposed_kw,category,stage,estimated_subsidy,email,monthly_bill,roof_type,next_step,applicant_name,applicant_phone,assigned_emp_id,assigned_emp_name,is_demo) VALUES(?,?,?,?,?,?,?,?,?,'eligibility_checked',?,?,?,?,?,?,?,?,?,?)",
        [user.id, appNo, consumer, discom, city, 'Gujarat', size, size, 'residential', estimate, email, bill, roof, 'Check papers and apply on the subsidy portal', name, phone, officer?.id || null, officer?.name || null, BOOL(false)]
      );
      await c.query('INSERT INTO subsidy_events(application_id,actor_id,event_type,details) VALUES(?,?,?,?)', [made.insertId, user.id, 'created', JSON.stringify({ source: 'public_subsidy_form', estimated_subsidy: estimate, email_verified: true })]);
      return { id: made.insertId, appNo, estimate, customerId: user.id, officer: officer?.name || null };
    });
    if (result.officer) { try { const [[boss]] = await db.query("SELECT id FROM users WHERE role='boss' ORDER BY id LIMIT 1"); } catch (_) {} }
    res.json({ success: true, applicationId: result.id, applicationNo: result.appNo, estimatedSubsidy: result.estimate, customerId: result.customerId, message: 'Email verified. Subsidy application saved. Sign in with this email to track it.' });
  } catch (e) { safeError('subsidy_public_apply', e); res.status(e.status || 500).json({ error: e.status ? e.message : 'Unable to save subsidy application' }); }
});
router.get('/subsidy/my', requireLogin, async (req, res) => {
  try {
    if (req.session.user.role !== 'customer') return res.status(403).json({ error: 'Customer access required' });
    const [[a]] = await db.query('SELECT * FROM subsidy_applications WHERE user_id=? ORDER BY id DESC LIMIT 1', [req.session.user.id]);
    const rates = await P.getSubsidyRates();
    res.json({ success: true, application: a || null, rates, stageLabel: a ? stageLabel(a.stage) : null });
  } catch (e) { error(res, e, 'subsidy_my'); }
});

// ── Admin: subsidy rates ──────────────────────────────────────────────
router.put('/subsidy-rates', requireBoss, async (req, res) => {
  try {
    const r1 = num(req.body.rate1kw, '1 kW rate', 0, 1000000), r2 = num(req.body.rate2kw, '2 kW rate', 0, 1000000), r3 = num(req.body.rate3kw, '3 kW and above rate', 0, 1000000);
    const scheme = clean(req.body.schemeName || 'PM Surya Ghar', 'scheme name', 100);
    const effective = clean(req.body.effectiveDate, 'effective date', 10);
    if (!validDate(effective)) fail('Choose a valid effective date');
    const now = new Date().toISOString().slice(0, 10);
    const user = req.session.user;
    await db.transaction(async c => {
      const set = async (key, val) => {
        const [[old]] = await c.query('SELECT setting_value FROM settings WHERE setting_key=? FOR UPDATE', [key]);
        if (old) await c.query('UPDATE settings SET setting_value=? WHERE setting_key=?', [String(val), key]);
        else await c.query('INSERT INTO settings(setting_key,setting_value) VALUES(?,?)', [key, String(val)]);
        await c.query('INSERT INTO settings_changes(setting_key,old_value,new_value,changed_by,changed_by_name) VALUES(?,?,?,?,?)', [key, old ? old.setting_value : null, String(val), user.id, user.name]);
      };
      await set('subsidy_rate_1kw', Math.round(r1)); await set('subsidy_rate_2kw', Math.round(r2)); await set('subsidy_rate_3kw', Math.round(r3));
      await set('subsidy_scheme_name', scheme); await set('subsidy_effective_date', effective); await set('subsidy_updated_at', now);
    });
    const [targets] = await db.query("SELECT id FROM users WHERE role='boss' UNION SELECT u.id FROM users u JOIN employees e ON e.user_id=u.id WHERE e.active=1 AND (e.work_role='subsidy_officer' OR LOWER(COALESCE(e.designation,'')) LIKE '%subsidy%')");
    const message = `Subsidy rates changed by ${user.name}. 1 kW ₹${Math.round(r1).toLocaleString('en-IN')}, 2 kW ₹${Math.round(r2).toLocaleString('en-IN')}, 3 kW+ ₹${Math.round(r3).toLocaleString('en-IN')}. The public page now shows the new rates.`;
    for (const t of targets) await createInAppNotification(t.id, 'subsidy_rate_change', 'Subsidy rates updated', message).catch(() => {});
    res.json({ success: true, rates: await P.getSubsidyRates(), message: 'Rates saved. Public page updated and alerts sent.' });
  } catch (e) { error(res, e, 'subsidy_rates_update'); }
});

// ── Admin: languages ──────────────────────────────────────────────────
const BASE_KEYS = ['home', 'calculator', 'subsidy', 'bookVisit', 'emi', 'service', 'support', 'login', 'bookSiteVisit', 'logout', 'packages', 'monitoring', 'process', 'fullName', 'mobileNumber', 'email', 'submit'];
router.get('/admin/languages', requireBoss, async (req, res) => {
  try {
    const languages = await P.getLanguages(true);
    const keys = new Set(BASE_KEYS);
    for (const l of languages) Object.keys(l.words || {}).forEach(k => keys.add(k));
    res.json({ success: true, languages, keys: [...keys].sort() });
  } catch (e) { error(res, e, 'languages_admin_list'); }
});
async function saveWords(c, code, words) {
  if (!words || typeof words !== 'object' || Array.isArray(words)) return 0;
  let n = 0;
  for (const [key, raw] of Object.entries(words)) {
    if (!/^[A-Za-z0-9_.-]{1,80}$/.test(key) || typeof raw !== 'string' || raw.length > 500) fail('Enter valid word key and value');
    const value = raw.trim(); if (!value) { await c.query('DELETE FROM platform_translations WHERE lang_code=? AND trans_key=?', [code, key]); continue; }
    const [[old]] = await c.query('SELECT id FROM platform_translations WHERE lang_code=? AND trans_key=?', [code, key]);
    if (old) await c.query('UPDATE platform_translations SET trans_value=?,updated_at=CURRENT_TIMESTAMP WHERE id=?', [value, old.id]);
    else await c.query('INSERT INTO platform_translations(lang_code,trans_key,trans_value) VALUES(?,?,?)', [code, key, value]);
    n++;
  }
  return n;
}
router.post('/admin/languages', requireBoss, async (req, res) => {
  try {
    const name = clean(req.body.name, 'language name', 80), code = clean(req.body.code, 'short code', 12).toLowerCase();
    if (!/^[a-z]{2,8}$/.test(code)) fail('Short code must be 2 to 8 lowercase letters');
    const enabled = req.body.enabled === undefined ? true : !!req.body.enabled;
    const [[old]] = await db.query('SELECT id FROM platform_languages WHERE code=?', [code]);
    if (old) fail('This language code already exists', 409);
    await db.transaction(async c => {
      await c.query('INSERT INTO platform_languages(name,code,enabled,is_default) VALUES(?,?,?,?)', [name, code, BOOL(enabled), BOOL(false)]);
      await saveWords(c, code, req.body.words || {});
    });
    res.json({ success: true, languages: await P.getLanguages(true), message: 'Language added' });
  } catch (e) { error(res, e, 'language_create'); }
});
router.put('/admin/languages/:code', requireBoss, async (req, res) => {
  try {
    const code = String(req.params.code || '').toLowerCase(); const [[lang]] = await db.query('SELECT * FROM platform_languages WHERE code=?', [code]);
    if (!lang) fail('Language not found', 404);
    const name = req.body.name === undefined ? lang.name : clean(req.body.name, 'language name', 80);
    let enabled = req.body.enabled === undefined ? !!Number(lang.enabled) : !!req.body.enabled;
    if (code === 'en') enabled = true;
    await db.query('UPDATE platform_languages SET name=?,enabled=? WHERE code=?', [name, BOOL(enabled), code]);
    if (req.body.words) await db.transaction(c => saveWords(c, code, req.body.words));
    res.json({ success: true, languages: await P.getLanguages(true), message: code === 'en' ? 'English is always on' : 'Language saved' });
  } catch (e) { error(res, e, 'language_update'); }
});
router.put('/admin/languages/:code/words', requireBoss, async (req, res) => {
  try {
    const code = String(req.params.code || '').toLowerCase(); const [[lang]] = await db.query('SELECT id FROM platform_languages WHERE code=?', [code]);
    if (!lang) fail('Language not found', 404);
    const count = await db.transaction(c => saveWords(c, code, req.body.words || {}));
    res.json({ success: true, updated: count, languages: await P.getLanguages(true), message: 'Translated words saved' });
  } catch (e) { error(res, e, 'language_words'); }
});

// ── Roles and permissions ─────────────────────────────────────────────
router.get('/roles', requireBoss, async (req, res) => {
  try {
    const [employees] = await db.query("SELECT e.id,e.user_id,e.name,e.phone,e.email,e.designation,e.department,e.city,e.active,e.work_role,u.is_demo FROM employees e LEFT JOIN users u ON u.id=e.user_id ORDER BY e.active DESC,e.name");
    const [rows] = await db.query('SELECT emp_id,work_area,allowed FROM employee_permissions');
    const map = {};
    for (const r of rows) (map[r.emp_id] ||= {})[r.work_area] = !!Number(r.allowed);
    const out = employees.map(e => {
      const role = P.normalizeRole(e.work_role, e.designation);
      const defaults = P.ROLE_DEFAULTS[role] || [];
      const custom = map[e.id] || {};
      const permissions = P.AREA_KEYS.filter(a => (a in custom ? custom[a] : defaults.includes(a)));
      return { ...e, active: !!Number(e.active), is_demo: !!Number(e.is_demo), work_role: role, role_label: P.ROLE_LABEL[role] || P.ROLE_LABEL.field_engineer, permissions, custom_permissions: Object.keys(custom).length > 0 };
    });
    res.json({ success: true, employees: out, roles: P.ROLES, workAreas: P.WORK_AREAS, roleDefaults: P.ROLE_DEFAULTS });
  } catch (e) { error(res, e, 'roles_list'); }
});
async function updateEmployeeAccess(req, res) {
  try {
    const id = Number(req.params.id); if (!Number.isInteger(id) || id < 1) fail('Employee not found', 404);
    const [[emp]] = await db.query('SELECT * FROM employees WHERE id=?', [id]); if (!emp) fail('Employee not found', 404);
    const requestedRole = req.body.work_role ?? req.body.role;
    const role = requestedRole === undefined ? P.normalizeRole(emp.work_role, emp.designation) : requestedRole;
    if (!P.ROLES.some(r => r.key === role)) fail('Choose a valid employee role');
    let permissions = null;
    if (req.body.permissions !== undefined) {
      if (!Array.isArray(req.body.permissions)) fail('Permissions must be a list');
      permissions = [...new Set(req.body.permissions)];
      if (permissions.some(a => !P.AREA_KEYS.includes(a))) fail('Unknown work area');
    }
    await db.transaction(async c => {
      await c.query('UPDATE employees SET work_role=? WHERE id=?', [role, id]);
      const list = permissions === null ? (P.ROLE_DEFAULTS[role] || []) : permissions;
      await c.query('DELETE FROM employee_permissions WHERE emp_id=?', [id]);
      for (const area of P.AREA_KEYS) await c.query('INSERT INTO employee_permissions(emp_id,work_area,allowed,updated_by) VALUES(?,?,?,?)', [id, area, BOOL(list.includes(area)), req.session.user.id]);
    });
    res.json({ success: true, message: 'Role and access saved', emp_id: id, work_role: role, role_label: P.ROLE_LABEL[role], permissions: permissions === null ? P.ROLE_DEFAULTS[role] : permissions });
  } catch (e) { error(res, e, 'roles_update'); }
}
router.put('/roles/employees/:id', requireBoss, updateEmployeeAccess);
router.put('/roles/permissions/:id', requireBoss, updateEmployeeAccess);
router.get('/me/permissions', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    if (user.role === 'boss') return res.json({ success: true, role: 'boss', role_label: 'Boss', permissions: P.AREA_KEYS, workAreas: P.WORK_AREAS });
    if (user.role !== 'employee') return res.json({ success: true, role: 'customer', role_label: 'Customer', permissions: [], workAreas: P.WORK_AREAS });
    const emp = await P.employeeForUser(user.id); if (!emp) return res.json({ success: true, role: 'employee', role_label: 'Employee', permissions: [], workAreas: P.WORK_AREAS, page: 'field.html' });
    const info = await P.permissionsForEmployee(emp);
    res.json({ success: true, ...info, role_label: P.ROLE_LABEL[info.role] || 'Employee', workAreas: P.WORK_AREAS, page: P.pageForRole(info.role), emp_id: emp.id });
  } catch (e) { error(res, e, 'me_permissions'); }
});

// ── Subsidy officer files and admin panel ─────────────────────────────
const STAGE_LABELS = { eligibility_checked: 'Papers to check', documents_uploaded: 'Papers to check', document_review: 'Papers to check', portal_application: 'Applied on portal', technical_feasibility: 'Feasibility', installation_commissioning: 'Installed', meter_installation: 'Net meter', subsidy_claimed: 'Net meter', disbursed: 'Subsidy received', rejected: 'Not eligible' };
const STAGE_VALUES = { papers: 'eligibility_checked', applied: 'portal_application', feasibility: 'technical_feasibility', installed: 'installation_commissioning', net_meter: 'meter_installation', subsidy_received: 'disbursed', not_eligible: 'rejected' };
function stageLabel(stage) { return STAGE_LABELS[stage] || 'Papers to check'; }
async function subsidyFile(c, id, user) {
  const [[a]] = await c.query('SELECT * FROM subsidy_applications WHERE id=?', [id]); if (!a) fail('Subsidy file not found', 404);
  if (user.role !== 'boss') { const [[emp]] = await c.query('SELECT id FROM employees WHERE user_id=? AND active=1 LIMIT 1', [user.id]); if (!emp || Number(a.assigned_emp_id) !== Number(emp.id)) fail('Subsidy file not found', 404); }
  return a;
}
async function listSubsidyFiles(user) {
  let sql = `SELECT s.*, COALESCE(u.name,s.applicant_name) AS customer_name, COALESCE(u.phone,s.applicant_phone) AS customer_phone, COALESCE(u.email,s.email) AS customer_email, COALESCE(e.name,s.assigned_emp_name) AS handler_name
    FROM subsidy_applications s LEFT JOIN users u ON u.id=s.user_id LEFT JOIN employees e ON e.id=s.assigned_emp_id`;
  const params = [];
  if (user.role !== 'boss') { const emp = await P.employeeForUser(user.id); if (!emp) return []; sql += ' WHERE s.assigned_emp_id=?'; params.push(emp.id); }
  sql += ' ORDER BY s.updated_at DESC, s.id DESC';
  const [rows] = await db.query(sql, params);
  return rows.map(r => ({ ...r, stage_label: stageLabel(r.stage), handler: r.handler_name || r.assigned_emp_name || 'Unassigned' }));
}
router.get('/subsidy/files', requireStaff, async (req, res) => {
  try {
    if (!await P.can(req.session.user, 'subsidy')) return res.status(403).json({ error: 'You do not have access to subsidy papers' });
    res.json({ success: true, files: await listSubsidyFiles(req.session.user) });
  } catch (e) { error(res, e, 'subsidy_files'); }
});
router.put('/subsidy/files/:id', requireStaff, async (req, res) => {
  try {
    if (!await P.can(req.session.user, 'subsidy')) return res.status(403).json({ error: 'You do not have access to subsidy papers' });
    const body = req.body || {};
    const result = await db.transaction(async c => {
      const a = await subsidyFile(c, req.params.id, req.session.user);
      let stage = body.stage;
      if (stage && STAGE_VALUES[stage]) stage = STAGE_VALUES[stage];
      const allowedStages = ['eligibility_checked', 'documents_uploaded', 'document_review', 'portal_application', 'technical_feasibility', 'installation_commissioning', 'meter_installation', 'subsidy_claimed', 'disbursed', 'rejected'];
      if (stage !== undefined && !allowedStages.includes(stage)) fail('Choose a valid subsidy stage');
      const nextStep = body.next_step === undefined ? a.next_step : clean(body.next_step, 'next step', 255, false) || null;
      const notes = body.notes === undefined && body.review_notes === undefined ? a.review_notes : clean(body.notes ?? body.review_notes, 'notes', 5000, false) || null;
      if (stage === 'rejected' && !notes) fail('Give a reason why this customer is not eligible');
      const approved = stage === 'disbursed' ? (body.approved_subsidy !== undefined && body.approved_subsidy !== '' ? num(body.approved_subsidy, 'subsidy amount', 0, 1000000) : Number(a.approved_subsidy || a.estimated_subsidy || 0)) : a.approved_subsidy;
      await c.query('UPDATE subsidy_applications SET stage=?,next_step=?,review_notes=?,approved_subsidy=? WHERE id=?', [stage || a.stage, nextStep, notes, approved, a.id]);
      await c.query('INSERT INTO subsidy_events(application_id,actor_id,event_type,details) VALUES(?,?,?,?)', [a.id, req.session.user.id, stage && stage !== a.stage ? 'stage_changed' : 'notes_updated', JSON.stringify({ from: a.stage, to: stage || a.stage, next_step: nextStep, notes })]);
      if (String(a.user_id) && stage && stage !== a.stage) await c.query("INSERT INTO notifications(user_id,type,title,message) VALUES(?,'subsidy','Subsidy update',?)", [a.user_id, `Your subsidy file ${a.application_no || '#' + a.id} is now: ${stageLabel(stage)}. Next step: ${nextStep || 'Our team will contact you.'}`]);
      return { id: a.id, stage: stage || a.stage, stage_label: stageLabel(stage || a.stage), next_step: nextStep, notes };
    });
    res.json({ success: true, file: result, files: await listSubsidyFiles(req.session.user), message: 'Subsidy file updated' });
  } catch (e) { error(res, e, 'subsidy_file_update'); }
});
router.post('/subsidy/files/:id/documents', requireStaff, upload.single('file'), async (req, res) => {
  let stored = null;
  try {
    if (!await P.can(req.session.user, 'subsidy')) return res.status(403).json({ error: 'You do not have access to subsidy papers' });
    const type = req.body.doc_type; if (!flow.DOCS.includes(type) || !req.file) fail('Choose a document type and attach a PDF, PNG or JPEG');
    const detected = docs.fileType(req.file.buffer); if (!detected || detected.mime !== req.file.mimetype) fail('File content and declared type must match PDF, PNG or JPEG');
    stored = await docs.storeDocument(req.file.buffer);
    const documentId = crypto.randomUUID();
    await db.transaction(async c => {
      const a = await subsidyFile(c, req.params.id, req.session.user);
      await c.query('INSERT INTO private_documents(id,application_id,doc_type,owner_id,storage_name,original_name,mime_type,byte_size,sha256) VALUES(?,?,?,?,?,?,?,?,?)', [documentId, a.id, type, a.user_id, stored, type + '.' + detected.ext, detected.mime, req.file.size, crypto.createHash('sha256').update(req.file.buffer).digest('hex')]);
      const stage = ['eligibility_checked', 'rejected'].includes(a.stage) ? 'documents_uploaded' : a.stage;
      await c.query(`UPDATE subsidy_applications SET doc_${type}=?,doc_${type}_status='uploaded',stage=? WHERE id=?`, [documentId, stage, a.id]);
      await c.query('INSERT INTO subsidy_events(application_id,actor_id,event_type,details) VALUES(?,?,?,?)', [a.id, req.session.user.id, 'document_uploaded', JSON.stringify({ doc_type: type, document_id: documentId })]);
    });
    res.json({ success: true, documentId, files: await listSubsidyFiles(req.session.user), message: 'Document uploaded for review' });
  } catch (e) { if (stored) await docs.removeDocument(stored).catch(() => {}); error(res, e, 'subsidy_file_document'); }
});
router.put('/subsidy/files/:id/verify-document', requireStaff, async (req, res) => {
  try {
    if (!await P.can(req.session.user, 'subsidy')) return res.status(403).json({ error: 'You do not have access to subsidy papers' });
    const { doc_type, status } = req.body || {};
    if (!flow.DOCS.includes(doc_type) || !['verified', 'rejected'].includes(status)) fail('Choose a valid document and review status');
    const result = await db.transaction(async c => {
      const a = await subsidyFile(c, req.params.id, req.session.user);
      if (!a['doc_' + doc_type]) fail('Upload the document before verifying it');
      const notes = clean(req.body.notes || '', 'notes', 5000, false) || null;
      await c.query(`UPDATE subsidy_applications SET doc_${doc_type}_status=?,review_notes=COALESCE(?,review_notes) WHERE id=?`, [status, notes, a.id]);
      await c.query('INSERT INTO subsidy_events(application_id,actor_id,event_type,details) VALUES(?,?,?,?)', [a.id, req.session.user.id, 'document_reviewed', JSON.stringify({ doc_type, status, notes })]);
      return { id: a.id };
    });
    res.json({ success: true, files: await listSubsidyFiles(req.session.user), message: 'Document ' + status });
  } catch (e) { error(res, e, 'subsidy_file_verify'); }
});
router.get('/subsidy/files/:id/history', requireStaff, async (req, res) => {
  try {
    if (!await P.can(req.session.user, 'subsidy')) return res.status(403).json({ error: 'You do not have access to subsidy papers' });
    const a = await subsidyFile(db, req.params.id, req.session.user);
    const [events] = await db.query('SELECT id,event_type,details,created_at FROM subsidy_events WHERE application_id=? ORDER BY id DESC LIMIT 50', [a.id]);
    res.json({ success: true, events });
  } catch (e) { error(res, e, 'subsidy_file_history'); }
});
router.get('/subsidy/admin', requireBoss, async (req, res) => {
  try {
    const files = await listSubsidyFiles(req.session.user);
    const [rates, histResult] = await Promise.all([P.getSubsidyRates(), db.query("SELECT * FROM settings_changes WHERE setting_key LIKE 'subsidy_%' ORDER BY id DESC LIMIT 25")]);
    const history = histResult[0] || [];
    const [users] = await db.query("SELECT id,name,role FROM users WHERE role='boss' OR id IN (SELECT u.id FROM users u JOIN employees e ON e.user_id=u.id WHERE e.active=1 AND (e.work_role='subsidy_officer' OR LOWER(COALESCE(e.designation,'')) LIKE '%subsidy%')) ORDER BY id");
    const paperStages = ['eligibility_checked', 'documents_uploaded', 'document_review'];
    const stats = {
      total: files.length,
      papersToCheck: files.filter(f => paperStages.includes(f.stage)).length,
      appliedOnPortal: files.filter(f => f.stage === 'portal_application').length,
      subsidyReceived: files.filter(f => f.stage === 'disbursed').reduce((s, f) => s + Number(f.approved_subsidy || f.estimated_subsidy || 0), 0),
      receivedCount: files.filter(f => f.stage === 'disbursed').length,
      demoCount: files.filter(f => !!Number(f.is_demo)).length
    };
    res.json({ success: true, stats, files, rates, history, alertRecipients: users.map(u => ({ id: u.id, name: u.name, role: u.role })) });
  } catch (e) { error(res, e, 'subsidy_admin'); }
});

// ── Role workspaces ───────────────────────────────────────────────────
function dateOf(v) { if (!v) return ''; return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10) : new Date(v).toISOString().slice(0, 10); }
router.get('/workspace', requireStaff, async (req, res) => {
  try {
    const user = req.session.user, today = businessToday();
    const emp = user.role === 'boss' ? null : await P.employeeForUser(user.id);
    const info = user.role === 'boss' ? { role: 'boss', permissions: P.AREA_KEYS } : emp ? await P.permissionsForEmployee(emp) : { role: 'field_engineer', permissions: P.ROLE_DEFAULTS.field_engineer };
    const role = info.role, params = [], empId = emp?.id || 0;
    const rows = async (sql, p = []) => { try { return (await db.query(sql, p))[0] || []; } catch (e) { safeError('workspace_rows', e); return []; } };
    const [bookings, tasks, leads, deals, services, support, payments, expenses, visits, workEntries, projects, alerts, amc, devices, staff] = await Promise.all([
      rows("SELECT b.*,u.name customer_name,u.phone customer_phone FROM bookings b LEFT JOIN users u ON u.id=b.user_id ORDER BY b.created_at DESC LIMIT 300"),
      rows('SELECT * FROM tasks ORDER BY created_at DESC LIMIT 200'),
      rows('SELECT * FROM leads ORDER BY created_at DESC LIMIT 300'),
      rows('SELECT * FROM deals ORDER BY created_at DESC LIMIT 200'),
      rows("SELECT * FROM service_requests ORDER BY created_at DESC LIMIT 300"),
      rows("SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT 300"),
      rows('SELECT * FROM payments ORDER BY created_at DESC LIMIT 300'),
      rows('SELECT * FROM field_expenses ORDER BY created_at DESC LIMIT 300'),
      rows("SELECT fv.*,u.name customer_name,u.phone customer_phone,b.address,b.city FROM field_visits fv LEFT JOIN users u ON u.id=fv.user_id LEFT JOIN bookings b ON b.id=fv.booking_id ORDER BY fv.scheduled_date DESC LIMIT 300"),
      rows('SELECT * FROM employee_work_entries ORDER BY work_date DESC,id DESC LIMIT 300'),
      rows('SELECT * FROM projects ORDER BY created_at DESC LIMIT 200'),
      rows("SELECT pa.*,u.name customer_name,u.phone customer_phone FROM performance_alerts pa JOIN solar_systems ss ON ss.id=pa.solar_system_id JOIN users u ON u.id=ss.customer_id ORDER BY pa.created_at DESC LIMIT 100"),
      rows("SELECT a.*,u.name customer_name FROM amc_contracts a LEFT JOIN users u ON u.id=a.customer_id ORDER BY a.id DESC LIMIT 100"),
      rows("SELECT d.*,u.name customer_name,u.phone customer_phone FROM iot_devices d LEFT JOIN users u ON u.id=d.customer_id ORDER BY d.id"),
      rows('SELECT e.id,e.user_id,e.name,e.designation,e.work_role,e.department,e.city,e.active FROM employees e WHERE e.active=1 ORDER BY e.name')
    ]);
    const empWork = workEntries.filter(w => w.work_date === today);
    const myVisits = visits.filter(v => (emp ? v.emp_id === empId : true));
    const todayVisits = myVisits.filter(v => dateOf(v.scheduled_date) === today);
    const myExpenses = expenses.filter(e => (emp ? e.emp_id === empId : true));
    const todayExpenses = myExpenses.filter(e => dateOf(e.created_at) === today && e.status !== 'rejected');
    const petrolToday = todayExpenses.filter(e => ['fuel', 'travel_km'].includes(e.category)).reduce((s, e) => s + (Number(e.distance_km) || 0) * 15, 0);
    const monthVisits = myVisits.filter(v => dateOf(v.scheduled_date).slice(0, 7) === today.slice(0, 7)).length;
    const receivedToday = payments.filter(p => ['received', 'verified'].includes(p.status) && dateOf(p.payment_date || p.created_at) === today).reduce((s, p) => s + Number(p.amount || 0), 0);
    const pendingPayments = payments.filter(p => p.status === 'pending');
    const pendingTotal = pendingPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const myLeads = leads.filter(l => !emp || l.assigned_rep_id === empId || !l.assigned_rep_id);
    const myDeals = deals.filter(d => !emp || d.assigned_rep_id === empId);
    const myServices = services.filter(s => !emp || s.assigned_to === empId || !s.assigned_to);
    const openTickets = myServices.filter(s => ['pending', 'assigned', 'accepted', 'in_progress', 'on_hold'].includes(s.status));
    const urgentTickets = openTickets.filter(s => ['emergency', 'urgent', 'high'].includes(String(s.priority || '').toLowerCase()));
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const amcDue = amc.filter(a => a.status === 'active' && a.next_scheduled_visit && dateOf(a.next_scheduled_visit) <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
    const offlineDevices = devices.filter(d => d.mode !== 'simulation' && (d.connection_status !== 'connected' && d.status !== 'online'));
    const staffToday = new Set(empWork.map(w => w.emp_id));
    const days = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(Date.parse(today + 'T00:00:00Z') - i * 86400000).toISOString().slice(0, 10); days.push({ date: d, moneyIn: payments.filter(p => ['received', 'verified'].includes(p.status) && dateOf(p.payment_date || p.created_at) === d).reduce((s, p) => s + Number(p.amount || 0), 0), moneyOut: expenses.filter(e => e.status !== 'rejected' && dateOf(e.created_at) === d).reduce((s, e) => s + Number(e.amount || 0), 0) }); }
    res.json({
      success: true, today, role, role_label: P.ROLE_LABEL[role] || (user.role === 'boss' ? 'Boss' : 'Employee'), permissions: info.permissions,
      employee: emp ? { id: emp.id, name: emp.name, phone: emp.phone, designation: emp.designation } : { id: 0, name: user.name, phone: user.phone, designation: 'Boss' },
      stats: {
        todayVisits: todayVisits.length, monthVisits, petrolToday, distanceToday: todayExpenses.reduce((s, e) => s + Number(e.distance_km || 0), 0),
        newLeadsToday: myLeads.filter(l => dateOf(l.created_at) === today).length, followupsToday: myDeals.filter(d => dateOf(d.next_followup_date) === today).length,
        bookingsDoneToday: bookings.filter(b => dateOf(b.created_at) === today && ['approved', 'assigned', 'completed'].includes(b.status)).length,
        target: 8, targetPct: 75, mySales: myDeals.filter(d => d.stage === 'closed_won').reduce((s, d) => s + Number(d.deal_value || 0), 0),
        callsDone: empWork.filter(w => w.emp_id === empId && (w.entry_type === 'work_note' || w.entry_type === 'booking')).length,
        openTickets: openTickets.length, urgentTickets: urgentTickets.length, visitsToday: todayVisits.length,
        closedThisWeek: services.filter(s => s.status === 'completed' && dateOf(s.resolved_at || s.updated_at) >= weekAgo).length,
        amcDue: amcDue.length, offlineDevices: offlineDevices.length,
        bookingsToday: bookings.filter(b => dateOf(b.created_at) === today).length, tasksOpen: tasks.filter(t => t.status !== 'completed').length,
        projectsActive: projects.filter(p => !['commissioned', 'cancelled'].includes(p.status)).length, staffUpdates: staffToday.size, staffTotal: staff.length,
        moneyReceivedToday: receivedToday, pendingPayments: pendingTotal, pendingCount: pendingPayments.length,
        invoicesToSend: payments.filter(p => p.status === 'pending').length, expensesToday: todayExpenses.reduce((s, e) => s + Number(e.amount || 0), 0),
        openSupport: support.filter(t => ['open', 'in_progress'].includes(t.status)).length
      },
      todayVisits, visits: myVisits.slice(0, 40), expenses: myExpenses.slice(0, 40), workEntries: workEntries.slice(0, 100), staffWorkToday: empWork,
      leads: myLeads.slice(0, 50), deals: myDeals.slice(0, 50), bookings: bookings.slice(0, 50), tasks: tasks.slice(0, 80),
      services: myServices.slice(0, 50), support: support.slice(0, 50), alerts: alerts.filter(a => ['open', 'notified', 'service_booked'].includes(a.status)).slice(0, 30),
      offlineDevices: offlineDevices.slice(0, 30), payments: payments.slice(0, 50), projects: projects.slice(0, 40), amc: amcDue.slice(0, 30), staff: staff.slice(0, 40), days
    });
  } catch (e) { error(res, e, 'workspace'); }
});

// Free MyMemory auto-translate for the Languages page. Turns an English word into the picked language.
router.get('/admin/translate', requireBoss, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 200);
    const to = String(req.query.to || '').trim().toLowerCase();
    if (!q) return res.status(400).json({ error: 'Enter a word to translate' });
    if (to === 'en' || !/^[a-z]{2,5}$/.test(to)) return res.status(400).json({ error: 'Pick a non-English language code' });
    const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(q) + '&langpair=' + encodeURIComponent('en|' + to);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const r = await fetch(url, { signal: controller.signal });
      const data = await r.json();
      const text = data && data.responseData && data.responseData.translatedText ? String(data.responseData.translatedText).trim() : '';
      if (!text) return res.status(502).json({ error: 'MyMemory returned no translation' });
      return res.json({ success: true, text });
    } finally { clearTimeout(timer); }
  } catch (e) { return res.status(502).json({ error: 'Could not reach MyMemory' }); }
});

module.exports = router;
module.exports.stageLabel = stageLabel;
