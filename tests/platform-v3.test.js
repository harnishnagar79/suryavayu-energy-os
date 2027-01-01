const { test } = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');
const db = require('../config/db'), bcrypt = require('bcryptjs'), { createApp } = require('../app');
const nativeFetch = global.fetch;
const sentEmails = [];
class Client {
  constructor() { this.cookie = ''; this.token = ''; }
  async call(path, method = 'GET', data = null, extra = {}) {
    const h = { ...extra.headers }; if (this.cookie) h.Cookie = this.cookie;
    if (!['GET', 'HEAD'].includes(method) && extra.csrf !== false) h['X-CSRF-Token'] = this.token;
    if (data && !(data instanceof FormData)) { h['Content-Type'] = 'application/json'; data = JSON.stringify(data); }
    const r = await nativeFetch(this.base + path, { method, headers: h, body: data, redirect: extra.redirect || 'follow' });
    if (r.headers.get('set-cookie')) this.cookie = r.headers.get('set-cookie').split(';')[0];
    const ct = r.headers.get('content-type') || ''; const j = ct.includes('application/json') ? await r.json() : await r.text();
    if (j && j.csrfToken) this.token = j.csrfToken;
    return { status: r.status, data: j, headers: r.headers };
  }
  async init(base) { this.base = base; await this.call('/api/auth/csrf'); return this; }
}

