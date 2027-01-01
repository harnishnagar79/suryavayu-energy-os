// Quotations: field visit site details -> Sales prices quote -> customer accepts -> booking / EMI step.
// Access: Sales Executive creates/prices; Boss (admin) views and edits any quote; customer reads and
// accepts/rejects only their own sent quote. Other staff cannot read or price quotations.
const express = require('express'), router = express.Router(), db = require('../config/db');
const { requireLogin } = require('../middleware/auth');
const platform = require('../services/platform');
const { safeError } = require('../services/logger');

function fail(message, status = 400) { const e = new Error(message); e.status = status; throw e; }
function text(value, name, max = 500, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail('Enter ' + name);
  return typeof value === 'string' ? value.trim() : '';
}
function number(value, name, min, max) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean' || !['string', 'number'].includes(typeof value) || !Number.isFinite(Number(value))) fail('Invalid ' + name);
  const n = Number(value);
  if (n < min || n > max) fail('Invalid ' + name);
  return n;
}
function money2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function isoDate(value, name) {
  const v = text(value, name, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(new Date(v + 'T00:00:00Z').getTime())) fail('Invalid ' + name);
  return v;
}
function error(res, e, label) { safeError(label, e); return res.status(e.status || 500).json({ error: e.status ? e.message : 'Unable to complete quotation operation' }); }

async function actorOf(req) {
  const user = req.session && req.session.user;
  if (!user) fail('Please login first', 401);
  if (user.role === 'customer') return { user, kind: 'customer' };
  if (user.role === 'boss') return { user, kind: 'boss' };
  if (user.role === 'employee') {
    const emp = await platform.employeeForUser(user.id);
    const info = emp ? await platform.permissionsForEmployee(emp) : { role: null };
    if (info.role === 'sales_executive') return { user, kind: 'sales', emp };
    return { user, kind: 'staff', emp, workRole: info.role };
  }
  return { user, kind: 'other' };
}
function canViewAll(actor) { return actor.kind === 'sales' || actor.kind === 'boss'; }
function canEdit(actor) { return actor.kind === 'sales' || actor.kind === 'boss'; }

const QUOTE_SELECT = `SELECT q.*, u.name customer_name, u.phone customer_phone, u.email customer_email,
  fv.roof_type, fv.roof_condition, fv.shading_analysis, fv.azimuth_degrees, fv.structural_capacity_kw,
  fv.required_materials, fv.followup_recommendation, fv.customer_notes visit_customer_notes,
  fv.scheduled_date visit_date, fv.status visit_status, fv.visit_purpose,
  b.booking_reference, b.service booking_service, b.address booking_address, b.city booking_city, b.state booking_state, b.pincode booking_pincode,
  cp.property_name, cp.property_type, cp.address property_address, cp.city property_city, cp.state property_state, cp.pincode property_pincode,
  cp.roof_area_sqft, cp.consumer_no, cp.discom, cp.monthly_bill
  FROM quotations q JOIN users u ON u.id=q.customer_id
  LEFT JOIN field_visits fv ON fv.id=q.field_visit_id
  LEFT JOIN bookings b ON b.id=q.booking_id
  LEFT JOIN customer_properties cp ON cp.id=q.property_id`;

async function itemsFor(quoteId, c = db) {
  const [rows] = await c.query('SELECT id, sort_order, item_name, description, quantity, unit, unit_price, line_total, is_demo FROM quotation_items WHERE quotation_id=? ORDER BY sort_order, id', [quoteId]);
  return rows;
}
async function detail(id, actor) {
  const [[q]] = await db.query(QUOTE_SELECT + ' WHERE q.id=? LIMIT 1', [id]);
  if (!q) fail('Quotation not found', 404);
  if (actor.kind === 'customer') {
    if (Number(q.customer_id) !== Number(actor.user.id) || q.status === 'draft') fail('Quotation not found', 404);
    if (!['sent', 'accepted', 'rejected'].includes(q.status)) fail('Quotation not found', 404);
  } else if (!canViewAll(actor)) fail('You do not have access to quotations', 403);
  q.items = await itemsFor(q.id);
  q.item_count = q.items.length;
  if (q.status === 'accepted' && q.emi_months && q.emi_monthly) q.emi = emiPlan(Number(q.net_payable), Number(q.emi_months), Number(q.emi_monthly));
  return q;
}

