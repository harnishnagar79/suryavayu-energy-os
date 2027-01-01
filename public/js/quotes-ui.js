/* SuryaVayu Energy OS — quotation screens aligned to approved v2 designs.
   Sales: navy/gold pricing screen (site details read-only, My Price table, steps, EMI preview).
   Admin / Boss: Quotations list with status tabs and white detail panel in Sales CRM.
   Customer: green hero final price, What you pay for, Accept + subsidy/EMI/next-steps cards.
   Roles, API calls and data flow are unchanged. Light + dark mode, phone-first. */
(function () {
  'use strict';
  var MODE = 'sales';
  var HOST = null;
  var S = { quotes: [], visits: [], filter: 'all', builder: null, me: null, adminEditing: false, emiMonths: 12, custMonths: {}, loaded: false };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]); }); }
  function money(n) { var v = Number(n); return isFinite(v) ? '₹' + Math.round(v).toLocaleString('en-IN') : '₹0'; }
  function money2(n) { var v = Number(n); return isFinite(v) ? '₹' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '₹0'; }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function pct(v) { var n = Number(v); return isFinite(n) ? String(Math.round(n * 100) / 100) : '0'; }
  function dayShort(v) { if (!v) return '—'; var d = new Date(v); if (isNaN(d)) return String(v).slice(0, 10); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }); }
  function dayStamp(v) { if (!v) return '—'; var d = new Date(v); if (isNaN(d)) return String(v).slice(0, 10); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' · ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function toast(m, t) { if (typeof window.showToast === 'function') window.showToast(m, t || 'success'); }
  function demo(r) { return Number(r && r.is_demo) ? ' <span class="qv-tag-demo">Demo</span>' : ''; }
  function initials(n) { var s = String(n || '?').trim().split(/\s+/); return ((s[0] || '?')[0] + (s.length > 1 ? s[s.length - 1][0] : '')).toUpperCase(); }
  function avatar(name, cls) { return '<span class="qv-avatar ' + (cls || '') + '">' + esc(initials(name)) + '</span>'; }
  function cleanText(s) { return String(s == null ? '' : s).replace(/^\[DEMO\]\s*/i, ''); }
  function statusMeta(status) {
    var map = { draft: ['draft', 'Draft', 'Draft'], sent: ['sent', 'Sent', 'Sent'], accepted: ['accepted', 'Accepted', 'Accepted'], rejected: ['rejected', 'Rejected', 'Rejected'], expired: ['rejected', 'Expired', 'Expired'] };
    return map[String(status || '').toLowerCase()] || ['draft', String(status || 'Draft'), String(status || '')];
  }
  function statusPill(status) { var m = statusMeta(status); return '<span class="qv-status ' + m[0] + '">' + esc(m[1].toUpperCase()) + '</span>'; }
  function userPill(name, sub) { return '<div class="qv-user"><span class="qv-avatar gold-av">' + esc(initials(name || 'User')) + '</span><span><span class="un">' + esc(name || 'User') + '</span><span class="ur">' + esc(sub || '') + '</span></span></div>'; }
  function loadingHtml() { return '<div class="qv-scope"><div class="qv-card"><div class="qv-muted"><span class="spinner-border spinner-border-sm me-2"></span>Loading quotations…</div></div></div>'; }
  function areaOf(o) { return cleanText(o && (o.property_city || o.booking_city || o.city || '')) || ''; }
  function siteOf(o) { return cleanText(o && (o.property_name || o.booking_address || o.property_address || '')) || areaOf(o) || 'Site address on booking'; }
  function subsidyFor(kw) { kw = Number(kw) || 0; if (kw <= 0) return 0; if (kw <= 1) return 30000; if (kw <= 2) return 60000; return 78000; }
  function calcState(items, discount, gstPct, subsidy) {
    var sub = (items || []).reduce(function (s, it) { return s + num(it.quantity) * num(it.unit_price); }, 0);
    var disc = Math.min(sub, Math.max(0, num(discount)));
    var taxable = Math.max(0, sub - disc);
    var gp = Math.max(0, num(gstPct));
    var gst = taxable * gp / 100;
    var total = taxable + gst;
    var subAmt = Math.min(total, Math.max(0, num(subsidy)));
    return { sub: sub, disc: disc, gst: gst, gstPct: gp, total: total, subAmt: subAmt, net: total - subAmt };
  }
  function quoteCalc(b) {
    if (b.quote && b.items && b.items.length) {
      var c = calcState(b.items, b.discount_amount, b.gst_percent, b.subsidy_amount);
      return c;
    }
    return calcState(b.items, b.discount_amount, b.gst_percent, b.subsidy_amount);
  }

  /* ---------------- data ---------------- */
  async function loadData() {
    if (MODE === 'customer') {
      var qd = await api('/api/quotes');
      S.quotes = qd.quotes || [];
      try { var me = await api('/api/auth/me'); S.me = me.user || null; } catch (_) { S.me = null; }
    } else {
      var res = await Promise.all([api('/api/quotes'), MODE === 'sales' ? api('/api/quotes/visits/ready') : Promise.resolve({ visits: [] }), api('/api/auth/me').catch(function () { return { user: null }; })]);
      S.quotes = res[0].quotes || [];
      S.visits = MODE === 'sales' ? (res[1].visits || []) : [];
      S.me = res[2].user || null;
    }
    S.loaded = true;
  }
  async function loadAndPaint() {
    if (!HOST) return;
    HOST.innerHTML = loadingHtml();
    try { await loadData(); } catch (e) { HOST.innerHTML = '<div class="qv-scope"><div class="qv-card"><div class="alert alert-danger mb-0">' + esc(e.message || 'Could not load quotations') + '</div></div></div>'; return; }
    paint();
  }

  /* ---------------- shared top bars ---------------- */
  function titleBar(crumb, title, sub, actions) {
    return '<div class="qv-crumb">' + esc(crumb) + '</div>' +
      '<div class="qv-titlebar"><div class="qv-title"><h1>' + title + '</h1><p>' + sub + '</p></div><div class="qv-title-actions">' + (actions || '') + '</div></div>';
  }

  /* ---------------- steps / notices ---------------- */
  function stepRow(n, title, sub, state) {
    var marker = state === 'done' ? '<i class="bi bi-check-lg"></i>' : String(n);
    return '<div class="qv-step ' + (state || '') + '"><span class="n">' + marker + '</span><span class="t"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span></div>';
  }
  function noticeHtml(text, cls) {
    return '<div class="qv-notice ' + (cls || '') + '"><i class="bi bi-shield-exclamation"></i><span>' + esc(text) + '</span></div>';
  }

  /* ---------------- SALES ---------------- */
  function currentCustomer() {
    var b = S.builder; if (!b) return '';
    var d = b.visit || b.quote || {};
    return d.customer_name || (b.quote && b.quote.customer_name) || '';
  }
  function visitRow(v) {
    var title = (v.customer_name || 'Customer') + ' · ' + (v.kw || '—') + ' kW' + (areaOf(v) ? ' · ' + areaOf(v) : '');
    return '<button type="button" class="qv-row" onclick="svqOpenVisit(' + Number(v.visit_id) + ')">' +
      avatar(v.customer_name, 'purple') +
      '<span class="qv-row-main"><strong>' + esc(title) + demo(v) + '</strong><small>' + esc(cleanText(v.engineer_name || 'Field Engineer') + ' · Site details filled ' + dayShort(v.visit_date || v.scheduled_date)) + '</small></span>' +
      '<span class="qv-row-side"><span class="qv-row-amt">' + esc(v.roof_type || 'Roof') + '</span><span class="qv-mini-link">Price it &rarr;</span></span></button>';
  }
  function quoteListRow(q) {
    var title = (q.customer_name || 'Customer') + ' · ' + (q.system_size_kw || '—') + ' kW' + (areaOf(q) ? ' · ' + areaOf(q) : '');
    var m = statusMeta(q.status);
    var dt = q.status === 'accepted' ? (q.responded_at || q.updated_at) : (q.status === 'sent' ? (q.sent_at || q.updated_at) : q.created_at);
    return '<button type="button" class="qv-row' + (S.builder && S.builder.id && Number(S.builder.id) === Number(q.id) ? ' active' : '') + '" onclick="svqEdit(' + Number(q.id) + ')">' +
      avatar(q.customer_name, 'purple') +
      '<span class="qv-row-main"><strong>' + esc(title) + demo(q) + '</strong><small>' + esc((q.created_by_name || 'Sales') + ' · ' + m[2] + ' ' + dayShort(dt)) + '</small></span>' +
      '<span class="qv-row-side"><span class="qv-row-amt">' + money(q.total_amount || q.gross_amount || q.net_payable) + '</span>' + statusPill(q.status) + '</span></button>';
  }
  function salesPickerHtml() {
    var ready = S.visits.filter(function (v) { return !Number(v.active_quotes); });
    var html = '<div class="qv-card">' +
      '<div class="qv-card-head"><h2><i class="bi bi-clipboard2-pulse qv-ico green"></i>Ready for quote</h2><span class="qv-badge">' + ready.length + ' visit' + (ready.length === 1 ? '' : 's') + '</span></div>';
    html += ready.length ? '<div class="qv-rows">' + ready.slice(0, 30).map(visitRow).join('') + '</div>' :
      '<div class="qv-empty">No visits with site details yet. When the field engineer submits the site report, the visit appears here.</div>';
    html += '</div><div class="qv-card">' +
      '<div class="qv-card-head"><h2><i class="bi bi-files qv-ico green"></i>My Quotations</h2><span class="qv-badge">' + S.quotes.length + ' total</span></div>';
    html += S.quotes.length ? '<div class="qv-rows">' + S.quotes.slice(0, 50).map(quoteListRow).join('') + '</div>' :
      '<div class="qv-empty">No quotations yet. Pick a visit above to add your price.</div>';
    html += '</div>';
    return html;
  }
  function siteCardHtml(b) {
    var d = b.visit || b.quote || {};
    var kw = b.system_size_kw || d.kw || d.structural_capacity_kw || d.system_size_kw || '—';
    var site = areaOf(d) || '—';
    var roof = [d.roof_type, d.roof_condition].filter(Boolean).join(' · ') || '—';
    var sun = d.shading_analysis || 'Clear';
    var load = d.structural_capacity_kw ? num(d.structural_capacity_kw) + ' kW' : (kw !== '—' ? kw + ' kW' : '—');
    var visitDate = d.visit_date || d.scheduled_date;
    var eng = d.engineer_name || '—';
    var boxes = [
      ['Customer', d.customer_name || '—'],
      ['Site', site],
      ['Roof', roof],
      ['System Size', kw !== '—' ? kw + ' kW rooftop' : '—'],
      ['Shadow Check', sun],
      ['Sanction Load', load],
      ['Visit Date', dayShort(visitDate)],
      ['Engineer', eng]
    ];
    return '<div class="qv-card">' +
      '<div class="qv-card-head"><h2><i class="bi bi-clipboard2-pulse qv-ico green"></i>Site Details from Field Engineer</h2>' +
      '<span class="qv-badge">' + (visitDate ? 'Filled ' + esc(dayShort(visitDate)) : 'Field visit') + '</span></div>' +
      '<div class="qv-site-grid">' + boxes.map(function (x) {
        return '<div class="qv-tile"><span class="qv-label">' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>';
      }).join('') + '</div></div>';
  }
  function fieldHtml(id, label, type, value, ro, extra) {
    return '<label class="qv-field"><span class="qv-label">' + esc(label) + '</span><input id="' + id + '" class="qv-input' + (type === 'date' ? ' light' : '') + '" type="' + type + '" value="' + esc(value == null ? '' : String(value)) + '"' + (extra || '') + (ro ? ' disabled' : '') + '/></label>';
  }
  function itemsEditorHtml(items, ro) {
    var html = '<div class="qv-table-wrap"><table class="qv-table edit"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>';
    (items || []).forEach(function (it, idx) {
      var line = num(it.quantity) * num(it.unit_price);
      html += '<tr class="qv-item-row" data-unit="' + esc(it.unit || 'Nos') + '">' +
        '<td class="qv-item-cell"><input class="qv-input qv-iname" type="text" value="' + esc(cleanText(it.item_name || '')) + '" placeholder="Item name"' + (ro ? ' disabled' : '') + '/>' +
        '<input class="qv-input qv-idesc" type="text" value="' + esc(it.description || '') + '" placeholder="Description (optional)"' + (ro ? ' disabled' : '') + '/></td>' +
        '<td class="num"><input class="qv-input qv-iqty" type="number" min="0.01" step="0.01" value="' + esc(it.quantity || 1) + '"' + (ro ? ' disabled' : ' oninput="svqRecalc()"') + '/></td>' +
        '<td class="num"><div class="qv-rupee"><span>₹</span><input class="qv-input qv-irate" type="number" min="0" step="0.01" value="' + esc(it.unit_price || 0) + '"' + (ro ? ' disabled' : ' oninput="svqRecalc()"') + '/></div></td>' +
        '<td class="num"><div class="qv-lineamt"><b class="qv-iline">' + money2(line) + '</b>' + (ro ? '' : '<button type="button" class="qv-x-btn" onclick="svqRemoveItem(' + idx + ')" aria-label="Remove item"><i class="bi bi-x-lg"></i></button>') + '</div></td></tr>';
    });
    html += '</tbody></table></div>';
    if (!ro) html += '<div class="qv-addrow"><button type="button" class="qv-linkbtn" onclick="svqAddItem()"><i class="bi bi-plus-lg"></i>Add item</button></div>';
    return html;
  }
  function settingsHtml(b, ro) {
    return '<details class="qv-more"><summary><i class="bi bi-sliders"></i> Quote settings <span class="qv-muted">system, GST, subsidy, validity, notes</span></summary>' +
      '<div class="qv-more-grid">' +
      fieldHtml('svqKw', 'System size (kW)', 'number', b.system_size_kw, ro, ' step="0.5" min="0.5"') +
      fieldHtml('svqPanels', 'Panel count', 'number', b.panel_count, ro, ' min="1"') +
      fieldHtml('svqGst', 'GST %', 'number', b.gst_percent, ro, ' step="0.01" min="0" max="28" oninput="svqRecalc()"') +
      fieldHtml('svqSubsidy', 'State subsidy (₹)', 'number', b.subsidy_amount, ro, ' step="1" min="0" oninput="svqRecalc()"') +
      fieldHtml('svqValid', 'Valid until', 'date', String(b.valid_until || '').slice(0, 10), ro) +
      fieldHtml('svqPanelType', 'Panel type', 'text', b.panel_type, ro) +
      fieldHtml('svqInverter', 'Inverter', 'text', b.inverter_spec, ro) +
      fieldHtml('svqStructure', 'Structure', 'text', b.structure_type, ro) +
      '</div><div class="qv-more-grid one"><label class="qv-field"><span class="qv-label">Notes for customer</span><textarea id="svqNotes" class="qv-input qv-textarea" rows="2"' + (ro ? ' disabled' : '') + ' placeholder="Warranty, timeline, payment terms...">' + esc(b.notes || '') + '</textarea></label></div>' +
      '</details>';
  }
  function totalsHtml(c, b, ro) {
    return '<div class="qv-total-line"><span class="lbl">Items total</span><b id="qvSubtotal">' + money2(c.sub) + '</b></div>' +
      '<div class="qv-total-line"><div class="qv-disc-row"><span class="lbl">Discount to give</span>' +
        (ro ? '' : '<span class="qv-pill-input">₹<input id="svqDiscount" class="qv-disc-input" type="number" min="0" step="1" value="' + esc(b.discount_amount || 0) + '" oninput="svqRecalc()"/></span>') +
      '</div><b class="qv-orange" id="qvDiscountText">' + (c.disc > 0 ? '− ' : '') + money2(c.disc) + '</b></div>' +
      '<div class="qv-total-line"><span class="lbl" id="qvGstLabel">GST ' + esc(pct(c.gstPct)) + '% (on solar)</span><b id="qvGst">' + money2(c.gst) + '</b></div>' +
      '<div class="qv-final"><span class="lbl">Final price to customer</span><b class="amt" id="qvFinalAmt">' + money2(c.total) + '</b></div>' +
      '<div class="qv-footnote"><i class="bi bi-info-circle"></i>Customer sees this final price with subsidy note. EMI plan appears after customer accepts.</div>';
  }
  function myPriceCardHtml(b) {
    var ro = !!b.readOnly;
    var c = quoteCalc(b);
    return '<div class="qv-card" id="svqSheet">' +
      '<div class="qv-card-head"><h2><i class="bi bi-table qv-ico green"></i>My Price</h2><span class="qv-badge soft">Sales only</span></div>' +
      itemsEditorHtml(b.items, ro) +
      totalsHtml(c, b, ro) +
      (ro ? '' : settingsHtml(b, ro)) +
      (b.quote && b.quote.status === 'accepted' ? '<div class="qv-note-lock">Accepted by the customer. Booking and EMI step are confirmed. This quotation is locked.</div>' : '') +
      (b.quote && b.quote.status === 'rejected' ? '<div class="qv-note-lock">Declined by the customer. This quotation is locked.</div>' : '') +
      '</div>';
  }
  function stepsCardHtml(b) {
    var status = b && b.quote ? b.quote.status : (b ? 'draft' : null);
    var eng = b && b.visit && b.visit.engineer_name ? cleanText(b.visit.engineer_name) : 'Field Engineer';
    var s1 = 'Done by ' + eng + ', Field Engineer', s2 = 'You are here', s3 = 'Customer page with Accept button', s4 = 'Booking confirmed after accept';
    var st = ['pending', 'pending', 'pending', 'pending'];
    if (b) {
      if (status === 'accepted') { st = ['done', 'done', 'done', 'done']; }
      else if (status === 'sent') { st = ['done', 'done', 'active', 'pending']; s1 = 'Site visit and details done'; s2 = 'Price sent to customer'; }
      else if (status === 'rejected') { st = ['done', 'done', 'rejected', 'pending']; s2 = 'Price was sent'; s3 = 'Customer declined'; }
      else { st = ['done', 'active', 'pending', 'pending']; }
    }
    return '<div class="qv-card"><div class="qv-card-head"><h2><i class="bi bi-list-check qv-ico green"></i>Quotation Steps</h2></div><div class="qv-steps">' +
      stepRow(1, 'Site visit and details', s1, st[0]) +
      stepRow(2, 'Sales adds price', s2, st[1]) +
      stepRow(3, 'Customer accepts', s3, st[2]) +
      stepRow(4, 'Booking and EMI', s4, st[3]) +
      '</div></div>';
  }
  var MONTH_OPTIONS = [3, 6, 9, 12, 18, 24];
  function monthsSelect(id, value, handler) {
    return '<select id="' + id + '" class="qv-pill-select" onchange="' + handler + '">' + MONTH_OPTIONS.map(function (m) {
      return '<option value="' + m + '"' + (Number(value) === m ? ' selected' : '') + '>' + m + ' months</option>';
    }).join('') + '</select>';
  }
  function emiPreviewHtml(b) {
    if (!b) return '<div class="qv-card"><div class="qv-card-head"><h2><i class="bi bi-calculator qv-ico green"></i>EMI Preview</h2></div><div class="qv-empty">Pick a visit or quotation to see the EMI preview.</div></div>';
    var c = quoteCalc(b);
    var months = S.emiMonths || 12;
    var monthly = c.net > 0 ? Math.round(c.net / months) : 0;
    return '<div class="qv-card"><div class="qv-card-head"><h2><i class="bi bi-calculator qv-ico green"></i>EMI Preview</h2>' + monthsSelect('svqEmiMonths', months, 'svqMonthChange(this.value)') + '</div>' +
      '<div class="qv-emi-rows">' +
      '<div class="qv-emi-row"><span>After state subsidy</span><b class="green" id="qvEmiSubsidy">' + (c.subAmt > 0 ? '− ' : '') + money(c.subAmt) + '</b></div>' +
      '<div class="qv-emi-row"><span>Customer share</span><b id="qvEmiShare">' + money2(c.net) + '</b></div>' +
      '<div class="qv-emi-row"><span id="qvEmiMonthlyLabel">Monthly EMI (' + months + ' mo)</span><b id="qvEmiMonthly">' + money(monthly) + '</b></div>' +
      '</div>' +
      '<div class="qv-footnote"><i class="bi bi-info-circle"></i>Subsidy and GST can be changed in Quote settings.</div></div>';
  }
  function paintSales() {
    var b = S.builder;
    var me = S.me || (typeof window.CU !== 'undefined' && window.CU) || {};
    var cust = currentCustomer();
    var actions = '';
    if (b) actions += '<button type="button" class="qv-btn" onclick="svqBack()"><i class="bi bi-arrow-left"></i>All quotations</button>';
    actions += userPill(me.name || 'Sales', 'Sales Executive');
    if (b && !b.readOnly) {
      actions += '<button type="button" class="qv-btn" onclick="svqSave(false)"><i class="bi bi-save"></i>' + (b.id ? 'Save changes' : 'Save draft') + '</button>';
      if (!b.quote || b.quote.status === 'draft') actions += '<button type="button" class="qv-btn gold" onclick="svqSave(true)"><i class="bi bi-send"></i>Send to customer</button>';
    }
    var html = '<div class="qv-scope qv-sales">' +
      titleBar('SuryaVayu › Sales › Quotation',
        b ? 'Quotation for ' + esc(cust || 'Customer') : 'Quotations',
        b ? 'Site details filled by Field Engineer. Now add your price and send.' : 'Site details filled by Field Engineer. Pick a visit to add your price and send.',
        actions) +
      '<div class="qv-cols qv-sales-cols"><div class="qv-main">' +
      (b ? siteCardHtml(b) + myPriceCardHtml(b) : salesPickerHtml()) +
      '</div><aside class="qv-side">' +
      stepsCardHtml(b) +
      noticeHtml('Only sales and boss see price. Field engineer never sees your pricing.') +
      emiPreviewHtml(b) +
      '</aside></div></div>';
    HOST.innerHTML = html;
  }

  /* ---------------- ADMIN ---------------- */
  function adminMetaDate(q) { return q.status === 'accepted' ? (q.responded_at || q.updated_at || q.created_at) : (q.status === 'rejected' ? (q.responded_at || q.updated_at || q.created_at) : (q.sent_at || q.created_at)); }
  function adminListRow(q) {
    var title = (q.customer_name || 'Customer') + ' · ' + (q.system_size_kw || '—') + ' kW' + (areaOf(q) ? ' · ' + areaOf(q) : '');
    var m = statusMeta(q.status);
    var dt = adminMetaDate(q);
    var active = S.builder && S.builder.id && Number(S.builder.id) === Number(q.id);
    return '<button type="button" class="qv-row' + (active ? ' active' : '') + '" onclick="svqEdit(' + Number(q.id) + ')">' +
      avatar(q.customer_name, 'purple') +
      '<span class="qv-row-main"><strong>' + esc(title) + demo(q) + '</strong><small>' + esc((q.created_by_name || 'Sales') + ' · ' + m[2] + ' ' + dayShort(dt) + (q.status === 'accepted' && q.emi_months ? ' · EMI on ' + q.emi_months + ' mo' : '')) + '</small></span>' +
      '<span class="qv-row-side"><span class="qv-row-amt">' + money(q.total_amount || q.gross_amount || q.net_payable) + '</span>' + statusPill(q.status) + '</span></button>';
  }
  function adminDetailViewHtml(b) {
    var q = b.quote || {};
    var items = b.items || [];
    var c = calcState(items, q.discount_amount, q.gst_percent, q.subsidy_amount);
    var total = Number(q.total_amount || q.gross_amount || c.total);
    var lock = ['accepted', 'rejected', 'expired'].indexOf(String(q.status)) >= 0;
    var metaDate = q.status === 'accepted' ? (q.responded_at || q.updated_at) : (q.sent_at || q.created_at);
    var html = '<div class="qv-card qv-detail-card">' +
      '<div class="qv-card-head"><h2><i class="bi bi-file-earmark-text qv-ico green"></i>' + esc((q.customer_name || 'Customer') + ' · ' + (q.system_size_kw || '—') + ' kW') + '</h2>' + statusPill(q.status) + '</div>' +
      '<div class="qv-meta3">' +
        '<div class="qv-tile"><span class="qv-label">Sales person</span><b>' + esc(q.created_by_name || 'Sales') + '</b></div>' +
        '<div class="qv-tile"><span class="qv-label">Site</span><b>' + esc(areaOf(q) || siteOf(q)) + '</b></div>' +
        '<div class="qv-tile"><span class="qv-label">' + (q.status === 'accepted' ? 'Accepted' : 'Date') + '</span><b>' + esc(dayStamp(metaDate)) + '</b></div>' +
      '</div>' +
      '<table class="qv-table view"><thead><tr><th>Item</th><th class="num">Amount</th></tr></thead><tbody>' +
      (items.length ? items.map(function (it) {
        return '<tr><td><b>' + esc(cleanText(it.item_name || 'Item')) + '</b><small class="qv-subline">' + esc(num(it.quantity) + ' ' + (it.unit || 'Nos')) + '</small></td><td class="num"><b>' + money2(it.line_total != null ? it.line_total : num(it.quantity) * num(it.unit_price)) + '</b></td></tr>';
      }).join('') : '<tr><td><b>' + esc(cleanText(q.panel_type || 'Solar system package')) + '</b><small class="qv-subline">' + esc((q.system_size_kw || '—') + ' kW · ' + (q.panel_count || '—') + ' panels') + '</small></td><td class="num"><b>' + money2(q.gross_amount || total) + '</b></td></tr>') +
      (Number(q.discount_amount) > 0 ? '<tr class="qv-disc-line"><td>Discount</td><td class="num">− ' + money2(q.discount_amount) + '</td></tr>' : '') +
      (Number(q.gst_amount) > 0 ? '<tr class="qv-disc-line"><td>GST (' + esc(pct(q.gst_percent || 0)) + '%)</td><td class="num">' + money2(q.gst_amount) + '</td></tr>' : '') +
      '</tbody></table>' +
      '<div class="qv-final"><span class="lbl">Final price</span><b class="amt">' + money(total) + '</b></div>' +
      noticeHtml(lock ? 'Accepted and declined quotations are locked from edits.' : 'Boss can edit any quote or discount. Changes are saved to the quotation.', lock ? 'muted' : '') +
      '<div class="qv-actionbar">' +
        '<button type="button" class="qv-btn gold" onclick="svqAdminEdit()"' + (lock ? ' disabled title="Locked"' : '') + '><i class="bi bi-pencil"></i>Edit quote</button>' +
        '<button type="button" class="qv-btn outline" onclick="svqAdminSend()"' + (lock || q.status === 'sent' ? ' disabled' : '') + '><i class="bi bi-send"></i>Send again</button>' +
        '<button type="button" class="qv-btn danger-sq" onclick="svqCloseDetail()" aria-label="Close"><i class="bi bi-x-lg"></i></button>' +
      '</div></div>';
    return html;
  }
  function adminDetailEditHtml(b) {
    var q = b.quote || {};
    var c = calcState(b.items, b.discount_amount, b.gst_percent, b.subsidy_amount);
    return '<div class="qv-card qv-detail-card" id="svqSheet">' +
      '<div class="qv-card-head"><h2><i class="bi bi-pencil-square qv-ico green"></i>' + esc((q.customer_name || 'Customer') + ' · ' + (b.system_size_kw || q.system_size_kw || '—') + ' kW') + '</h2>' + statusPill(q.status) + '</div>' +
      '<div class="qv-meta3">' +
        '<div class="qv-tile"><span class="qv-label">Sales person</span><b>' + esc(q.created_by_name || 'Sales') + '</b></div>' +
        '<div class="qv-tile"><span class="qv-label">Site</span><b>' + esc(areaOf(q) || siteOf(q)) + '</b></div>' +
        '<div class="qv-tile"><span class="qv-label">Quote no</span><b>' + esc(q.quotation_no || '#' + q.id) + '</b></div>' +
      '</div>' +
      itemsEditorHtml(b.items, false) +
      totalsHtml(c, b, false) +
      settingsHtml(b, false) +
      '<div class="qv-actionbar">' +
        '<button type="button" class="qv-btn gold" onclick="svqSave(false)"><i class="bi bi-check2"></i>Save changes</button>' +
        (q.status === 'draft' ? '<button type="button" class="qv-btn outline" onclick="svqSave(true)"><i class="bi bi-send"></i>Save &amp; send</button>' : '') +
        '<button type="button" class="qv-btn" onclick="svqAdminCancel()">Cancel</button>' +
      '</div></div>';
  }
  function paintAdmin() {
    var counts = { all: S.quotes.length, draft: 0, sent: 0, accepted: 0, rejected: 0 };
    S.quotes.forEach(function (q) { if (counts[q.status] != null) counts[q.status]++; });
    var filtered = S.quotes.filter(function (q) { return S.filter === 'all' || q.status === S.filter; });
    var tabs = [['all', 'All'], ['draft', 'Draft'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['rejected', 'Rejected']].map(function (t) {
      return '<button type="button" class="qv-tab' + (S.filter === t[0] ? ' active' : '') + '" onclick="svqFilter(\'' + t[0] + '\')">' + t[1] + ' <span>' + counts[t[0]] + '</span></button>';
    }).join('');
    var me = S.me || (typeof window.CU !== 'undefined' && window.CU) || {};
    var detail;
    if (!S.builder) detail = '<div class="qv-card qv-detail-card"><div class="qv-empty">Pick a quotation on the left to view it. Use Edit quote to change items, discount or totals.</div></div>';
    else detail = (S.adminEditing && !S.builder.readOnly) ? adminDetailEditHtml(S.builder) : adminDetailViewHtml(S.builder);
    var html = '<div class="qv-scope qv-admin">' +
      titleBar('SuryaVayu › Admin › Quotations', 'Quotations', 'All quotes from every sales person. Open any to check or edit.',
        '<button type="button" class="qv-btn" onclick="svqAdminRefresh()"><i class="bi bi-arrow-clockwise"></i>Refresh</button>' + userPill(me.name || 'Admin', 'Executive · Boss')) +
      '<div class="qv-cols qv-admin-cols">' +
      '<div class="qv-listcard qv-card"><div class="qv-card-head"><h2><i class="bi bi-files qv-ico green"></i>All Quotations</h2><span class="qv-badge">' + S.quotes.length + ' total</span></div>' +
      '<div class="qv-tabs">' + tabs + '</div>' +
      (filtered.length ? '<div class="qv-rows qv-admin-rows">' + filtered.slice(0, 80).map(adminListRow).join('') + '</div>' : '<div class="qv-empty">No quotations in this tab.</div>') +
      '</div><div class="qv-detail" id="svqSheetHost">' + detail + '</div></div></div>';
    HOST.innerHTML = html;
  }

  /* ---------------- CUSTOMER ---------------- */
  function custSchedule(q) {
    var net = Number(q.net_payable || 0);
    var m = Math.max(1, Number(q.emi_months || 12));
    var monthly = Number(q.emi_monthly || net / m);
    var arr = [];
    var now = new Date();
    for (var i = 1; i <= m; i++) {
      var due = new Date(now.getFullYear(), now.getMonth() + i, 5);
      arr.push({ no: i, due: due.getFullYear() + '-' + String(due.getMonth() + 1).padStart(2, '0') + '-' + String(due.getDate()).padStart(2, '0'), amount: i === m ? Math.round((net - monthly * (m - 1)) * 100) / 100 : monthly });
    }
    return { months: m, monthly: monthly, net: net, schedule: arr };
  }
  function custSteps(q) {
    var status = q.status;
    var s1 = status === 'accepted' || status === 'sent' || status === 'rejected' ? 'done' : '';
    var s2 = status === 'accepted' ? 'done' : (status === 'sent' ? 'active' : (status === 'rejected' ? 'rejected' : ''));
    var s3 = status === 'accepted' ? 'active' : '';
    var visitTxt = (q.visit_date || q.created_at) ? 'Site check completed ' + dayShort(q.visit_date || q.created_at) : 'Site check completed';
    return '<div class="qv-steps">' +
      stepRow(1, 'Site visit done', visitTxt, s1) +
      stepRow(2, 'You accept this quote', status === 'rejected' ? 'Quote declined' : 'Then booking is confirmed', s2) +
      stepRow(3, 'Install in 7 days', 'Net meter and subsidy papers follow', s3) +
      stepRow(4, 'Track on My Home', 'Generation and savings every day', '') +
      '</div>';
  }
  function customerQuoteHtml(q) {
    var items = q.items || [];
    var subtotal = Number(q.subtotal || items.reduce(function (s, it) { return s + Number(it.line_total || 0); }, 0));
    var discount = Number(q.discount_amount || 0);
    var gst = Number(q.gst_amount || 0);
    var gstPct = Number(q.gst_percent || 0);
    var total = Number(q.total_amount || q.gross_amount || 0);
    var subsidy = Number(q.subsidy_amount || 0);
    var net = Number(q.net_payable || 0);
    var kw = q.system_size_kw || '—';
    var isSent = q.status === 'sent', isAccepted = q.status === 'accepted', isRejected = q.status === 'rejected';
    var months = isAccepted ? Number(q.emi_months || 12) : (S.custMonths[q.id] || 12);
    var monthly = isAccepted ? Number(q.emi_monthly || net / months) : (net / months);
    var left = '<div class="qv-main">' +
      '<div class="qv-hero"><div><span class="lbl">Your final price</span><div class="amt">' + money(total) + '</div>' +
      (subsidy > 0 ? '<small>After subsidy your share is about ' + money2(net) + '</small>' : '<small>Your total payable is ' + money2(net) + '</small>') +
      '</div><div class="right"><b>' + esc(kw) + ' kW</b><span>Rooftop system</span></div></div>' +
      '<div class="qv-card">' +
      '<div class="qv-card-head"><h2><i class="bi bi-list-ul qv-ico green"></i>What you pay for</h2><span class="qv-badge">Quote #' + esc(q.quotation_no || q.id) + '</span></div>' +
      '<div class="qv-table-wrap"><table class="qv-table view"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Amount</th></tr></thead><tbody>' +
      (items.length ? items.map(function (it) {
        return '<tr><td><b>' + esc(cleanText(it.item_name)) + '</b>' + (it.description ? '<small class="qv-subline">' + esc(cleanText(it.description)) + '</small>' : '') + '</td>' +
          '<td class="num qv-qty">' + esc(num(it.quantity) + ' ' + (it.unit || 'Nos').toLowerCase()) + '</td>' +
          '<td class="num"><b>' + money2(it.line_total != null ? it.line_total : num(it.quantity) * num(it.unit_price)) + '</b></td></tr>';
      }).join('') : '<tr><td><b>' + esc(cleanText(q.panel_type || 'Solar system package')) + '</b></td><td class="num">' + esc((q.panel_count || '—') + ' panels') + '</td><td class="num"><b>' + money2(total) + '</b></td></tr>') +
      '</tbody></table></div>' +
      '<div class="qv-total-line"><span class="lbl">Items total</span><b>' + money2(subtotal || total) + '</b></div>' +
      (discount > 0 ? '<div class="qv-total-line"><span class="lbl">Discount given to you</span><b class="qv-orange">− ' + money2(discount) + '</b></div>' : '') +
      (gst > 0 ? '<div class="qv-total-line"><span class="lbl">GST ' + esc(pct(gstPct)) + '% (on solar)</span><b>' + money2(gst) + '</b></div>' : '') +
      '<div class="qv-final"><span class="lbl">Final price</span><b class="amt">' + money(total) + '</b></div>';
    if (isSent) {
      left += '<div class="qv-acceptrow">' +
        '<button type="button" class="qv-btn green big" onclick="svqAccept(' + Number(q.id) + ')"><i class="bi bi-check2-circle"></i>Accept quotation</button>' +
        '<a class="qv-btn outline big" href="support.html"><i class="bi bi-chat-dots"></i>Ask a question</a></div>' +
        '<div class="qv-decline"><button type="button" class="qv-linkbtn danger" onclick="svqReject(' + Number(q.id) + ')">Decline quotation</button></div>';
    } else if (isAccepted) {
      left += '<div class="qv-accepted-strip"><i class="bi bi-check2-circle"></i><span>Accepted' + (q.responded_at ? ' on ' + esc(dayShort(q.responded_at)) : '') + '. Your booking is confirmed' + (q.booking_reference ? ' (' + esc(q.booking_reference) + ')' : '') + '.</span></div>';
    } else if (isRejected) {
      left += '<div class="qv-notice rejected"><i class="bi bi-x-circle"></i><span>You declined this quotation' + (q.responded_at ? ' on ' + esc(dayShort(q.responded_at)) : '') + '. Contact SuryaVayu if you want a revised quote.</span></div>';
    }
    left += '</div></div>';

    var right = '<aside class="qv-side">' +
      '<div class="qv-card"><div class="qv-card-head"><h2><i class="bi bi-bank qv-ico green"></i>Subsidy and EMI</h2><span class="qv-badge soft">PM Surya Ghar</span></div>' +
      '<div class="qv-block"><span class="qv-label">State subsidy (estimate)</span><div class="val">' + money(subsidy) + '</div><div class="sub">Credited to your bank after net meter</div></div>' +
      '<div class="qv-block"><span class="qv-label">Your share after subsidy</span><div class="val">' + money2(net) + '</div><div class="sub">You can pay full or choose EMI</div></div>' +
      '<div class="qv-block"><div class="qv-block-head"><span class="qv-label" id="qvCustMonthsLabel' + Number(q.id) + '">EMI plan · ' + months + ' months</span>' +
      (isSent ? monthsSelect('svqMonths' + Number(q.id), months, 'svqCustRecalc(' + Number(q.id) + ')') : '') + '</div>' +
      '<div class="val"><span id="qvCustMonthly' + Number(q.id) + '">' + money(Math.round(monthly)) + '</span> <small>/ month</small></div>' +
      '<div class="sub">Starts after system is installed</div></div>' +
      '</div>' +
      '<div class="qv-card"><div class="qv-card-head"><h2><i class="bi bi-stars qv-ico green"></i>What happens next</h2></div>' + custSteps(q) + '</div>';
    if (isAccepted) {
      var sch = custSchedule(q);
      right += '<div class="qv-card"><div class="qv-card-head"><h2><i class="bi bi-calendar2-check qv-ico green"></i>Your EMI plan</h2><span class="qv-badge">' + sch.months + ' months</span></div>' +
        '<div class="qv-block"><span class="qv-label">Booking confirmed</span><div class="val">' + esc(q.booking_reference || ('Booking #' + q.booking_id)) + '</div><div class="sub">' + money(sch.monthly) + ' per month · ' + money2(sch.net) + ' total</div></div>' +
        '<div class="qv-table-wrap"><table class="qv-table view qv-sched"><thead><tr><th>#</th><th>Due date</th><th class="num">Amount</th></tr></thead><tbody>' +
        sch.schedule.map(function (s) { return '<tr><td>' + s.no + '</td><td>' + esc(dayShort(s.due)) + ' ' + esc(String(s.due).slice(0, 4)) + '</td><td class="num"><b>' + money2(s.amount) + '</b></td></tr>'; }).join('') +
        '</tbody></table></div></div>';
    }
    right += '</aside>';
    return '<div class="qv-cols qv-customer-cols">' + left + right + '</div>';
  }
  function paintCustomer() {
    if (!HOST) return;
    if (!S.quotes.length) { HOST.innerHTML = ''; HOST.style.display = 'none'; return; }
    HOST.style.display = '';
    var order = { sent: 0, accepted: 1, rejected: 2 };
    var list = S.quotes.slice().sort(function (a, b) { return (order[a.status] || 9) - (order[b.status] || 9) || new Date(b.created_at || 0) - new Date(a.created_at || 0); });
    var first = list[0];
    var area = areaOf(first) || 'your city';
    var me = S.me || {};
    var custName = me.name || first.customer_name || 'Customer';
    var html = '<div class="qv-scope qv-customer">' +
      titleBar('SuryaVayu › My Quotation', 'Your solar quotation', 'Prepared for your home at ' + esc(area) + '. Please check and accept.', userPill(custName, 'Customer · ' + area)) +
      list.map(customerQuoteHtml).join('') + '</div>';
    HOST.innerHTML = html;
  }

  /* ---------------- builder actions ---------------- */
  function readBuilderForm() {
    var b = S.builder, f = document.getElementById('svqSheet');
    if (!b || !f || b.readOnly) return;
    function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
    b.system_size_kw = val('svqKw'); b.panel_count = val('svqPanels'); b.panel_type = val('svqPanelType');
    b.inverter_spec = val('svqInverter'); b.structure_type = val('svqStructure'); b.valid_until = val('svqValid');
    b.discount_amount = val('svqDiscount'); b.gst_percent = val('svqGst'); b.subsidy_amount = val('svqSubsidy'); b.notes = val('svqNotes');
    b.items = Array.prototype.map.call(f.querySelectorAll('.qv-item-row'), function (row) {
      return {
        item_name: row.querySelector('.qv-iname').value, description: row.querySelector('.qv-idesc').value,
        quantity: row.querySelector('.qv-iqty').value, unit: row.getAttribute('data-unit') || 'Nos', unit_price: row.querySelector('.qv-irate').value
      };
    });
  }
  function readFormValues() {
    var b = S.builder, f = document.getElementById('svqSheet');
    if (!b || !f) return null;
    function val(id) { var el = document.getElementById(id); return el ? el.value : null; }
    var disc = val('svqDiscount'), gst = val('svqGst'), sub = val('svqSubsidy');
    var emiSel = document.getElementById('svqEmiMonths');
    var items = Array.prototype.map.call(f.querySelectorAll('.qv-item-row'), function (row) {
      return { quantity: row.querySelector('.qv-iqty').value, unit_price: row.querySelector('.qv-irate').value };
    });
    return {
      items: items,
      discount: disc == null ? b.discount_amount : disc,
      gst: gst == null ? b.gst_percent : gst,
      subsidy: sub == null ? b.subsidy_amount : sub,
      months: emiSel ? emiSel.value : (S.emiMonths || 12)
    };
  }
  window.svqRecalc = function () {
    var f = document.getElementById('svqSheet'); if (!f || !S.builder) return;
    var sub = 0;
    var rows = f.querySelectorAll('.qv-item-row');
    Array.prototype.forEach.call(rows, function (row) {
      var qty = num(row.querySelector('.qv-iqty').value), rate = num(row.querySelector('.qv-irate').value);
      var line = qty * rate; sub += line;
      var el = row.querySelector('.qv-iline'); if (el) el.textContent = money2(line);
    });
    var g = function (id, fb) { var el = document.getElementById(id); return el ? el.value : fb; };
    var disc = Math.min(sub, Math.max(0, num(g('svqDiscount', S.builder.discount_amount))));
    var gstPct = Math.max(0, num(g('svqGst', S.builder.gst_percent)));
    var gst = Math.max(0, sub - disc) * gstPct / 100;
    var total = sub - disc + gst;
    var subsidy = Math.min(total, Math.max(0, num(g('svqSubsidy', S.builder.subsidy_amount))));
    var net = total - subsidy;
    var months = num(g('svqEmiMonths', S.emiMonths || 12)) || 12;
    S.emiMonths = months;
    function setT(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
    setT('qvSubtotal', money2(sub)); setT('qvDiscountText', (disc > 0 ? '− ' : '') + money2(disc));
    setT('qvGstLabel', 'GST ' + pct(gstPct) + '% (on solar)'); setT('qvGst', money2(gst));
    setT('qvFinalAmt', money2(total));
    setT('qvEmiSubsidy', (subsidy > 0 ? '− ' : '') + money(subsidy));
    setT('qvEmiShare', money2(net));
    setT('qvEmiMonthlyLabel', 'Monthly EMI (' + months + ' mo)');
    setT('qvEmiMonthly', money(net > 0 ? Math.round(net / months) : 0));
  };
  window.svqMonthChange = function (v) { S.emiMonths = num(v) || 12; window.svqRecalc(); };
  window.svqBack = function () { S.builder = null; S.adminEditing = false; paintSales(); };
  window.svqCloseDetail = function () { S.builder = null; S.adminEditing = false; paintAdmin(); };
  window.svqFilter = function (f) { S.filter = f; paintAdmin(); };
  window.svqRefresh = async function () { S.builder = null; S.adminEditing = false; S.loaded = false; await loadAndPaint(); };
  window.svqAdminRefresh = async function () { S.builder = null; S.adminEditing = false; S.loaded = false; await loadAndPaint(); };

  function defaultItems(kw) {
    var kW = Number(kw) || 3;
    var panels = Math.max(2, Math.ceil(kW * 1000 / 550));
    var gross = Math.round(kW * 62000);
    var l1 = Math.round(gross * 0.55), l2 = Math.round(gross * 0.20), l3 = gross - l1 - l2;
    return [
      { item_name: 'Mono PERC panels ' + panels + ' x 550W DCR', description: 'DCR approved half-cut modules', quantity: String(panels), unit: 'Nos', unit_price: String(Number((l1 / panels).toFixed(2))) },
      { item_name: 'Hybrid inverter ' + kW + ' kW', description: 'Grid-tied string inverter, 5-year warranty', quantity: '1', unit: 'Nos', unit_price: String(l2) },
      { item_name: 'Mounting structure (GI) & installation', description: 'Galvanised structure, cabling, BOS, installation and commissioning', quantity: '1', unit: 'Set', unit_price: String(l3) }
    ];
  }
  function baseBuilder(visit) {
    var kw = Number(visit.kw) || 3;
    var items = defaultItems(kw);
    var gross = items.reduce(function (s, it) { return s + num(it.quantity) * num(it.unit_price); }, 0);
    var d = new Date(); d.setDate(d.getDate() + 15);
    return {
      id: null, visit: visit, quote: null, items: items, readOnly: false,
      system_size_kw: String(kw), panel_count: String(Math.max(2, Math.ceil(kw * 1000 / 550))),
      panel_type: 'Mono PERC Half-Cut 550W (DCR Approved)', inverter_spec: 'Grid-Tied String Inverter (IP65)',
      structure_type: 'Hot-Dip Galvanized Elevated Structure (1.5m)',
      discount_amount: '0', gst_percent: '13.8', subsidy_amount: String(Math.min(gross, subsidyFor(kw))),
      valid_until: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
      notes: ''
    };
  }
  window.svqOpenVisit = function (visitId) {
    var v = S.visits.filter(function (x) { return Number(x.visit_id) === Number(visitId); })[0];
    if (!v) { toast('Visit not found. Refresh and try again.', 'danger'); return; }
    S.emiMonths = 12;
    S.builder = baseBuilder(v);
    paintSales();
  };
  window.svqEdit = async function (id) {
    try {
      var r = await api('/api/quotes/' + id);
      var q = r.quote;
      var prevVisit = S.builder && S.builder.visit;
      var items = (q.items || []).map(function (it) { return { item_name: it.item_name, description: it.description || '', quantity: String(it.quantity), unit: it.unit || 'Nos', unit_price: String(it.unit_price) }; });
      if (!items.length) {
        items = [{ item_name: cleanText(q.panel_type || 'Solar rooftop package'), description: q.inverter_spec || '', quantity: '1', unit: 'Set', unit_price: String(q.gross_amount || q.total_amount || 0) }];
      }
      S.builder = {
        id: Number(q.id),
        visit: prevVisit && Number(prevVisit.visit_id) === Number(q.field_visit_id) ? prevVisit : null,
        quote: q, items: items,
        readOnly: ['accepted', 'rejected', 'expired'].indexOf(String(q.status)) >= 0,
        system_size_kw: String(q.system_size_kw != null ? q.system_size_kw : ''), panel_count: String(q.panel_count != null ? q.panel_count : ''),
        panel_type: q.panel_type || '', inverter_spec: q.inverter_spec || '', structure_type: q.structure_type || '',
        discount_amount: String(q.discount_amount != null ? q.discount_amount : 0), gst_percent: String(q.gst_percent != null ? q.gst_percent : 0),
        subsidy_amount: String(q.subsidy_amount != null ? q.subsidy_amount : 0), valid_until: String(q.valid_until || '').slice(0, 10), notes: q.notes || ''
      };
      if (MODE === 'admin') { S.adminEditing = false; paintAdmin(); }
      else { S.emiMonths = 12; paintSales(); }
    } catch (e) { toast(e.message || 'Could not open quotation', 'danger'); }
  };
  window.svqAddItem = function () {
    readBuilderForm(); if (!S.builder) return;
    S.builder.items.push({ item_name: '', description: '', quantity: '1', unit: 'Nos', unit_price: '0' });
    paint();
  };
  window.svqRemoveItem = function (idx) {
    readBuilderForm(); if (!S.builder) return;
    if (S.builder.items.length <= 1) { toast('Keep at least one line item.', 'warning'); return; }
    S.builder.items.splice(idx, 1); paint();
  };
  window.svqAdminEdit = function () {
    var b = S.builder; if (!b) return;
    if (b.readOnly) { toast('Accepted and declined quotations are locked from edits.', 'warning'); return; }
    S.adminEditing = true; paintAdmin();
  };
  window.svqAdminCancel = async function () {
    if (S.builder && S.builder.id) await window.svqEdit(S.builder.id);
    else { S.adminEditing = false; paintAdmin(); }
  };
  window.svqAdminSend = async function () {
    var b = S.builder; if (!b || !b.id) return;
    var st = b.quote ? b.quote.status : '';
    if (st === 'sent') { toast('This quotation is already sent to the customer.', 'info'); return; }
    if (st === 'accepted' || st === 'rejected') { toast('This quotation is closed.', 'warning'); return; }
    await window.svqSave(true);
  };
  window.svqSave = async function (send) {
    if (!S.builder) return;
    if (MODE === 'admin' && !S.adminEditing) { if (send) await window.svqAdminSend(); return; }
    readBuilderForm();
    var b = S.builder;
    var items = (b.items || []).map(function (it) {
      return { item_name: String(it.item_name || '').trim(), description: String(it.description || '').trim(), quantity: num(it.quantity), unit: String(it.unit || 'Nos').trim() || 'Nos', unit_price: num(it.unit_price) };
    }).filter(function (it) { return it.item_name; });
    if (!items.length) { toast('Add at least one line item with a name.', 'warning'); return; }
    if (items.some(function (it) { return it.quantity <= 0 || it.unit_price < 0; })) { toast('Check item quantity and unit price.', 'warning'); return; }
    var payload = {
      items: items, discount_amount: num(b.discount_amount), gst_percent: num(b.gst_percent), subsidy_amount: num(b.subsidy_amount),
      valid_until: b.valid_until || undefined, notes: b.notes || '', system_size_kw: num(b.system_size_kw) || undefined,
      panel_count: num(b.panel_count) || undefined, panel_type: b.panel_type || undefined, inverter_spec: b.inverter_spec || undefined,
      structure_type: b.structure_type || undefined
    };
    try {
      var savedId = b.id;
      if (b.id) {
        await api('/api/quotes/' + b.id, 'PUT', payload);
        if (send) await api('/api/quotes/' + b.id + '/send', 'POST', {});
        toast(send ? 'Quotation sent to customer' : 'Quotation saved');
      } else {
        payload.visit_id = b.visit.visit_id;
        payload.send = !!send;
        var r = await api('/api/quotes', 'POST', payload);
        savedId = r.quote.id;
        toast(r.message || (send ? 'Quotation sent to customer' : 'Quotation draft saved'));
      }
      await loadData();
      await window.svqEdit(savedId);
    } catch (e) { toast(e.message || 'Could not save quotation', 'danger'); }
  };

  /* ---------------- admin mount (called by v6-admin Sales CRM) ---------------- */
  window.svQuoteMountAdmin = function (host) {
    if (!host || typeof window.api !== 'function') return;
    MODE = 'admin'; HOST = host; S.builder = null; S.adminEditing = false; S.loaded = false;
    host.innerHTML = loadingHtml();
    loadData().then(function () { paintAdmin(); }).catch(function (e) {
      host.innerHTML = '<div class="qv-scope"><div class="qv-card"><div class="alert alert-danger mb-0">' + esc(e.message || 'Could not load quotations') + '</div></div></div>';
    });
  };

  /* ---------------- customer actions ---------------- */
  window.svqCustRecalc = function (id) {
    var sel = document.getElementById('svqMonths' + Number(id));
    var m = sel ? num(sel.value) || 12 : 12;
    S.custMonths[id] = m;
    var q = S.quotes.filter(function (x) { return Number(x.id) === Number(id); })[0]; if (!q) return;
    var net = Number(q.net_payable || 0);
    var lbl = document.getElementById('qvCustMonthsLabel' + Number(id));
    if (lbl) lbl.textContent = 'EMI plan · ' + m + ' months';
    var amt = document.getElementById('qvCustMonthly' + Number(id));
    if (amt) amt.textContent = money(net > 0 ? Math.round(net / m) : 0);
  };
  window.svqAccept = async function (id) {
    var sel = document.getElementById('svqMonths' + Number(id));
    var months = sel ? sel.value : (S.custMonths[id] || 12);
    if (!window.confirm('Accept this quotation? This confirms your booking and starts the EMI step.')) return;
    try {
      var r = await api('/api/quotes/' + id + '/accept', 'POST', { emi_months: Number(months) });
      toast(r.message || 'Quotation accepted');
      await loadData(); paintCustomer();
      if (HOST && HOST.scrollIntoView) HOST.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { toast(e.message || 'Could not accept quotation', 'danger'); }
  };
  window.svqReject = async function (id) {
    if (!window.confirm('Decline this quotation? You can contact SuryaVayu for a revised quote.')) return;
    try {
      var r = await api('/api/quotes/' + id + '/reject', 'POST', {});
      toast(r.message || 'Quotation declined');
      await loadData(); paintCustomer();
    } catch (e) { toast(e.message || 'Could not decline quotation', 'danger'); }
  };

  /* ---------------- mounts ---------------- */
  function paint() {
    if (!HOST) return;
    if (MODE === 'customer') paintCustomer();
    else if (MODE === 'admin') paintAdmin();
    else paintSales();
  }
  function mountSales(tries) {
    var main = document.querySelector('.sv-workspace-main'); if (!main) return;
    var host = document.getElementById('svQuoteSales');
    if (host) { MODE = 'sales'; HOST = host; if (!S.loaded) loadAndPaint(); return; }
    host = document.createElement('section'); host.id = 'svQuoteSales'; host.className = 'v6-page sv-quotes-host';
    host.innerHTML = loadingHtml();
    var top = document.getElementById('v6Workspace');
    if (top && top.parentNode === main) main.insertBefore(host, top.nextSibling);
    else if (tries > 0) { setTimeout(function () { mountSales(tries - 1); }, 120); return; }
    else { if (main.children.length > 1) main.insertBefore(host, main.children[1]); else main.appendChild(host); }
    MODE = 'sales'; HOST = host; loadAndPaint();
  }
  async function mountCustomer() {
    if (typeof window.api !== 'function') return;
    try {
      var me = await api('/api/auth/me');
      if (!me || !me.user || me.user.role !== 'customer') return;
      var anchor = document.getElementById('alertsArea'); if (!anchor || !anchor.parentNode) return;
      if (document.getElementById('svQuoteCustomer')) return;
      var host = document.createElement('section'); host.id = 'svQuoteCustomer';
      anchor.parentNode.insertBefore(host, anchor);
      MODE = 'customer'; HOST = host; loadAndPaint();
    } catch (e) { /* dashboard sign-in redirect handles auth errors */ }
  }
  function boot() {
    if (typeof window.api !== 'function') return;
    var body = document.body;
    if (body.classList.contains('sv-role-sales') || /\/sales\.html$/.test(location.pathname)) {
      MODE = 'sales'; mountSales(25);
    } else if (/\/dashboard\.html$/.test(location.pathname)) {
      setTimeout(mountCustomer, 60);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', function () {
    if (!HOST && typeof window.api === 'function' && (document.body.classList.contains('sv-role-sales') || /\/sales\.html$/.test(location.pathname))) mountSales(10);
  });
})();