test('Platform v3: subsidy OTP/apply, rates + alert, languages, permissions, period profit, IoT selection and demo seed', async () => {
  if (!process.env.DB_NAME?.endsWith('_test')) throw new Error('Dedicated disposable test database required');
  const prior = { ...process.env };
  process.env.NOTIFICATION_MODE = 'disabled'; process.env.EMAIL_PROVIDER = 'brevo'; process.env.BREVO_API_KEY = 'brevo-test-fixture';
  process.env.NOTIFICATION_FROM_EMAIL = 'owner@gmail.com'; delete process.env.RESEND_API_KEY;
  global.fetch = async (url, options) => {
    const text = String(url);
    if (text.startsWith('https://api.brevo.com')) {
      const payload = JSON.parse(options.body);
      sentEmails.push({ to: payload.to[0].email, subject: payload.subject, text: payload.textContent, html: payload.htmlContent });
      return new Response('{}', { status: 201 });
    }
    return nativeFetch(url, options);
  };
  const app = createApp(); await app.locals.sessionStore.onReady();
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const today = require('../middleware/validation').businessToday();
  const hash = await bcrypt.hash('Platform-Test-2026!', 12);
  const mkUser = async (name, phone, role, extra = {}) => {
    const [r] = await db.query('INSERT INTO users(name,phone,email,role,password,auth_version) VALUES(?,?,?,?,?,1)', [name, phone, extra.email || null, role, ['boss', 'employee'].includes(role) ? hash : null]);
    return r.insertId;
  };
  try {
    await db.query('DELETE FROM request_limits');
    // Accounts
    const bossId = await mkUser('Platform Boss', '9000200001', 'boss');
    const officerUid = await mkUser('Platform Officer', '9000200002', 'employee', { email: 'officer@example.invalid' });
    const [officerIns] = await db.query("INSERT INTO employees(user_id,name,phone,email,designation,work_role,active,must_change_password) VALUES(?,?,?,?,'Subsidy Officer','subsidy_officer',1,0)", [officerUid, 'Platform Officer', '9000200002', 'officer@example.invalid']); const officer = { id: officerIns.insertId };
    const salesUid = await mkUser('Platform Sales', '9000200003', 'employee', { email: 'sales@example.invalid' });
    const [salesIns] = await db.query("INSERT INTO employees(user_id,name,phone,email,designation,work_role,active,must_change_password) VALUES(?,?,?,?,'Sales Executive','sales_executive',1,0)", [salesUid, 'Platform Sales', '9000200003', 'sales@example.invalid']); const sales = { id: salesIns.insertId };
    const opsUid = await mkUser('Platform Ops', '9000200004', 'employee');
    const [opsIns] = await db.query("INSERT INTO employees(user_id,name,phone,email,designation,work_role,active,must_change_password) VALUES(?,?,?,?,'Operations Manager','operations_manager',1,0)", [opsUid, 'Platform Ops', '9000200004', null]); const ops = { id: opsIns.insertId };
    const boss = await new Client().init(base); assert.equal((await boss.call('/api/auth/password-login', 'POST', { phone: '9000200001', password: 'Platform-Test-2026!' })).status, 200);
    const officerClient = await new Client().init(base); assert.equal((await officerClient.call('/api/auth/password-login', 'POST', { phone: '9000200002', password: 'Platform-Test-2026!' })).status, 200);
    const salesClient = await new Client().init(base); assert.equal((await salesClient.call('/api/auth/password-login', 'POST', { phone: '9000200003', password: 'Platform-Test-2026!' })).status, 200);
    await db.query('DELETE FROM request_limits');

    // ── Subsidy email OTP + application ──
    const email = 'subsidy.applicant@example.invalid';
    let r = await boss.call('/api/platform/subsidy/send-otp', 'POST', { email });
    assert.equal(r.status, 200); assert.equal(r.data.expiresInSeconds, 90);
    const mail = sentEmails.find(m => m.to === email); assert.ok(mail, 'subsidy OTP email delivered');
    const code = (mail.text.match(/\b(\d{6})\b/) || [])[1]; assert.ok(code, 'OTP code present in email');
    const [[ch]] = await db.query("SELECT expires_at FROM otp_challenges WHERE phone=? AND purpose='subsidy_email'", [email]);
    const ttl = ch.expires_at - Date.now(); assert.ok(ttl > 80000 && ttl <= 90000, 'subsidy OTP TTL is 90 seconds, got ' + ttl);
    const body = { name: 'Subsidy Applicant', phone: '9000200010', email, consumer_no: 'TP-778899', discom: 'Torrent Power', city: 'Ahmedabad', system_size_kw: 3, monthly_bill: 2753, roof_type: 'Concrete', otp: code };
    assert.equal(await (await new Client().init(base)).call('/api/platform/subsidy/apply', 'POST', { ...body, otp: '000000' }).then(x => x.status), 400, 'wrong OTP rejected');
    assert.equal(await (await new Client().init(base)).call('/api/platform/subsidy/apply', 'POST', { ...body, otp: '' }).then(x => x.status), 400, 'missing OTP rejected');
    const applicant = await new Client().init(base);
    r = await applicant.call('/api/platform/subsidy/apply', 'POST', body);
    assert.equal(r.status, 200); assert.equal(r.data.estimatedSubsidy, 78000); assert.match(r.data.applicationNo, /^SV-SUB-/);
    const [[saved]] = await db.query('SELECT * FROM subsidy_applications WHERE id=?', [r.data.applicationId]);
    const [[cust]] = await db.query("SELECT * FROM users WHERE id=? AND role='customer'", [saved.user_id]); assert.ok(cust); assert.equal(cust.email, email);
    assert.equal(saved.assigned_emp_id, officer.id, 'subsidy officer assigned');
    assert.equal(await (await new Client().init(base)).call('/api/platform/subsidy/apply', 'POST', body).then(x => x.status), 400, 'OTP cannot be reused');
    // customer can sign in and see stage
    const custClient = await new Client().init(base); assert.equal((await custClient.call('/api/platform/subsidy/my')).status, 401, 'tracking requires customer sign-in');
    assert.equal((await officerClient.call('/api/platform/subsidy/files')).status, 200);
    assert.equal((await salesClient.call('/api/platform/subsidy/files')).status, 403, 'sales cannot read subsidy papers');
    r = await officerClient.call('/api/platform/subsidy/files/' + saved.id, 'PUT', { stage: 'portal_application', next_step: 'Wait for DISCOM feasibility call' });
    assert.equal(r.status, 200); assert.equal(r.data.file.stage, 'portal_application');

    // ── Rates edit, history and alerts ──
    await db.query("INSERT INTO notifications(user_id,type,title,message) VALUES(?,'test','before','')", [bossId]);
    const [[beforeNotif]] = await db.query("SELECT COUNT(*) n FROM notifications WHERE title LIKE '%rates%' OR title LIKE 'Subsidy rates updated'");
    r = await boss.call('/api/platform/subsidy-rates', 'PUT', { rate1kw: 31000, rate2kw: 62000, rate3kw: 80000, schemeName: 'PM Surya Ghar', effectiveDate: '2026-12-01' });
    assert.equal(r.status, 200); assert.equal(r.data.rates.rate1kw, 31000); assert.equal(r.data.rates.rate3kw, 80000); assert.ok(r.data.rates.lastUpdated);
    r = await (await new Client().init(base)).call('/api/platform/subsidy-rates'); assert.equal(r.data.rates.rate2kw, 62000);
    const [notifs] = await db.query("SELECT user_id,title,message FROM notifications WHERE title='Subsidy rates updated'");
    assert.ok(notifs.some(n => Number(n.user_id) === Number(bossId)), 'boss alerted');
    assert.ok(notifs.some(n => Number(n.user_id) === Number(officerUid)), 'subsidy officer alerted');
    assert.ok(notifs.some(n => /80000|80,000/.test(String(n.message).replace(/,/g, ''))));
    const [hist] = await db.query("SELECT * FROM settings_changes WHERE setting_key='subsidy_rate_3kw' ORDER BY id DESC LIMIT 1");
    assert.equal(Number(hist[0].new_value), 80000); assert.equal(hist[0].changed_by_name, 'Platform Boss'); assert.ok(hist[0].changed_at);
    assert.equal((await salesClient.call('/api/platform/subsidy-rates', 'PUT', { rate1kw: 1, rate2kw: 1, rate3kw: 1, schemeName: 'x', effectiveDate: '2026-12-01' })).status, 403);

    // ── Languages ──
    r = await (await new Client().init(base)).call('/api/platform/languages'); assert.deepEqual(r.data.languages.map(l => l.code).sort(), ['en', 'gu', 'hi']);
    r = await boss.call('/api/platform/admin/languages', 'POST', { name: 'Marathi', code: 'mr', enabled: true, words: { home: 'मुख्यपृष्ठ' } });
    assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.languages.some(l => l.code === 'mr' && l.enabled));
    r = await (await new Client().init(base)).call('/api/platform/languages'); assert.ok(r.data.languages.some(l => l.code === 'mr' && l.words.home === 'मुख्यपृष्ठ'), 'new language served publicly');
    r = await boss.call('/api/platform/admin/languages/mr', 'PUT', { enabled: false }); assert.equal(r.status, 200);
    r = await (await new Client().init(base)).call('/api/platform/languages'); assert.equal(r.data.languages.some(l => l.code === 'mr'), false, 'disabled language hidden');
    r = await boss.call('/api/platform/admin/languages/hi/words', 'PUT', { words: { home: 'होम पेज' } }); assert.equal(r.status, 200);
    assert.equal((await salesClient.call('/api/platform/admin/languages')).status, 403);
    r = await boss.call('/api/platform/admin/languages/en', 'PUT', { enabled: false }); assert.equal(r.status, 200);
    const en = r.data.languages.find(l => l.code === 'en'); assert.equal(en.enabled, true, 'English always on');

    // ── Permissions enforced on APIs and pages ──
    assert.equal((await salesClient.call('/api/users/overview')).status, 403, 'sales denied executive overview API');
    assert.equal((await salesClient.call('/api/employees')).status, 403, 'sales denied staff API');
    assert.equal((await salesClient.call('/api/subsidy/applications')).status, 403, 'sales denied subsidy API');
    assert.equal((await salesClient.call('/api/platform/roles')).status, 403, 'only boss reads roles');
    r = await salesClient.call('/pages/accounting.html', 'GET', null, { redirect: 'manual' }); assert.equal(r.status, 302); assert.match(r.headers.get('location') || '', /sales\.html$/);
    assert.equal((await salesClient.call('/api/leads')).status, 200, 'sales can use leads area');
    // boss grants payments area to sales, then server allows a payments-related page; other areas stay denied
    r = await boss.call('/api/platform/roles/employees/' + sales.id, 'PUT', { work_role: 'sales_executive', permissions: ['leads', 'customers', 'payments'] });
    assert.equal(r.status, 200); assert.deepEqual(r.data.permissions.sort(), ['customers', 'leads', 'payments']);
    r = await salesClient.call('/pages/accounting.html', 'GET', null, { redirect: 'manual' }); assert.equal(r.status, 200, 'granted page opens');
    assert.equal((await salesClient.call('/api/users/overview')).status, 403, 'overview still denied');
    assert.equal((await salesClient.call('/api/platform/me/permissions')).data.permissions.includes('payments'), true);
    assert.equal((await boss.call('/pages/access-roles.html')).status, 200);

    // ── Period filter profit ──
    const shotFrom = new Date(Date.parse(today + 'T00:00:00Z') - 20 * 86400000).toISOString().slice(0, 10);
    const p1 = await mkUser('Profit Customer One', '9000200011', 'customer');
    const p2 = await mkUser('Profit Customer Two', '9000200012', 'customer');
    const [proj] = await db.query("INSERT INTO projects(project_code,customer_id,system_size_kw,project_manager_id,status) VALUES('PROFIT-TEST-1',?,3,?,'electrical_install')", [p1, ops.id]);
    await db.query("INSERT INTO payments(project_id,customer_id,milestone_name,amount,payment_date,status) VALUES(?,?,'advance_token',54000,?,'received')", [proj.insertId, p1, today]);
    await db.query("INSERT INTO payments(project_id,customer_id,milestone_name,amount,payment_date,status) VALUES(?,?,'material_dispatch',99000,?,'received')", [proj.insertId, p1, shotFrom]);
    await db.query("INSERT INTO payments(project_id,customer_id,milestone_name,amount,payment_date,status) VALUES(?,?,'installation_complete',12000,?,'pending')", [proj.insertId, p2, today]);
    await db.query("INSERT INTO field_expenses(emp_id,category,amount,distance_km,description,status) VALUES(?, 'food', 500, 0, 'Period test expense', 'approved')", [ops.id]);
    await db.query("UPDATE field_expenses SET created_at=? WHERE description='Period test expense'", [today + ' 10:00:00']);
    r = await boss.call('/api/users/overview?from=' + today + '&to=' + today);
    assert.equal(r.status, 200); assert.equal(Number(r.data.profit.moneyIn), 54000, 'only in-period received money counts');
    assert.equal(Number(r.data.profit.moneyOut), 500, 'in-period expense counts');
    assert.equal(Number(r.data.profit.profit), 53500);
    assert.equal(Number(r.data.stats.pendingPayments), 12000); assert.equal(Number(r.data.stats.activeProjects), 1);
    assert.ok(Array.isArray(r.data.newBookings) && Array.isArray(r.data.openProblems) && Array.isArray(r.data.staffUpdates) && Array.isArray(r.data.generation.last30));
    assert.equal(r.data.generation.last30.length, 30);
    r = await boss.call('/api/users/overview?from=' + shotFrom + '&to=' + shotFrom);
    assert.equal(Number(r.data.profit.moneyIn), 99000, 'old period money counted only in its own range');

    // ── Demo seed idempotent, preserves real accounts, removes old test leads ──
    await db.query("INSERT INTO leads(name,phone,email,status) VALUES('Buffy Test Audit','9000000091','old@example.invalid','new'),('2','9000000092',NULL,'new'),('3','9000000093',NULL,'new'),('Real Lead','9000200099','real@example.invalid','new')");
    const seed = require('../scripts/platform-demo');
    const first = await seed.seedPlatformDemo(); assert.equal(first.staff, 6); assert.equal(first.customers, 8); assert.equal(first.devices, 8);
    const countRows = async () => {
      const q = async sql => Number((await db.query(sql))[0][0].n);
      return {
        staff: await countRowsQuery("SELECT COUNT(*) n FROM employees WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in'"),
        customers: await countRowsQuery("SELECT COUNT(*) n FROM users WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in' AND role='customer'"),
        bookings: await countRowsQuery('SELECT COUNT(*) n FROM bookings WHERE is_demo=TRUE'), services: await countRowsQuery('SELECT COUNT(*) n FROM service_requests WHERE is_demo=TRUE'),
        support: await countRowsQuery('SELECT COUNT(*) n FROM support_tickets WHERE is_demo=TRUE'), subsidy: await countRowsQuery('SELECT COUNT(*) n FROM subsidy_applications WHERE is_demo=TRUE'),
        projects: await countRowsQuery('SELECT COUNT(*) n FROM projects WHERE is_demo=TRUE'), payments: await countRowsQuery('SELECT COUNT(*) n FROM payments WHERE is_demo=TRUE'),
        devices: await countRowsQuery("SELECT COUNT(*) n FROM iot_devices WHERE device_id LIKE 'SV_DEMO_%'"), alerts: await countRowsQuery('SELECT COUNT(*) n FROM performance_alerts WHERE is_demo=TRUE'),
        visits: await countRowsQuery('SELECT COUNT(*) n FROM field_visits WHERE is_demo=TRUE'), expenses: await countRowsQuery('SELECT COUNT(*) n FROM field_expenses WHERE is_demo=TRUE'),
        work: await countRowsQuery('SELECT COUNT(*) n FROM employee_work_entries WHERE is_demo=TRUE'), inventory: await countRowsQuery("SELECT COUNT(*) n FROM inventory_items WHERE sku LIKE 'DEMOV3-%'"),
        leads: await countRowsQuery("SELECT COUNT(*) n FROM leads WHERE phone LIKE '90001%' AND email LIKE '%@demo.suryavayu.in'")
      };
    };
    async function countRowsQuery(sql) { return Number((await db.query(sql))[0][0].n); }
    const c1 = await countRows();
    assert.equal(c1.staff, 6); assert.equal(c1.customers, 8); assert.equal(c1.devices, 8); assert.ok(c1.bookings >= 8); assert.ok(c1.services >= 4); assert.ok(c1.support >= 4);
    assert.ok(c1.subsidy >= 5); assert.ok(c1.projects >= 3); assert.ok(c1.payments >= 4); assert.ok(c1.alerts >= 2); assert.ok(c1.visits >= 4); assert.ok(c1.expenses >= 2); assert.ok(c1.work >= 6); assert.ok(c1.inventory >= 5); assert.ok(c1.leads >= 5);
    const roles = (await db.query("SELECT work_role,COUNT(*) n FROM employees WHERE phone LIKE '90001%' GROUP BY work_role"))[0].map(x => x.work_role).sort();
    assert.deepEqual(roles, ['accountant', 'field_engineer', 'operations_manager', 'sales_executive', 'service_technician', 'subsidy_officer']);
    const demoDevices = (await db.query("SELECT d.device_id,(SELECT COUNT(*) FROM solar_readings r WHERE r.device_id=d.device_id) readings,(SELECT COUNT(*) FROM iot_telemetry_logs t WHERE t.device_id=d.device_id) logs,d.connection_status FROM iot_devices d WHERE d.device_id LIKE 'SV_DEMO_%'"))[0];
    for (const d of demoDevices) { assert.equal(Number(d.readings), 0, 'demo device has no reading'); assert.equal(Number(d.logs), 0, 'demo device has no telemetry'); assert.notEqual(d.connection_status, 'connected'); }
    const oldLeads = (await db.query("SELECT COUNT(*) n FROM leads WHERE phone IN ('9000000091','9000000092','9000000093')"))[0][0]; assert.equal(Number(oldLeads.n), 0, 'old test audit leads removed');
    assert.equal((await db.query("SELECT COUNT(*) n FROM leads WHERE phone='9000200099'"))[0][0].n > 0, true, 'real lead preserved');
    assert.equal((await db.query("SELECT COUNT(*) n FROM users WHERE id=?", [bossId]))[0][0].n, 1, 'real boss preserved');
    const second = await seed.seedPlatformDemo(); assert.equal(second.staff, 6);
    const c2 = await countRows(); assert.deepEqual(c2, c1, 'demo seed is idempotent');

    // ── Website Settings: public defaults, boss-only API, round trip, reset, upload ──
    {
      const anon = await new Client().init(base);
      let sr = await anon.call('/api/site-settings');
      assert.equal(sr.status, 200); assert.equal(sr.data.settings.company_name, 'SuryaVayu');
      assert.equal(sr.data.settings.per_kw_price, '62000'); assert.equal(sr.data.settings.hero_image, 'img/home-hero.jpg');
      assert.equal(sr.data.settings.admin_theme, 'light', 'admin theme defaults to light');
      assert.match(String(sr.headers.get('cache-control') || ''), /max-age=60/, 'public settings cached briefly');
      // Anonymous, staff and customer cannot read or write admin settings.
      assert.equal((await anon.call('/api/site-settings/admin')).status, 401);
      assert.equal((await salesClient.call('/api/site-settings/admin')).status, 403, 'staff cannot read website settings');
      assert.equal((await salesClient.call('/api/site-settings/admin', 'PUT', { key: 'company_name', value: 'Staff Edit' })).status, 403, 'staff cannot write website settings');
      const siteCustUid = await mkUser('Website Settings Customer', '9000200021', 'customer');
      await db.query('UPDATE users SET password=? WHERE id=?', [hash, siteCustUid]);
      const siteCustomer = await new Client().init(base);
      assert.equal((await siteCustomer.call('/api/auth/customer-login', 'POST', { identifier: '9000200021', password: 'Platform-Test-2026!' })).status, 200);
      assert.equal((await siteCustomer.call('/api/site-settings/admin')).status, 403, 'customer cannot read website settings');
      assert.equal((await siteCustomer.call('/api/site-settings/admin', 'PUT', { key: 'company_name', value: 'Customer Edit' })).status, 403, 'customer cannot write website settings');
      // Boss reads full rows and saves changes; public endpoint sees them and audit row exists.
      sr = await boss.call('/api/site-settings/admin'); assert.equal(sr.status, 200); assert.ok(sr.data.rows.some(x => x.key === 'hero_heading'));
      sr = await boss.call('/api/site-settings/admin', 'PUT', { key: 'company_name', value: 'SuryaVayu Solar' });
      assert.equal(sr.status, 200); assert.equal(sr.data.settings.company_name, 'SuryaVayu Solar');
      sr = await boss.call('/api/site-settings/admin', 'PUT', { key: 'hero_heading', value: 'Edited hero heading' });
      assert.equal(sr.status, 200, JSON.stringify(sr.data)); assert.equal(sr.data.settings.hero_heading, 'Edited hero heading');
      sr = await boss.call('/api/site-settings/admin', 'PUT', { key: 'per_kw_price', value: '63000' });
      assert.equal(sr.status, 200, JSON.stringify(sr.data)); assert.equal(sr.data.settings.per_kw_price, '63000');
      sr = await anon.call('/api/site-settings'); assert.equal(sr.data.settings.company_name, 'SuryaVayu Solar'); assert.equal(sr.data.settings.per_kw_price, '63000');
      const auditRows = (await db.query("SELECT * FROM settings_changes WHERE setting_key='site_company_name' ORDER BY id DESC LIMIT 1"))[0];
      assert.equal(auditRows.length, 1, 'audit row written'); assert.equal(auditRows[0].new_value, 'SuryaVayu Solar');
      // Validation errors reject bad input without changing settings.
      assert.equal((await boss.call('/api/site-settings/admin', 'PUT', { key: 'per_kw_price', value: 'not-a-number' })).status, 400);
      assert.equal((await boss.call('/api/site-settings/admin', 'PUT', { key: 'email', value: 'not-an-email' })).status, 400);
      assert.equal((await boss.call('/api/site-settings/admin', 'PUT', { key: 'unknown_key', value: 'x' })).status, 400);
      // Reset restores seeded default.
      sr =       // Admin theme default: boss can save dark, public admin pages read it, invalid values reject.
      sr = await boss.call('/api/site-settings/admin', 'PUT', { key: 'admin_theme', value: 'dark' });
      assert.equal(sr.status, 200, JSON.stringify(sr.data)); assert.equal(sr.data.settings.admin_theme, 'dark');
      sr = await anon.call('/api/site-settings'); assert.equal(sr.data.settings.admin_theme, 'dark');
      assert.equal((await boss.call('/api/site-settings/admin', 'PUT', { key: 'admin_theme', value: 'neon' })).status, 400);
      sr = await boss.call('/api/site-settings/admin/reset', 'POST', { key: 'admin_theme' });
      assert.equal(sr.status, 200); assert.equal(sr.data.settings.admin_theme, 'light');
      sr = await boss.call('/api/site-settings/admin/reset', 'POST', { key: 'company_name' });
      assert.equal(sr.status, 200); assert.equal(sr.data.settings.company_name, 'SuryaVayu');
      await boss.call('/api/site-settings/admin/reset', 'POST', { key: 'hero_heading' });
      await boss.call('/api/site-settings/admin/reset', 'POST', { key: 'per_kw_price' });
      // Photo upload stores like private documents and serves publicly through settings URL.
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
      const fd = new FormData(); fd.append('key', 'hero_image'); fd.append('file', new Blob([png], { type: 'image/png' }), 'hero.png');
      sr = await boss.call('/api/site-settings/admin/photo', 'POST', fd);
      assert.equal(sr.status, 200, JSON.stringify(sr.data)); assert.match(sr.data.url, /^\/api\/site-settings\/photo\/[a-f0-9-]{36}\.png$/);
      const photoRes = await nativeFetch(base + sr.data.url); assert.equal(photoRes.status, 200); assert.equal(photoRes.headers.get('content-type'), 'image/png');
      assert.equal(Buffer.from(await photoRes.arrayBuffer()).equals(png), true, 'uploaded image round trips');
      assert.equal((await anon.call('/api/site-settings')).data.settings.hero_image, sr.data.url);
      const badFd = new FormData(); badFd.append('key', 'hero_image'); badFd.append('file', new Blob([Buffer.from('<svg></svg>')], { type: 'image/svg+xml' }), 'bad.svg');
      assert.equal((await boss.call('/api/site-settings/admin/photo', 'POST', badFd)).status, 400, 'non image rejected');
      await boss.call('/api/site-settings/admin/reset', 'POST', { key: 'hero_image' });
      // Admin page and boss guard.
      assert.equal((await boss.call('/pages/website-settings.html')).status, 200);
      const staffPage = await salesClient.call('/pages/website-settings.html', 'GET', null, { redirect: 'manual' });
      assert.equal(staffPage.status, 302, 'staff cannot open website settings page');
    }

    // ── IoT selection UI: click customer shows detail below on the same page ──
    const html = fs.readFileSync(path.join(__dirname, '../public/pages/iot.html'), 'utf8');
    assert.match(html, /id="deviceList"/); assert.match(html, /id="monitorArea"/); assert.match(html, /addEventListener\('click', \(\) => selectDevice\(device\.device_id\)\)/);
    assert.match(html, /Disconnected, no reading yet/);
    assert.match(html, /function selectDevice\(deviceId\)/); assert.match(html, /function loadDeviceDetail\(\)/);
  } finally {
    global.fetch = nativeFetch;
    for (const k of Object.keys(process.env)) if (!(k in prior)) delete process.env[k];
    Object.assign(process.env, prior);
    await new Promise(r => server.close(r));
  }
});
