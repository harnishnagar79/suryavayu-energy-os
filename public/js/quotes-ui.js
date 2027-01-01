/* SuryaVayu Energy OS — quotation screens (v6 look, light + dark, phone-first).
   Sales: price a quotation from a completed field visit.
   Admin / Boss: view and edit any quotation (Sales CRM section).
   Customer: see own quotation and accept it -> booking confirmed + EMI step. */
(function () {
  'use strict';
  var MODE = 'sales';
  var HOST = null;
  var S = { quotes: [], visits: [], filter: 'all', builder: null, loaded: false };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]); }); }
  function money(n) { var v = Number(n); return isFinite(v) ? '₹' + Math.round(v).toLocaleString('en-IN') : '₹0'; }
  function money2(n) { var v = Number(n); return isFinite(v) ? '₹' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '₹0'; }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function day(v) { if (!v) return '—'; var d = new Date(v); if (isNaN(d)) return String(v).slice(0, 10); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
  function toast(m, t) { if (typeof window.showToast === 'function') window.showToast(m, t || 'success'); }
  function demo(r) { return Number(r && r.is_demo) ? ' <span class="v6-tag demo">Demo</span>' : ''; }
  function pill(status) {
    var map = { draft: ['pending', 'DRAFT'], sent: ['approved', 'SENT'], accepted: ['completed', 'ACCEPTED'], rejected: ['rejected', 'DECLINED'], expired: ['rejected', 'EXPIRED'] };
    var m = map[String(status || '').toLowerCase()] || ['pending', String(status || '').toUpperCase()];
    return '<span class="v6-pill p-' + m[0] + '">' + m[1] + '</span>';
  }
  function loadingHtml() { return '<div class="v6-card"><div class="v6-muted"><span class="spinner-border spinner-border-sm me-2"></span>Loading quotations…</div></div>'; }
  function head(kicker, icon, title, sub, actions) {
    return '<div class="v6-head"><div><span class="v6-kicker"><i class="bi ' + icon + '"></i>' + esc(kicker) + '</span><h1>' + esc(title) + '</h1><p>' + sub + '</p></div><div class="v6-head-actions">' + (actions || '') + '</div></div>';
  }
  function kpi(cls, label, value, sub, icon) {
    return '<div class="v6-kpi ' + cls + '"><div><div class="l">' + esc(label) + '</div><div class="v">' + value + '</div><div class="s">' + esc(sub) + '</div></div><span class="ico"><i class="bi ' + icon + '"></i></span></div>';
  }
  function steps(active) {
    var list = ['1 Site visit done', '2 Sales quote', '3 Customer review', '4 Booking & EMI'];
    return '<div class="v6-quote-steps">' + list.map(function (t, i) { return '<span class="' + (i < active ? 'done' : i === active ? 'now' : '') + '">' + esc(t) + '</span>'; }).join('') + '</div>';
  }
  function subsidyFor(kw) { kw = Number(kw) || 0; if (kw <= 0) return 0; if (kw <= 1) return 30000; if (kw <= 2) return 60000; return 78000; }
  function defaultItems(kw) {
    var kW = Number(kw) || 3;
    var panels = Math.max(2, Math.ceil(kW * 1000 / 550));
    var gross = Math.round(kW * 62000);
    var l1 = Math.round(gross * 0.55), l2 = Math.round(gross * 0.20), l3 = gross - l1 - l2;
    return [
      { item_name: 'Solar PV modules ' + panels + ' x 550W DCR', description: 'Mono PERC half-cut DCR approved modules', quantity: String(panels), unit: 'Nos', unit_price: String(Number((l1 / panels).toFixed(2))) },
      { item_name: 'Grid-tied string inverter (IP65)', description: 'String inverter with 5-year warranty', quantity: '1', unit: 'Nos', unit_price: String(l2) },
      { item_name: 'Mounting structure, BOS & installation', description: 'Galvanised structure, cabling, ACDB/DCDB, installation and commissioning', quantity: '1', unit: 'Set', unit_price: String(l3) }
    ];
  }
  function siteOf(o) {
    var p = [o.property_name, o.property_address || o.booking_address, o.city || o.booking_city || o.property_city].filter(Boolean).join(', ');
    return p || 'Site address on booking';
  }

  /* ---------------- data ---------------- */
  async function loadData() {
    if (MODE === 'customer') {
      var qd = await api('/api/quotes');
      S.quotes = qd.quotes || [];
    } else {
      var res = await Promise.all([api('/api/quotes'), MODE === 'sales' ? api('/api/quotes/visits/ready') : Promise.resolve({ visits: [] })]);
      S.quotes = res[0].quotes || [];
      S.visits = MODE === 'sales' ? (res[1].visits || []) : [];
    }
    S.loaded = true;
  }
  async function loadAndPaint() {
    if (!HOST) return;
    HOST.innerHTML = loadingHtml();
    try { await loadData(); } catch (e) { HOST.innerHTML = '<div class="v6-card"><div class="alert alert-danger mb-0">' + esc(e.message || 'Could not load quotations') + '</div></div>'; return; }
    paint();
  }

  /* ---------------- shell paint ---------------- */
  function paint() {
    if (!HOST) return;
    if (MODE === 'customer') paintCustomer();
    else if (MODE === 'admin') paintAdmin();
    else paintSales();
  }

  function paintSales() {
    var ready = S.visits.filter(function (v) { return !Number(v.active_quotes); });
    var drafts = S.quotes.filter(function (q) { return q.status === 'draft'; });
    var sent = S.quotes.filter(function (q) { return q.status === 'sent'; });
    var accepted = S.quotes.filter(function (q) { return q.status === 'accepted'; });
    var acceptedVal = accepted.reduce(function (s, q) { return s + Number(q.net_payable || 0); }, 0);
    var html = head('Quotations', 'bi-file-earmark-text-fill', 'Price a Quotation',
      'Field engineer submits site details → you price the quote → customer accepts → booking and EMI step.',
      '<button type="button" class="v6-btn" onclick="svqRefresh()"><i class="bi bi-arrow-clockwise"></i>Refresh</button>') +
      steps(S.builder && S.builder.id ? 1 : (ready.length ? 1 : 0)) +
      '<div class="v6-kpis">' +
        kpi('teal', 'Visits ready to quote', ready.length, 'Site details submitted', 'bi-clipboard2-check-fill') +
        kpi('blue', 'Drafts', drafts.length, 'Not sent yet', 'bi-pencil-square') +
        kpi('gold', 'Sent to customer', sent.length, 'Waiting for response', 'bi-send-fill') +
        kpi('green', 'Accepted', money(acceptedVal), accepted.length + ' quote' + (accepted.length === 1 ? '' : 's'), 'bi-check2-circle') +
      '</div>';
    html += '<div class="v6-quote-layout"><div class="v6-stack">';
    html += '<div class="v6-card"><div class="v6-card-title"><h3><i class="bi bi-geo-alt-fill"></i> Visits ready for quote</h3><small>' + ready.length + '</small></div>';
    html += ready.length ? '<div class="v6-quote-list">' + ready.slice(0, 30).map(function (v) {
      var active = S.builder && S.builder.visit && Number(S.builder.visit.visit_id) === Number(v.visit_id);
      return '<button type="button" class="v6-quote-row' + (active ? ' active' : '') + '" onclick="svqOpenVisit(' + Number(v.visit_id) + ')">' +
        '<strong>' + esc(v.customer_name || 'Customer') + demo(v) + '</strong>' +
        '<small>' + esc(v.roof_type || 'Roof') + (v.roof_condition ? ' · ' + esc(v.roof_condition) : '') + ' · ' + esc(v.kw || '—') + ' kW · ' + esc(day(v.scheduled_date)) + '</small>' +
        '<small>' + esc(v.engineer_name || 'Field engineer') + ' · ' + esc(v.booking_reference || 'Visit #' + v.visit_id) + '</small></button>';
    }).join('') + '</div>' : '<div class="v6-muted">No visits with site details yet. When the field engineer submits the site report, the visit appears here.</div>';
    html += '</div>';
    html += '<div class="v6-card"><div class="v6-card-title"><h3><i class="bi bi-files"></i> All quotations</h3><small>' + S.quotes.length + '</small></div>';
    html += S.quotes.length ? '<div class="v6-quote-list">' + S.quotes.slice(0, 40).map(function (q) {
      var active = S.builder && S.builder.id && Number(S.builder.id) === Number(q.id);
      return '<button type="button" class="v6-quote-row' + (active ? ' active' : '') + '" onclick="svqEdit(' + Number(q.id) + ')">' +
        '<strong>' + esc(q.quotation_no || 'Quotation #' + q.id) + ' ' + pill(q.status) + '</strong>' +
        '<small>' + esc(q.customer_name || 'Customer') + demo(q) + ' · ' + money(q.net_payable) + '</small>' +
        '<small>' + esc(day(q.created_at)) + (q.created_by_name ? ' · ' + esc(q.created_by_name) : '') + '</small></button>';
    }).join('') + '</div>' : '<div class="v6-muted">No quotations yet.</div>';
    html += '</div></div><div id="svqSheetHost">' + sheetHtml() + '</div></div>';
    HOST.innerHTML = html;
  }

  function paintAdmin() {
    var filtered = S.quotes.filter(function (q) { return S.filter === 'all' || q.status === S.filter; });
    var drafts = S.quotes.filter(function (q) { return q.status === 'draft'; }).length;
    var sent = S.quotes.filter(function (q) { return q.status === 'sent'; }).length;
    var accepted = S.quotes.filter(function (q) { return q.status === 'accepted'; });
    var acceptedVal = accepted.reduce(function (s, q) { return s + Number(q.net_payable || 0); }, 0);
    var declined = S.quotes.filter(function (q) { return q.status === 'rejected'; }).length;
    var tabs = [['all', 'All'], ['draft', 'Drafts'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['rejected', 'Declined']].map(function (t) {
      return '<button type="button" class="v6-btn v6-btn-sm' + (S.filter === t[0] ? ' v6-btn-soft' : '') + '" onclick="svqFilter(\'' + t[0] + '\')">' + t[1] + '</button>';
    }).join('');
    var html = '<div class="v6-card mb-2"><div class="v6-card-title"><div><h3><i class="bi bi-file-earmark-text-fill"></i> Quotations</h3><small>Boss / Admin view and edit any quote. Only Sales prices new quotes.</small></div>' +
      '<button type="button" class="v6-btn v6-btn-sm" onclick="svqAdminRefresh()"><i class="bi bi-arrow-clockwise"></i>Refresh</button></div>' +
      '<div class="v6-kpis">' +
        kpi('blue', 'Total quotes', S.quotes.length, 'All time', 'bi-files') +
        kpi('gold', 'Draft / Sent', drafts + ' / ' + sent, 'In progress', 'bi-hourglass-split') +
        kpi('green', 'Accepted value', money(acceptedVal), accepted.length + ' accepted', 'bi-check2-circle') +
        kpi('teal', 'Declined', declined, 'Customer said no', 'bi-x-circle') +
      '</div>' +
      '<div class="d-flex gap-2 flex-wrap mb-2">' + tabs + '</div>' +
      '<div class="v6-quote-layout"><div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><h3>All quotations</h3><small>' + filtered.length + '</small></div>' +
      (filtered.length ? '<div class="v6-quote-list">' + filtered.slice(0, 60).map(function (q) {
        var active = S.builder && S.builder.id && Number(S.builder.id) === Number(q.id);
        return '<button type="button" class="v6-quote-row' + (active ? ' active' : '') + '" onclick="svqEdit(' + Number(q.id) + ')">' +
          '<strong>' + esc(q.quotation_no || 'Quotation #' + q.id) + ' ' + pill(q.status) + '</strong>' +
          '<small>' + esc(q.customer_name || 'Customer') + demo(q) + ' · ' + money(q.net_payable) + '</small>' +
          '<small>' + esc(day(q.created_at)) + (q.created_by_name ? ' · ' + esc(q.created_by_name) : '') + '</small></button>';
      }).join('') + '</div>' : '<div class="v6-muted">No quotations match this filter.</div>') +
      '</div></div><div id="svqSheetHost">' + sheetHtml() + '</div></div></div>';
    HOST.innerHTML = html;
  }

  /* ---------------- sheet (view + editor) ---------------- */
  function compositeQuote() {
    var b = S.builder; if (!b || !b.quote) return null;
    var q = Object.assign({}, b.quote);
    q.items = b.items || [];
    q.system_size_kw = b.system_size_kw;
    q.panel_type = b.panel_type;
    q.inverter_spec = b.inverter_spec;
    q.structure_type = b.structure_type;
    q.panel_count = b.panel_count;
    q.valid_until = b.valid_until;
    q.notes = b.notes;
    return q;
  }

  function sheetHtml() {
    var b = S.builder;
    if (!b) {
      return '<div class="v6-card"><div class="v6-empty">' + (MODE === 'sales' ? 'Pick a completed field visit on the left to build a price quote, or open an existing quotation to edit it.' : 'Pick a quotation on the left to view and edit it.') + '</div></div>';
    }
    var isNew = !b.id;
    var q = b.quote || {};
    var ro = !isNew && ['accepted', 'rejected', 'expired'].indexOf(String(q.status)) >= 0;
    var src = b.visit || q;
    var customer = src.customer_name || q.customer_name || 'Customer';
    var phone = src.customer_phone || q.customer_phone || '';
    var address = siteOf(src);
    var roof = src.roof_type || q.roof_type || '—';
    var cond = src.roof_condition || q.roof_condition || '';
    var cap = src.kw || src.structural_capacity_kw || q.structural_capacity_kw || b.system_size_kw || q.system_size_kw || '—';
    var shading = src.shading_analysis || q.shading_analysis || '';
    var rec = src.followup_recommendation || q.followup_recommendation || '';
    var activeStep = q.status === 'sent' ? 2 : (q.status === 'accepted' ? 3 : 1);
    var html = '<div class="v6-quote-sheet" id="svqSheet">' +
      '<div class="v6-quote-brandbar"><div><div class="brand">SuryaVayu Energy</div><div class="no">' + esc(isNew ? 'New quotation' : (q.quotation_no || 'Quotation #' + q.id)) + '</div>' +
        '<div class="v6-muted">' + (isNew ? 'Prepared by ' + esc((window.CU && window.CU.name) || 'Sales') : 'Created by ' + esc(q.created_by_name || 'Sales') + ' · ' + esc(day(q.created_at))) + '</div></div>' +
        '<div class="text-end">' + (isNew ? pill('draft') : pill(q.status)) + demo(q) + (q.valid_until ? '<div class="v6-muted mt-1">Valid till ' + esc(day(q.valid_until)) + '</div>' : '') + '</div></div>' +
      steps(activeStep) +
      '<div class="v6-quote-meta">' +
        '<div><span class="v6-label">Customer</span><b>' + esc(customer) + '</b><small class="v6-muted">' + esc(phone) + '</small></div>' +
        '<div><span class="v6-label">Site</span><b>' + esc(address) + '</b><small class="v6-muted">' + esc([src.booking_reference, src.engineer_name ? 'Site by ' + src.engineer_name : ''].filter(Boolean).join(' · ')) + '</small></div>' +
        '<div><span class="v6-label">Site details</span><b>' + esc(roof) + (cond ? ' · ' + esc(cond) : '') + '</b><small class="v6-muted">' + esc(cap) + ' kW · ' + esc(src.visit_status || 'visit done') + '</small></div>' +
        '<div><span class="v6-label">Recommendation</span><b>' + esc(rec || 'Proceed with proposal') + '</b><small class="v6-muted">' + esc(shading ? 'Shading: ' + shading : '') + '</small></div>' +
      '</div>';
    // editable project meta
    html += '<div class="v6-quote-form">' +
      '<div><label class="v6-label" for="svqKw">System size (kW)</label><input id="svqKw" type="number" step="0.5" min="0.5" value="' + esc(b.system_size_kw) + '"' + (ro ? ' disabled' : '') + '/></div>' +
      '<div><label class="v6-label" for="svqPanels">Panel count</label><input id="svqPanels" type="number" min="1" value="' + esc(b.panel_count || '') + '"' + (ro ? ' disabled' : '') + '/></div>' +
      '<div><label class="v6-label" for="svqValid">Valid until</label><input id="svqValid" type="date" value="' + esc(String(b.valid_until || '').slice(0, 10)) + '"' + (ro ? ' disabled' : '') + '/></div>' +
      '<div><label class="v6-label" for="svqPanelType">Panel type</label><input id="svqPanelType" type="text" value="' + esc(b.panel_type || 'Mono PERC Half-Cut 550W (DCR Approved)') + '"' + (ro ? ' disabled' : '') + '/></div>' +
      '<div><label class="v6-label" for="svqInverter">Inverter</label><input id="svqInverter" type="text" value="' + esc(b.inverter_spec || 'Grid-Tied String Inverter (IP65)') + '"' + (ro ? ' disabled' : '') + '/></div>' +
      '<div><label class="v6-label" for="svqStructure">Structure</label><input id="svqStructure" type="text" value="' + esc(b.structure_type || 'Hot-Dip Galvanized Elevated Structure (1.5m)') + '"' + (ro ? ' disabled' : '') + '/></div>' +
      '</div>';
    // line items
    html += '<div class="v6-card-title mt-2"><h3>Line items</h3>' + (ro ? '' : '<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="svqAddItem()"><i class="bi bi-plus-lg"></i>Add item</button>') + '</div>' +
      '<div class="v6-table-wrap"><table class="v6-table v6-quote-items"><thead><tr><th>Item</th><th>Description</th><th class="num">Qty</th><th>Unit</th><th class="num">Unit price</th><th class="num">Total</th>' + (ro ? '' : '<th></th>') + '</tr></thead><tbody>';
    (b.items || []).forEach(function (it, idx) {
      var line = num(it.quantity) * num(it.unit_price);
      html += '<tr class="svq-item-row"><td><input class="svq-iname" type="text" value="' + esc(it.item_name || '') + '"' + (ro ? ' disabled' : '') + ' placeholder="Item name"/></td>' +
        '<td><input class="svq-idesc" type="text" value="' + esc(it.description || '') + '"' + (ro ? ' disabled' : '') + ' placeholder="Description"/></td>' +
        '<td><input class="svq-iqty" type="number" step="0.01" min="0.01" value="' + esc(it.quantity || 1) + '"' + (ro ? ' disabled' : '') + ' oninput="svqRecalc()"/></td>' +
        '<td><input class="svq-iunit" type="text" value="' + esc(it.unit || 'Nos') + '"' + (ro ? ' disabled' : '') + '/></td>' +
        '<td><input class="svq-iprice" type="number" step="0.01" min="0" value="' + esc(it.unit_price || 0) + '"' + (ro ? ' disabled' : '') + ' oninput="svqRecalc()"/></td>' +
        '<td class="num"><b class="svq-iline">' + money2(line) + '</b></td>' +
        (ro ? '' : '<td><button type="button" class="v6-btn v6-btn-danger v6-btn-sm" onclick="svqRemoveItem(' + idx + ')" aria-label="Remove item"><i class="bi bi-trash"></i></button></td>') + '</tr>';
    });
    html += '</tbody></table></div>';
    // totals
    var sub = (b.items || []).reduce(function (s, it) { return s + num(it.quantity) * num(it.unit_price); }, 0);
    var disc = Math.min(sub, num(b.discount_amount));
    var gstPct = num(b.gst_percent);
    var gst = (sub - disc) * gstPct / 100;
    var total = sub - disc + gst;
    var subsidy = Math.min(total, num(b.subsidy_amount));
    var net = total - subsidy;
    html += '<div class="v6-quote-totals">' +
      '<div class="v6-quote-trow"><span>Subtotal</span><b id="svqTSubtotal">' + money2(sub) + '</b></div>' +
      '<div class="v6-quote-trow"><span>Discount</span><input id="svqDiscount" type="number" min="0" step="0.01" value="' + esc(b.discount_amount || 0) + '"' + (ro ? ' disabled' : '') + ' oninput="svqRecalc()"/></div>' +
      '<div class="v6-quote-trow"><span>GST %</span><input id="svqGst" type="number" min="0" max="28" step="0.01" value="' + esc(b.gst_percent || 0) + '"' + (ro ? ' disabled' : '') + ' oninput="svqRecalc()"/></div>' +
      '<div class="v6-quote-trow"><span>GST amount</span><b id="svqTGst">' + money2(gst) + '</b></div>' +
      '<div class="v6-quote-trow"><span>Total</span><b id="svqTTotal">' + money2(total) + '</b></div>' +
      '<div class="v6-quote-trow"><span>Subsidy</span><input id="svqSubsidy" type="number" min="0" step="0.01" value="' + esc(b.subsidy_amount || 0) + '"' + (ro ? ' disabled' : '') + ' oninput="svqRecalc()"/></div>' +
      '<div class="v6-quote-net"><div><span>Net payable</span><b id="svqTNet">' + money2(net) + '</b></div><div class="text-end"><span id="svqTEmi">' + (net > 0 ? 'EMI from ' + money(Math.round(net / 12)) + '/mo' : '') + '</span></div></div>' +
      '</div>';
    html += '<div class="v6-quote-form mt-2" style="grid-template-columns:minmax(0,1fr)"><div><label class="v6-label" for="svqNotes">Notes for customer</label><textarea id="svqNotes" rows="2"' + (ro ? ' disabled' : '') + ' placeholder="Warranty, timeline, payment terms...">' + esc(b.notes || '') + '</textarea></div></div>';
    if (ro) {
      html += '<div class="v6-quote-note">' + (q.status === 'accepted' ? 'Accepted by the customer. Booking and EMI step are confirmed. This quotation is locked from edits.' : q.status === 'rejected' ? 'Declined by the customer. This quotation is locked from edits.' : 'This quotation is locked.') + '</div>';
    } else {
      html += '<div class="v6-quote-actions">' +
        '<button type="button" class="v6-btn" onclick="svqSave(false)"><i class="bi bi-save"></i>' + (isNew ? 'Save draft' : 'Save changes') + '</button>' +
        (isNew || q.status === 'draft' ? '<button type="button" class="v6-btn v6-btn-green" onclick="svqSave(true)"><i class="bi bi-send-fill"></i>' + (isNew ? 'Save & send to customer' : 'Send to customer') + '</button>' : '') +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  /* ---------------- builder actions ---------------- */
  function readBuilderForm() {
    var b = S.builder, f = document.getElementById('svqSheet');
    if (!b || !f) return;
    if (b.readOnly) return;
    function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
    b.system_size_kw = val('svqKw'); b.panel_count = val('svqPanels'); b.panel_type = val('svqPanelType');
    b.inverter_spec = val('svqInverter'); b.structure_type = val('svqStructure'); b.valid_until = val('svqValid');
    b.discount_amount = val('svqDiscount'); b.gst_percent = val('svqGst'); b.subsidy_amount = val('svqSubsidy'); b.notes = val('svqNotes');
    b.items = Array.prototype.map.call(f.querySelectorAll('.svq-item-row'), function (row) {
      return {
        item_name: row.querySelector('.svq-iname').value, description: row.querySelector('.svq-idesc').value,
        quantity: row.querySelector('.svq-iqty').value, unit: row.querySelector('.svq-iunit').value,
        unit_price: row.querySelector('.svq-iprice').value
      };
    });
  }
  function rerenderSheet() {
    var host = document.getElementById('svqSheetHost');
    if (host) host.innerHTML = sheetHtml();
    if (MODE !== 'customer') paint();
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
      discount_amount: '0', gst_percent: '0', subsidy_amount: String(Math.min(gross, subsidyFor(kw))),
      valid_until: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
      notes: ''
    };
  }
  window.svqOpenVisit = function (visitId) {
    var v = S.visits.filter(function (x) { return Number(x.visit_id) === Number(visitId); })[0];
    if (!v) { toast('Visit not found. Refresh and try again.', 'danger'); return; }
    S.builder = baseBuilder(v);
    paint();
  };
  window.svqEdit = async function (id) {
    try {
      var r = await api('/api/quotes/' + id);
      var q = r.quote;
      var items = (q.items || []).map(function (it) { return { item_name: it.item_name, description: it.description || '', quantity: String(it.quantity), unit: it.unit || 'Nos', unit_price: String(it.unit_price) }; });
      if (!items.length) items = [{ item_name: 'Solar system package', description: 'As per approved site visit', quantity: '1', unit: 'Set', unit_price: String(q.gross_amount || q.total_amount || 0) }];
      S.builder = {
        id: Number(q.id), visit: null, quote: q, items: items,
        readOnly: ['accepted', 'rejected', 'expired'].indexOf(String(q.status)) >= 0,
        system_size_kw: String(q.system_size_kw != null ? q.system_size_kw : ''), panel_count: String(q.panel_count != null ? q.panel_count : ''),
        panel_type: q.panel_type || '', inverter_spec: q.inverter_spec || '', structure_type: q.structure_type || '',
        discount_amount: String(q.discount_amount != null ? q.discount_amount : 0), gst_percent: String(q.gst_percent != null ? q.gst_percent : 0),
        subsidy_amount: String(q.subsidy_amount != null ? q.subsidy_amount : 0), valid_until: String(q.valid_until || '').slice(0, 10), notes: q.notes || ''
      };
      paint();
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
  window.svqRecalc = function () {
    var f = document.getElementById('svqSheet'); if (!f || !S.builder) return;
    var sub = 0;
    Array.prototype.forEach.call(f.querySelectorAll('.svq-item-row'), function (row) {
      var qty = num(row.querySelector('.svq-iqty').value), price = num(row.querySelector('.svq-iprice').value);
      var line = qty * price; sub += line;
      var lineEl = row.querySelector('.svq-iline'); if (lineEl) lineEl.textContent = money2(line);
    });
    var disc = Math.min(sub, Math.max(0, num((document.getElementById('svqDiscount') || {}).value)));
    var gstPct = Math.max(0, num((document.getElementById('svqGst') || {}).value));
    var gst = (sub - disc) * gstPct / 100;
    var total = sub - disc + gst;
    var subsidy = Math.min(total, Math.max(0, num((document.getElementById('svqSubsidy') || {}).value)));
    var net = total - subsidy;
    function setT(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
    setT('svqTSubtotal', money2(sub)); setT('svqTGst', money2(gst)); setT('svqTTotal', money2(total)); setT('svqTNet', money2(net));
    setT('svqTEmi', net > 0 ? 'EMI from ' + money(Math.round(net / 12)) + '/mo' : '');
  };
  window.svqSave = async function (send) {
    if (!S.builder) return;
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
  window.svqFilter = function (f) { S.filter = f; paintAdmin(); };
  window.svqRefresh = async function () { S.builder = null; await loadAndPaint(); };
  window.svqAdminRefresh = async function () { await loadAndPaint(); };

  /* ---------------- admin mount (called by v6-admin Sales CRM) ---------------- */
  window.svQuoteMountAdmin = function (host) {
    if (!host || typeof window.api !== 'function') return;
    MODE = 'admin'; HOST = host; S.builder = null; S.loaded = false;
    host.innerHTML = loadingHtml();
    loadData().then(function () { paintAdmin(); }).catch(function (e) {
      host.innerHTML = '<div class="v6-card"><div class="alert alert-danger mb-0">' + esc(e.message || 'Could not load quotations') + '</div></div>';
    });
  };

  /* ---------------- customer screen ---------------- */
  function emiHtml(q) {
    var emi = q.emi || (q.emi_months && q.emi_monthly ? null : null);
    if (!emi && q.emi_months && q.emi_monthly) {
      var net = Number(q.net_payable || 0), m = Number(q.emi_months), monthly = Number(q.emi_monthly), schedule = [];
      for (var i = 1; i <= m; i++) { var d = new Date(); var due = new Date(d.getFullYear(), d.getMonth() + i, 5); schedule.push({ no: i, due: due.getFullYear() + '-' + String(due.getMonth() + 1).padStart(2, '0') + '-' + String(due.getDate()).padStart(2, '0'), amount: i === m ? Math.round((net - monthly * (m - 1)) * 100) / 100 : monthly }); }
      emi = { months: m, monthly: monthly, net_payable: net, schedule: schedule };
    }
    if (!emi) return '';
    return '<div class="v6-quote-emi"><h4><i class="bi bi-calendar2-check-fill"></i> Booking confirmed · EMI step ready</h4>' +
      '<div class="v6-muted" style="color:inherit">' + esc(emi.months) + ' monthly instalments of <b>' + money2(emi.monthly) + '</b> on net payable ' + money2(emi.net_payable) + (q.booking_id ? ' · Booking #' + esc(q.booking_id) : '') + (q.booking_reference ? ' · ' + esc(q.booking_reference) : '') + '</div>' +
      '<table><thead><tr><th>#</th><th>Due date</th><th>Amount</th></tr></thead><tbody>' +
      (emi.schedule || []).map(function (s) { return '<tr><td>' + esc(s.no) + '</td><td>' + esc(day(s.due)) + '</td><td>' + money2(s.amount) + '</td></tr>'; }).join('') +
      '</tbody></table></div>';
  }
  function paintCustomer() {
    if (!HOST) return;
    if (!S.quotes.length) { HOST.innerHTML = ''; HOST.style.display = 'none'; return; }
    HOST.style.display = '';
    var order = { sent: 0, accepted: 1, rejected: 2 };
    var list = S.quotes.slice().sort(function (a, b) { return (order[a.status] || 9) - (order[b.status] || 9) || new Date(b.created_at || 0) - new Date(a.created_at || 0); });
    var html = '<div class="v6-head"><div><span class="v6-kicker"><i class="bi bi-file-earmark-text-fill"></i>Your quotation</span><h1>Review your solar quotation</h1><p>Accept to confirm your booking and see your EMI plan. Only your own quotes are shown here.</p></div></div>' +
      '<div class="v6-quote-customer">' + list.map(function (q) {
        var items = q.items || [];
        var subtotal = Number(q.subtotal || items.reduce(function (s, it) { return s + Number(it.line_total || 0); }, 0));
        var total = Number(q.total_amount || q.gross_amount || 0);
        var html2 = '<div class="v6-quote-sheet"><div class="v6-quote-brandbar"><div><div class="brand">SuryaVayu Energy</div><div class="no">' + esc(q.quotation_no || 'Quotation #' + q.id) + '</div>' +
          '<div class="v6-muted">' + esc(day(q.created_at)) + (q.valid_until ? ' · Valid till ' + esc(day(q.valid_until)) : '') + '</div></div><div class="text-end">' + pill(q.status) + demo(q) + '</div></div>' +
          steps(q.status === 'accepted' ? 4 : (q.status === 'rejected' ? 2 : 2)) +
          '<div class="v6-quote-meta">' +
            '<div><span class="v6-label">Customer</span><b>' + esc(q.customer_name || 'You') + '</b><small class="v6-muted">' + esc(q.customer_phone || '') + '</small></div>' +
            '<div><span class="v6-label">Site</span><b>' + esc(siteOf(q)) + '</b><small class="v6-muted">' + esc(q.booking_reference || '') + '</small></div>' +
            '<div><span class="v6-label">System</span><b>' + esc(q.system_size_kw || '—') + ' kW</b><small class="v6-muted">' + esc(q.panel_count || '—') + ' panels</small></div>' +
            '<div><span class="v6-label">Payback</span><b>' + esc(q.payback_years || '—') + ' yrs</b><small class="v6-muted">' + esc(q.estimated_annual_units_kwh || '—') + ' units/yr</small></div>' +
          '</div>';
        if (items.length) {
          html2 += '<div class="v6-table-wrap"><table class="v6-table"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Total</th></tr></thead><tbody>' +
            items.map(function (it) {
              return '<tr><td><strong>' + esc(it.item_name) + '</strong>' + (it.description ? '<div class="v6-muted">' + esc(it.description) + '</div>' : '') + '</td><td class="num">' + esc(it.quantity) + ' ' + esc(it.unit || '') + '</td><td class="num">' + money2(it.unit_price) + '</td><td class="num"><b>' + money2(it.line_total) + '</b></td></tr>';
            }).join('') + '</tbody></table></div>';
        } else {
          html2 += '<div class="v6-note-box"><strong>' + esc(q.panel_type || 'Solar rooftop system') + '</strong>' + esc(q.system_size_kw) + ' kW · ' + esc(q.panel_count) + ' panels · ' + esc(q.inverter_spec || 'Grid-tied inverter') + '</div>';
        }
        html2 += '<div class="v6-quote-totals">' +
          '<div class="v6-quote-trow"><span>Subtotal</span><b>' + money2(subtotal || total) + '</b></div>' +
          (Number(q.discount_amount) ? '<div class="v6-quote-trow"><span>Discount</span><b>− ' + money2(q.discount_amount) + '</b></div>' : '') +
          (Number(q.gst_amount) ? '<div class="v6-quote-trow"><span>GST (' + esc(q.gst_percent || 0) + '%)</span><b>' + money2(q.gst_amount) + '</b></div>' : '') +
          '<div class="v6-quote-trow"><span>Total</span><b>' + money2(total) + '</b></div>' +
          '<div class="v6-quote-trow"><span>Subsidy</span><b>− ' + money2(q.subsidy_amount) + '</b></div>' +
          '<div class="v6-quote-net"><div><span>Net payable</span><b>' + money2(q.net_payable) + '</b></div><div class="text-end"><span>Est. savings</span><b style="font-size:1rem">' + money(q.estimated_annual_savings) + '/yr</b></div></div>' +
          '</div>';
        if (q.notes) html2 += '<div class="v6-quote-note"><strong>Notes:</strong> ' + esc(q.notes) + '</div>';
        if (q.status === 'sent') {
          html2 += '<div class="v6-quote-acceptbar">' +
            '<div><label class="v6-label" for="svqMonths' + Number(q.id) + '">EMI months</label><select id="svqMonths' + Number(q.id) + '"><option value="3">3 months</option><option value="6">6 months</option><option value="9">9 months</option><option value="12" selected>12 months</option><option value="18">18 months</option><option value="24">24 months</option></select></div>' +
            '<button type="button" class="v6-btn v6-btn-green" onclick="svqAccept(' + Number(q.id) + ')"><i class="bi bi-check2-circle"></i>Accept quote &amp; confirm booking</button>' +
            '<button type="button" class="v6-btn v6-btn-danger" onclick="svqReject(' + Number(q.id) + ')"><i class="bi bi-x-circle"></i>Decline</button></div>';
        } else if (q.status === 'accepted') {
          html2 += emiHtml(q);
        } else if (q.status === 'rejected') {
          html2 += '<div class="v6-quote-emi v6-quote-rejected"><h4><i class="bi bi-x-circle"></i> Quotation declined</h4><div class="v6-muted" style="color:inherit">You declined this quote' + (q.responded_at ? ' on ' + esc(day(q.responded_at)) : '') + '. Contact SuryaVayu if you want a revised quote.</div></div>';
        }
        html2 += '</div>';
        return html2;
      }).join('') + '</div>';
    HOST.innerHTML = html;
  }
  window.svqAccept = async function (id) {
    var sel = document.getElementById('svqMonths' + Number(id));
    var months = sel ? sel.value : 12;
    if (!window.confirm('Accept this quotation? This confirms your booking and starts the EMI step.')) return;
    try {
      var r = await api('/api/quotes/' + id + '/accept', 'POST', { emi_months: Number(months) });
      toast(r.message || 'Quotation accepted');
      await loadData(); paintCustomer();
      var hostEl = HOST; if (hostEl && hostEl.scrollIntoView) hostEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