function parseItems(raw) {
  if (!Array.isArray(raw) || !raw.length) fail('Add at least one line item');
  if (raw.length > 50) fail('Use at most 50 line items');
  return raw.map((it, idx) => {
    if (!it || typeof it !== 'object') fail('Invalid line item ' + (idx + 1));
    const name = text(it.item_name !== undefined ? it.item_name : it.name, 'item ' + (idx + 1) + ' name', 200);
    const description = it.description ? text(String(it.description), 'item ' + (idx + 1) + ' description', 500, false) : null;
    const unit = it.unit ? text(String(it.unit), 'item ' + (idx + 1) + ' unit', 30, false) : 'Nos';
    const qty = money2(number(it.quantity === undefined || it.quantity === '' ? 1 : it.quantity, 'item ' + (idx + 1) + ' quantity', 0.01, 10000));
    const price = money2(number(it.unit_price === undefined || it.unit_price === '' ? 0 : it.unit_price, 'item ' + (idx + 1) + ' unit price', 0, 10000000));
    return { sort_order: idx + 1, item_name: name, description, quantity: qty, unit, unit_price: price, line_total: money2(qty * price) };
  });
}
async function insertItems(c, quoteId, items, isDemo) {
  for (const it of items) {
    await c.query('INSERT INTO quotation_items(quotation_id, sort_order, item_name, description, quantity, unit, unit_price, line_total, is_demo) VALUES(?,?,?,?,?,?,?,?,?)',
      [quoteId, it.sort_order, it.item_name, it.description || null, it.quantity, it.unit || 'Nos', it.unit_price, it.line_total, isDemo ? 1 : 0]);
  }
}
function calcTotals(items, input, existing) {
  const subtotal = money2(items.reduce((s, it) => s + Number(it.line_total || 0), 0));
  const rawDiscount = input.discount_amount !== undefined && input.discount_amount !== null && input.discount_amount !== '' ? input.discount_amount : (existing && existing.discount_amount != null ? existing.discount_amount : 0);
  const discount = money2(Math.min(subtotal, number(rawDiscount, 'discount', 0, 100000000)));
  const rawGstPct = input.gst_percent !== undefined && input.gst_percent !== null && input.gst_percent !== '' ? input.gst_percent : (existing && existing.gst_percent != null ? existing.gst_percent : 0);
  const gstPercent = money2(number(rawGstPct, 'GST percentage', 0, 28));
  const taxable = money2(subtotal - discount);
  const gst = money2(taxable * gstPercent / 100);
  const total = money2(taxable + gst);
  const rawSubsidy = input.subsidy_amount !== undefined && input.subsidy_amount !== null && input.subsidy_amount !== '' ? input.subsidy_amount : (existing && existing.subsidy_amount != null ? existing.subsidy_amount : 0);
  const subsidy = money2(Math.min(total, number(rawSubsidy, 'subsidy amount', 0, 100000000)));
  const net = money2(total - subsidy);
  return { subtotal, discount_amount: discount, gst_percent: gstPercent, gst_amount: gst, total_amount: total, subsidy_amount: subsidy, net_payable: net };
}
function emiPlan(net, months, monthly) {
  const m = Math.max(1, Math.round(Number(months) || 12));
  const amount = Number(monthly) || money2(Number(net) / m);
  const schedule = [];
  const d = new Date();
  for (let i = 1; i <= m; i++) {
    const due = new Date(d.getFullYear(), d.getMonth() + i, 5);
    schedule.push({ no: i, due: due.getFullYear() + '-' + String(due.getMonth() + 1).padStart(2, '0') + '-' + String(due.getDate()).padStart(2, '0'), amount: i === m ? money2(Number(net) - amount * (m - 1)) : amount });
  }
  return { months: m, monthly: amount, net_payable: money2(net), schedule };
}
async function nextQuoteNo(c) {
  const d = new Date(), ym = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0');
  const [[row]] = await c.query('SELECT COUNT(*) n FROM quotations WHERE quotation_no LIKE ?', ['SV-QT-' + ym + '-%']);
  let seq = Number(row && row.n || 0) + 1;
  for (let i = 0; i < 25; i++) {
    const no = 'SV-QT-' + ym + '-' + String(seq + i).padStart(4, '0');
    const [[exists]] = await c.query('SELECT id FROM quotations WHERE quotation_no=?', [no]);
    if (!exists) return no;
  }
  return 'SV-QT-' + ym + '-' + Date.now().toString(36).toUpperCase();
}
function numOr(value, fallback) { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : fallback; }

router.get('/', requireLogin, async (req, res) => {
  try {
    const actor = await actorOf(req);
    let sql = QUOTE_SELECT, params = [], clauses = [];
    if (actor.kind === 'customer') {
      clauses.push('q.customer_id=?'); params.push(actor.user.id);
      clauses.push("q.status IN ('sent','accepted','rejected')");
    } else if (canViewAll(actor)) {
      if (req.query.status && ['draft', 'sent', 'accepted', 'rejected', 'expired'].includes(String(req.query.status))) { clauses.push('q.status=?'); params.push(String(req.query.status)); }
      if (req.query.visit_id && /^\d+$/.test(String(req.query.visit_id))) { clauses.push('q.field_visit_id=?'); params.push(Number(req.query.visit_id)); }
    } else fail('You do not have access to quotations', 403);
    sql += (clauses.length ? ' WHERE ' + clauses.join(' AND ') : '') + ' ORDER BY q.created_at DESC, q.id DESC LIMIT 300';
    const [quotes] = await db.query(sql, params);
    const ids = quotes.map(q => q.id);
    if (ids.length) {
      const [items] = await db.query('SELECT quotation_id, COUNT(*) item_count FROM quotation_items WHERE quotation_id IN (' + ids.map(() => '?').join(',') + ') GROUP BY quotation_id', ids);
      const map = Object.fromEntries(items.map(r => [Number(r.quotation_id), Number(r.item_count)]));
      quotes.forEach(q => { q.item_count = map[Number(q.id)] || 0; });
    }
    res.json({ success: true, quotes });
  } catch (e) { error(res, e, 'quotes_list'); }
});

// Visits where the field engineer has submitted site details and Sales can price a quote.
router.get('/visits/ready', requireLogin, async (req, res) => {
  try {
    const actor = await actorOf(req);
    if (!canViewAll(actor)) fail('Only Sales can prepare quotations', 403);
    const [visits] = await db.query(`SELECT fv.id visit_id, fv.booking_id, fv.user_id customer_id, fv.property_id, fv.emp_id,
        fv.scheduled_date, fv.scheduled_time, fv.status visit_status, fv.visit_purpose, fv.roof_type, fv.roof_condition,
        fv.shading_analysis, fv.azimuth_degrees, fv.structural_capacity_kw, fv.required_materials, fv.safety_hazards,
        fv.customer_notes, fv.followup_recommendation, fv.is_demo,
        u.name customer_name, u.phone customer_phone, u.email customer_email,
        b.booking_reference, b.service booking_service, b.address booking_address, b.city booking_city, b.state booking_state,
        b.pincode booking_pincode, b.electricity_bill, b.solar_requirement, b.notes booking_notes,
        cp.property_name, cp.property_type, cp.address property_address, cp.city property_city, cp.state property_state,
        cp.roof_area_sqft, cp.consumer_no, cp.discom, cp.monthly_bill,
        e.name engineer_name,
        (SELECT COUNT(*) FROM quotations q WHERE q.field_visit_id=fv.id AND q.status IN ('draft','sent','accepted')) active_quotes
      FROM field_visits fv JOIN users u ON u.id=fv.user_id JOIN bookings b ON b.id=fv.booking_id
      JOIN employees e ON e.id=fv.emp_id LEFT JOIN customer_properties cp ON cp.id=fv.property_id
      WHERE fv.status NOT IN ('cancelled','postponed','unsuccessful')
        AND (fv.status IN ('report_submitted','completed') OR fv.roof_type IS NOT NULL OR fv.structural_capacity_kw IS NOT NULL OR fv.shading_analysis IS NOT NULL OR fv.followup_recommendation IS NOT NULL)
      ORDER BY fv.updated_at DESC, fv.id DESC LIMIT 150`);
    visits.forEach(v => { v.active_quotes = Number(v.active_quotes || 0); v.kw = Number(v.structural_capacity_kw) || parseFloat(v.solar_requirement) || 3; });
    res.json({ success: true, visits });
  } catch (e) { error(res, e, 'quotes_ready_visits'); }
});

router.get('/:id', requireLogin, async (req, res) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) fail('Quotation not found', 404);
    const actor = await actorOf(req);
    const quote = await detail(Number(req.params.id), actor);
    res.json({ success: true, quote });
  } catch (e) { error(res, e, 'quotes_detail'); }
});

// Only Sales Executive can price (create) a quotation from a visit whose site details are complete.
router.post('/', requireLogin, async (req, res) => {
  try {
    const actor = await actorOf(req);
    if (actor.kind !== 'sales') fail('Only Sales can price a quotation', 403);
    const body = req.body || {};
    const visitId = number(body.visit_id !== undefined ? body.visit_id : body.field_visit_id, 'site visit', 1, 2147483647);
    const items = parseItems(body.items);
    const created = await db.transaction(async c => {
      const [[fv]] = await c.query(`SELECT fv.*, b.user_name, b.user_phone, b.user_email, b.service, b.address, b.city, b.state, b.pincode,
          b.electricity_bill, b.solar_requirement, cp.property_name, cp.roof_area_sqft, cp.consumer_no, cp.discom
        FROM field_visits fv JOIN bookings b ON b.id=fv.booking_id LEFT JOIN customer_properties cp ON cp.id=fv.property_id WHERE fv.id=? LIMIT 1`, [visitId]);
      if (!fv) fail('Site visit not found', 404);
      if (['cancelled', 'postponed', 'unsuccessful'].includes(fv.status)) fail('This visit is closed and cannot be quoted', 409);
      const hasSiteDetails = ['report_submitted', 'completed'].includes(fv.status) || fv.roof_type || fv.structural_capacity_kw || fv.shading_analysis || fv.followup_recommendation;
      if (!hasSiteDetails) fail('Field engineer has not submitted the site details for this visit yet', 409);
      const [[existing]] = await c.query("SELECT id FROM quotations WHERE field_visit_id=? AND status IN ('draft','sent','accepted') LIMIT 1", [visitId]);
      if (existing) fail('This visit already has an active quotation. Edit that quotation instead.', 409);
      const kw = money2(number(body.system_size_kw !== undefined && body.system_size_kw !== '' ? body.system_size_kw : numOr(fv.structural_capacity_kw, numOr(parseFloat(fv.solar_requirement), 3)), 'system size', 0.5, 1000));
      const totals = calcTotals(items, body, null);
      const units = Math.round(kw * 4.2 * 365);
      const savings = Math.round(units * 8);
      const payback = savings > 0 && totals.net_payable > 0 ? Number((totals.net_payable / savings).toFixed(1)) : null;
      const panels = Math.max(2, Math.ceil(kw * 1000 / 550));
      const valid = body.valid_until ? isoDate(body.valid_until, 'valid until') : (() => { const d = new Date(); d.setDate(d.getDate() + 15); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
      const no = await nextQuoteNo(c);
      const sendNow = body.send === true;
      const [r] = await c.query(`INSERT INTO quotations(quotation_no, customer_id, property_id, booking_id, field_visit_id, system_size_kw,
          panel_type, panel_count, inverter_spec, structure_type, gross_amount, subsidy_amount, net_payable,
          estimated_annual_units_kwh, estimated_annual_savings, payback_years, status, valid_until, notes,
          subtotal, discount_amount, gst_percent, gst_amount, total_amount, created_by, created_by_name, is_demo, sent_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [no, fv.user_id, fv.property_id || null, fv.booking_id || null, fv.id, kw,
          body.panel_type ? text(String(body.panel_type), 'panel type', 100, false) : 'Mono PERC Half-Cut 550W (DCR Approved)',
          body.panel_count !== undefined && body.panel_count !== '' ? Math.round(number(body.panel_count, 'panel count', 1, 500)) : panels,
          body.inverter_spec ? text(String(body.inverter_spec), 'inverter specification', 100, false) : 'Grid-Tied String Inverter (IP65)',
          body.structure_type ? text(String(body.structure_type), 'structure type', 100, false) : 'Hot-Dip Galvanized Elevated Structure (1.5m)',
          totals.total_amount, totals.subsidy_amount, totals.net_payable, units, savings, payback,
          sendNow ? 'sent' : 'draft', valid, body.notes ? text(String(body.notes), 'notes', 2000, false) : null,
          totals.subtotal, totals.discount_amount, totals.gst_percent, totals.gst_amount, totals.total_amount,
          actor.user.id, actor.user.name || null, fv.is_demo ? 1 : 0, sendNow ? new Date() : null]);
      await insertItems(c, r.insertId, items, fv.is_demo);
      return r.insertId;
    });
    const quote = await detail(created, actor);
    res.status(201).json({ success: true, message: quote.status === 'sent' ? 'Quotation sent to customer' : 'Quotation draft saved', quote });
  } catch (e) { error(res, e, 'quotes_create'); }
});

router.put('/:id', requireLogin, async (req, res) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) fail('Quotation not found', 404);
    const actor = await actorOf(req);
    if (!canEdit(actor)) fail(actor.kind === 'customer' ? 'Only Sales can edit a quotation' : 'Only Sales, boss or admin can edit a quotation', 403);
    const id = Number(req.params.id), body = req.body || {};
    await db.transaction(async c => {
      const [[q]] = await c.query('SELECT * FROM quotations WHERE id=? LIMIT 1', [id]);
      if (!q) fail('Quotation not found', 404);
      if (['accepted', 'rejected', 'expired'].includes(q.status)) fail('Accepted or rejected quotations cannot be edited', 409);
      const existingItems = await itemsFor(id, c);
      let items = existingItems;
      if (body.items !== undefined) items = parseItems(body.items);
      let totals = { subtotal: Number(q.subtotal || 0), discount_amount: Number(q.discount_amount || 0), gst_percent: Number(q.gst_percent || 0), gst_amount: Number(q.gst_amount || 0), total_amount: Number(q.total_amount || q.gross_amount || 0), subsidy_amount: Number(q.subsidy_amount || 0), net_payable: Number(q.net_payable || 0) };
      const touchesMoney = body.items !== undefined || body.discount_amount !== undefined || body.gst_percent !== undefined || body.subsidy_amount !== undefined;
      if (touchesMoney) {
        if (!items.length) fail('Add at least one line item before changing totals');
        totals = calcTotals(items, body, q);
      } else if (body.subsidy_amount !== undefined) {
        const total = Number(totals.total_amount || q.gross_amount || 0), sub = money2(Math.min(total, number(body.subsidy_amount, 'subsidy amount', 0, 100000000)));
        totals.subsidy_amount = sub; totals.net_payable = money2(total - sub);
      }
      const kw = body.system_size_kw !== undefined && body.system_size_kw !== '' ? money2(number(body.system_size_kw, 'system size', 0.5, 1000)) : Number(q.system_size_kw);
      const units = Math.round(kw * 4.2 * 365), savings = Math.round(units * 8);
      const payback = savings > 0 && totals.net_payable > 0 ? Number((totals.net_payable / savings).toFixed(1)) : q.payback_years;
      const valid = body.valid_until !== undefined && body.valid_until !== '' ? isoDate(body.valid_until, 'valid until') : q.valid_until;
      const notes = body.notes !== undefined ? (body.notes === null ? null : text(String(body.notes), 'notes', 2000, false)) : q.notes;
      await c.query(`UPDATE quotations SET system_size_kw=?, panel_type=?, panel_count=?, inverter_spec=?, structure_type=?,
          gross_amount=?, subsidy_amount=?, net_payable=?, estimated_annual_units_kwh=?, estimated_annual_savings=?, payback_years=?,
          valid_until=?, notes=?, subtotal=?, discount_amount=?, gst_percent=?, gst_amount=?, total_amount=?, updated_at=NOW() WHERE id=?`,
        [kw,
          body.panel_type !== undefined ? text(String(body.panel_type), 'panel type', 100, false) : q.panel_type,
          body.panel_count !== undefined && body.panel_count !== '' ? Math.round(number(body.panel_count, 'panel count', 1, 500)) : q.panel_count,
          body.inverter_spec !== undefined ? text(String(body.inverter_spec), 'inverter specification', 100, false) : q.inverter_spec,
          body.structure_type !== undefined ? text(String(body.structure_type), 'structure type', 100, false) : q.structure_type,
          totals.total_amount, totals.subsidy_amount, totals.net_payable, units, savings, payback, valid, notes,
          totals.subtotal, totals.discount_amount, totals.gst_percent, totals.gst_amount, totals.total_amount, id]);
      if (body.items !== undefined) {
        await c.query('DELETE FROM quotation_items WHERE quotation_id=?', [id]);
        await insertItems(c, id, items, Number(q.is_demo) ? 1 : 0);
      }
    });
    const quote = await detail(id, actor);
    res.json({ success: true, message: 'Quotation updated', quote });
  } catch (e) { error(res, e, 'quotes_update'); }
});

router.post('/:id/send', requireLogin, async (req, res) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) fail('Quotation not found', 404);
    const actor = await actorOf(req);
    if (!canEdit(actor)) fail('Only Sales, boss or admin can send a quotation', 403);
    const id = Number(req.params.id);
    const result = await db.transaction(async c => {
      const [[q]] = await c.query('SELECT * FROM quotations WHERE id=? LIMIT 1', [id]);
      if (!q) fail('Quotation not found', 404);
      if (q.status === 'sent') fail('This quotation is already sent to the customer', 409);
      if (q.status !== 'draft') fail('Only draft quotations can be sent', 409);
      const [[cnt]] = await c.query('SELECT COUNT(*) n FROM quotation_items WHERE quotation_id=?', [id]);
      if (!Number(cnt && cnt.n || 0) && !(Number(q.gross_amount) > 0)) fail('Add at least one line item before sending', 400);
      if (!q.valid_until) { const d = new Date(); d.setDate(d.getDate() + 15); q.valid_until = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
      await c.query("UPDATE quotations SET status='sent', sent_at=COALESCE(sent_at,NOW()), valid_until=COALESCE(valid_until,?), updated_at=NOW() WHERE id=?", [q.valid_until, id]);
      return id;
    });
    res.json({ success: true, message: 'Quotation sent to customer', quote: await detail(result, actor) });
  } catch (e) { error(res, e, 'quotes_send'); }
});

// Customer accepts their own sent quotation. This confirms the booking and creates the EMI plan step.
router.post('/:id/accept', requireLogin, async (req, res) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) fail('Quotation not found', 404);
    const actor = await actorOf(req);
    if (actor.kind !== 'customer') fail('Only the customer can accept this quotation', 403);
    const id = Number(req.params.id);
    const months = number(req.body && req.body.emi_months !== undefined && req.body.emi_months !== '' ? req.body.emi_months : 12, 'EMI months', 1, 60);
    const result = await db.transaction(async c => {
      const [[q]] = await c.query('SELECT * FROM quotations WHERE id=? LIMIT 1', [id]);
      if (!q || Number(q.customer_id) !== Number(actor.user.id)) fail('Quotation not found', 404);
      if (q.status === 'accepted') fail('This quotation is already accepted', 409);
      if (q.status !== 'sent') fail('This quotation is not open for acceptance', 409);
      const [[cust]] = await c.query('SELECT id,name,phone,email FROM users WHERE id=? LIMIT 1', [actor.user.id]);
      const prop = q.property_id ? (await c.query('SELECT * FROM customer_properties WHERE id=? LIMIT 1', [q.property_id]))[0][0] : null;
      let bookingId = q.booking_id ? Number(q.booking_id) : null;
      if (bookingId) {
        const [[bk]] = await c.query('SELECT id,status FROM bookings WHERE id=? AND user_id=? LIMIT 1', [bookingId, actor.user.id]);
        if (!bk) bookingId = null;
        else if (['pending', 'approved'].includes(bk.status)) await c.query("UPDATE bookings SET status='approved', updated_at=NOW() WHERE id=?", [bookingId]);
      }
      if (!bookingId) {
        const address = (prop && prop.address) || (q.property_address) || 'Site address on booking';
        const [r] = await c.query(`INSERT INTO bookings(user_id, user_name, user_phone, user_email, service, visit_date, visit_time, address, city, state, pincode, notes, status, is_demo)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'approved',?)`,
          [cust.id, cust.name, cust.phone, cust.email || null, (Number(q.system_size_kw) || '') + ' kW Rooftop Solar (Quote ' + q.quotation_no + ')', today(), 'To be scheduled',
            address, (prop && prop.city) || 'Ahmedabad', (prop && prop.state) || 'Gujarat', (prop && prop.pincode) || null,
            'Confirmed from accepted quotation ' + q.quotation_no + '. Net payable ₹' + Number(q.net_payable || 0).toFixed(2) + '.', q.is_demo ? 1 : 0]);
        bookingId = r.insertId;
        try { await c.query('UPDATE bookings SET booking_reference=? WHERE id=?', ['SV-BK-' + new Date().getFullYear() + '-' + String(bookingId).padStart(5, '0'), bookingId]); } catch (_) {}
      }
      if (q.field_visit_id) {
        const [[fv]] = await c.query('SELECT id,status FROM field_visits WHERE id=? LIMIT 1', [q.field_visit_id]);
        if (fv && ['report_submitted', 'completed'].includes(fv.status)) await c.query('UPDATE field_visits SET customer_acknowledged=1 WHERE id=?', [fv.id]);
      }
      const monthly = money2(Number(q.net_payable || 0) / months);
      await c.query("UPDATE quotations SET status='accepted', responded_at=NOW(), booking_id=?, emi_months=?, emi_monthly=?, updated_at=NOW() WHERE id=?", [bookingId, months, monthly, id]);
      return id;
    });
    const quote = await detail(result, actor);
    res.json({ success: true, message: 'Quotation accepted. Your booking and EMI plan are ready.', quote });
  } catch (e) { error(res, e, 'quotes_accept'); }
});

router.post('/:id/reject', requireLogin, async (req, res) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) fail('Quotation not found', 404);
    const actor = await actorOf(req);
    if (actor.kind !== 'customer') fail('Only the customer can decline this quotation', 403);
    const id = Number(req.params.id);
    await db.transaction(async c => {
      const [[q]] = await c.query('SELECT * FROM quotations WHERE id=? LIMIT 1', [id]);
      if (!q || Number(q.customer_id) !== Number(actor.user.id)) fail('Quotation not found', 404);
      if (q.status === 'rejected') fail('This quotation is already declined', 409);
      if (q.status !== 'sent') fail('This quotation is not open for response', 409);
      await c.query("UPDATE quotations SET status='rejected', responded_at=NOW(), updated_at=NOW() WHERE id=?", [id]);
    });
    res.json({ success: true, message: 'Quotation declined', quote: await detail(id, actor) });
  } catch (e) { error(res, e, 'quotes_reject'); }
});

module.exports = router;
