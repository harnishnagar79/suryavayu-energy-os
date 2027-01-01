/* SuryaVayu Energy OS — approved admin page designs (v6).
   Each section renders its own layout from real API data. Legacy DOM stays for scripts/tests. */
(function () {
  'use strict';
  var BOSS = function () { return (window.CU && window.CU.role === 'boss'); };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]); }); }
  function money(n) { var v = Number(n); return isFinite(v) ? '₹' + Math.round(v).toLocaleString('en-IN') : '₹0'; }
  function money2(n) { var v = Number(n); return isFinite(v) ? '₹' + Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '₹0'; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function day(v) { if (!v) return '—'; var d = new Date(v); if (isNaN(d)) return String(v); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
  function dayShort(v) { if (!v) return '—'; var d = new Date(v); if (isNaN(d)) return String(v); return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) + ' ' + d.getFullYear(); }
  function longDate() { return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase(); }
  function initials(n) { var s = String(n || '?').trim().split(/\s+/); return ((s[0] || '?')[0] + (s.length > 1 ? s[s.length - 1][0] : '')).toUpperCase(); }
  var COLORS = ['#0b7a52', '#2563eb', '#7c3aed', '#b45309', '#be123c', '#0891b2', '#4d7c0f', '#0f766e'];
  function color(n) { var h = 0, s = String(n || 'Customer'); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return COLORS[h % COLORS.length]; }
  function demo(r) { return Number(r && (r.is_demo || r.demo)) ? ' <span class="v6-tag demo">Demo</span>' : ''; }
  function pill(status, text) { var k = String(status || '').toLowerCase().replace(/[^a-z_]/g, ''); return '<span class="v6-pill p-' + k + '">' + esc(text || String(status || '').replace(/_/g, ' ').toUpperCase()) + '</span>'; }
  function toast(msg, type) { if (typeof window.showToast === 'function') window.showToast(msg, type || 'success'); }
  function head(kicker, icon, title, sub, actions) {
    return '<div class="v6-head"><div><span class="v6-kicker"><i class="bi ' + icon + '"></i>' + esc(kicker) + '</span><h1>' + esc(title) + '</h1><p>' + sub + '</p></div><div class="v6-head-actions">' + (actions || '') + '</div></div>';
  }
  function refresh(sec) { return '<button type="button" class="v6-btn" onclick="v6Reload(\'' + sec + '\')"><i class="bi bi-arrow-clockwise"></i>Refresh</button>'; }
  function hero(dateText, title, sub, nums) {
    return '<div class="v6-hero"><div class="v6-hero-main"><div class="v6-hero-date">' + esc(dateText || longDate()) + '</div><div class="v6-hero-title">' + title + '</div><p class="v6-hero-sub">' + sub + '</p></div>' +
      '<div class="v6-hero-nums">' + nums.map(function (n) { return '<div class="v6-hero-num' + (n.gold ? ' gold' : '') + '"><b>' + esc(n.v) + '</b><span>' + esc(n.l) + '</span></div>'; }).join('') + '</div></div>';
  }
  function loading(host) { host.innerHTML = '<div class="v6-card"><div class="v6-muted"><span class="spinner-border spinner-border-sm me-2"></span>Loading live data…</div></div>'; }
  function fail(host, e) { host.innerHTML = '<div class="v6-card"><div class="alert alert-danger mb-0">' + esc((e && e.message) || 'Could not load this page') + '</div></div>'; }
  function empty(t) { return '<div class="v6-empty">' + esc(t) + '</div>'; }
  function barLine(name, val, max, cls, valText) {
    var pct = max > 0 ? Math.max(2, Math.round(Number(val) / max * 100)) : 0;
    return '<div class="v6-bar-line"><span class="n">' + esc(name) + '</span><span class="v6-bar ' + (cls || '') + '"><span style="width:' + pct + '%"></span></span><span class="v">' + esc(valText != null ? valText : val) + '</span></div>';
  }
  function donut(pct, label, sub) {
    return '<div class="v6-donut" style="--p:' + Math.max(0, Math.min(100, pct)) + '%"><b>' + Math.round(pct) + '%<small>' + esc(label || '') + '</small></b></div>' + (sub ? '<div class="v6-muted text-center">' + esc(sub) + '</div>' : '');
  }
  function ring(pct, big, small) {
    return '<div class="v6-ring" style="--p:' + Math.max(0, Math.min(100, pct)) + '%"><b>' + esc(big) + '<small>' + esc(small || '') + '</small></b></div>';
  }
  function tabs(items, active) {
    return '<div class="v6-tabs">' + items.map(function (t) { return '<button type="button" class="v6-tab' + (t.key === active ? ' active' : '') + '" data-tab="' + t.key + '" onclick="' + t.click + '">' + esc(t.label) + '</button>'; }).join('') + '</div>';
  }
  function openModal(title, bodyHtml, footerHtml) {
    var m = document.getElementById('v6Modal');
    if (!m) { m = document.createElement('div'); m.id = 'v6Modal'; m.className = 'v6-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); document.body.appendChild(m); }
    m.innerHTML = '<div class="v6-modal-card"><div class="v6-modal-head"><h5>' + esc(title) + '</h5><button type="button" class="v6-modal-close" onclick="v6CloseModal()" aria-label="Close"><i class="bi bi-x-lg"></i></button></div><div class="v6-modal-body">' + bodyHtml + '</div>' + (footerHtml ? '<div class="v6-actions-row">' + footerHtml + '</div>' : '') + '</div>';
    m.classList.add('show');
    m.onclick = function (e) { if (e.target === m) window.v6CloseModal(); };
    return m;
  }
  window.v6CloseModal = function () { var m = document.getElementById('v6Modal'); if (m) m.classList.remove('show'); };
  function field(label, id, type, value, extra) {
    return '<div class="v6-field"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value == null ? '' : value) + '" ' + (extra || '') + '/></div>';
  }
  var S = { bkFilter: 'all', bkPage: 1, supFilter: 'all', supQ: '', svcFilter: 'all', leadFilter: 'all', leadQ: '', custFilter: 'all', custQ: '', custSel: null, custTab: 'overview', crmFilter: 'all', workType: 'site_visit', solarSel: null, engSel: null, engTab: 'overview', empTab: 'all', taskFilter: 'all', taskQ: '' };

  /* ---------------- Site Bookings ---------------- */
  function bkState(b) { var s = String(b.status || '').toLowerCase(); if (s === 'assigned') s = 'approved'; if (s === 'cancelled' || s === 'rejected') s = 'rejected'; if (s === 'approved') return 'approved'; if (s === 'completed') return 'completed'; return 'pending'; }
  function pillBk(b) { var s = bkState(b); return pill(s, s === 'approved' ? 'APPROVED' : s.toUpperCase()); }
  async function renderBookings(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/bookings'); var all = (d && d.bookings) || []; host._loaded = true;
    var boss = BOSS();
    var counts = { all: all.length, pending: 0, approved: 0, completed: 0, rejected: 0 };
    all.forEach(function (b) { counts[bkState(b)]++; });
    var rows = all.filter(function (b) {
      if (S.bkFilter !== 'all' && bkState(b) !== S.bkFilter) return false;
      if (S.bkQ && (b.user_name + ' ' + (b.user_phone || '') + ' ' + (b.city || '')).toLowerCase().indexOf(S.bkQ.toLowerCase()) < 0) return false;
      return true;
    });
    var per = 8, pages = Math.max(1, Math.ceil(rows.length / per)); if (S.bkPage > pages) S.bkPage = pages; if (S.bkPage < 1) S.bkPage = 1;
    var pageRows = rows.slice((S.bkPage - 1) * per, S.bkPage * per);
    var list = pageRows.length ? pageRows.map(function (b) {
      var st = bkState(b), id = Number(b.id);
      var act = [];
      if (boss) {
        if (st === 'pending') act.push('<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6BkAct(' + id + ',\'approved\')"><i class="bi bi-check2"></i>Approve</button>', '<button type="button" class="v6-btn v6-btn-blue v6-btn-sm" onclick="v6BkAssign(' + id + ')"><i class="bi bi-person-plus"></i>Assign</button>');
        else if (st === 'approved') act.push('<button type="button" class="v6-btn v6-btn-blue v6-btn-sm" onclick="v6BkAssign(' + id + ')"><i class="bi bi-person-gear"></i>Reassign</button>', '<button type="button" class="v6-btn v6-btn-danger v6-btn-sm" onclick="v6BkAct(' + id + ',\'rejected\')" aria-label="Reject booking"><i class="bi bi-x-lg"></i></button>');
        else if (st === 'completed') act.push('<button type="button" class="v6-btn v6-btn-sm" onclick="v6BkReview(' + id + ')"><i class="bi bi-journal-text"></i>Report</button>');
      } else { act.push('<a class="v6-btn v6-btn-soft v6-btn-sm" href="field.html">Open field workflow</a>'); }
      var when = b.visit_date ? '<span><i class="bi bi-calendar2-event"></i> ' + esc(dayShort(b.visit_date)) + (b.visit_time ? ' ' + esc(b.visit_time) : '') + '</span>' : '<span class="v6-tag">No date yet</span>';
      return '<div class="v6-row st-' + st + '"><span class="v6-avatar" style="background:' + color(b.user_name) + '">' + esc(initials(b.user_name)) + '</span>' +
        '<div class="v6-row-main"><strong>' + esc(b.user_name || 'Customer') + '</strong>' + demo(b) + '<div class="v6-row-meta"><span>' + (b.user_phone ? esc(b.user_phone) : 'No phone') + (b.city ? ' · ' + esc(b.city) : '') + '</span>' + when + '</div>' +
        '<div class="v6-row-note"><span class="v6-tag">' + esc(b.service || 'Site visit') + '</span>' + (b.assigned_name ? ' <span class="v6-tag"><i class="bi bi-person-badge"></i> ' + esc(b.assigned_name) + '</span>' : '') + '</div></div>' +
        '<div class="v6-row-side">' + pillBk(b) + act.join('') + '</div></div>';
    }).join('') : empty('No bookings match this filter.');
    var chips = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['completed', 'Completed'], ['rejected', 'Rejected']].map(function (c) {
      return '<button type="button" class="v6-chip' + (S.bkFilter === c[0] ? ' active' : '') + '" onclick="v6BkFilter(\'' + c[0] + '\')">' + c[1] + ' ' + counts[c[0]] + '</button>';
    }).join('');
    var todayStr = today();
    var route = all.filter(function (b) { return String(b.visit_date || '').slice(0, 10) === todayStr; }).slice(0, 4);
    if (!route.length) route = all.filter(function (b) { return b.visit_date; }).slice(0, 3);
    var routeHtml = route.length ? route.map(function (b, i) {
      var st = bkState(b);
      return '<div class="v6-tl-item"><div class="v6-tl-time">' + esc(b.visit_time || '—') + '</div><div class="v6-tl-pin">' + (i + 1) + '</div><div class="v6-tl-body"><strong>' + esc(b.user_name || 'Customer') + '</strong><small>' + esc(b.service || 'Site visit') + ' · ' + esc(b.city || '') + '</small></div><div class="v6-tl-side">' + pillBk(b) + '</div></div>';
    }).join('') : empty('No visits scheduled today.');
    var eng = {}; all.forEach(function (b) { if (b.assigned_name) eng[b.assigned_name] = (eng[b.assigned_name] || 0) + 1; });
    var engKeys = Object.keys(eng).sort(function (a, b) { return eng[b] - eng[a]; }).slice(0, 4);
    var engHtml = engKeys.length ? engKeys.map(function (k) { return '<div class="d-flex justify-content-between py-1 border-bottom"><span class="small fw-bold">' + esc(k) + '</span><span class="v6-muted">' + eng[k] + ' visit' + (eng[k] === 1 ? '' : 's') + '</span></div>'; }).join('') : '<div class="v6-muted">No engineer assigned yet.</div>';
    var pager = ''; if (pages > 1) { pager = '<div class="d-flex justify-content-center align-items-center gap-2 mt-3"><button type="button" class="v6-btn v6-btn-sm" ' + (S.bkPage <= 1 ? 'disabled' : 'onclick="v6BkPage(' + (S.bkPage - 1) + ')"') + '>&lsaquo;</button><span class="v6-muted">Page ' + S.bkPage + ' of ' + pages + '</span><button type="button" class="v6-btn v6-btn-sm" ' + (S.bkPage >= pages ? 'disabled' : 'onclick="v6BkPage(' + (S.bkPage + 1) + ')"') + '>&rsaquo;</button></div>'; }
    host.innerHTML = head('Site visits', 'bi-calendar-check-fill', 'Site Bookings', 'Approve visit requests, assign an engineer and follow each survey from request to report.', '<a class="v6-btn" href="booking.html"><i class="bi bi-plus-lg"></i>New Booking</a>' + refresh('bookings')) +
      hero(longDate(), 'Good day, ' + esc((window.CU && window.CU.name) || 'Boss') + '. ' + counts.pending + ' request' + (counts.pending === 1 ? '' : 's') + ' wait for your approval.', 'Oldest request is ' + (all.length ? Math.max(0, Math.floor((Date.now() - Math.min.apply(null, all.filter(function (b) { return bkState(b) === 'pending'; }).map(function (b) { return new Date(b.created_at || Date.now()).getTime(); }).concat([Date.now()]))) / 86400000)) : 0) + ' days old. Approve or assign an engineer to keep visits on time.',
        [{ v: counts.pending, l: 'Pending', gold: true }, { v: counts.approved, l: 'Approved' }, { v: all.filter(function (b) { return b.assigned_name; }).length, l: 'Assigned' }, { v: counts.completed, l: 'Done' }]) +
      '<div class="v6-strip">' +
        '<div class="v6-strip-item"><span class="ico" style="background:var(--v6-gold-bg);color:var(--v6-gold)"><i class="bi bi-inbox"></i></span><div><div class="l">New request</div><div class="v">' + counts.pending + '</div></div></div>' +
        '<div class="v6-strip-item"><span class="ico" style="background:var(--v6-blue-bg);color:var(--v6-blue)"><i class="bi bi-person-check"></i></span><div><div class="l">Approved</div><div class="v">' + counts.approved + '</div></div></div>' +
        '<div class="v6-strip-item"><span class="ico" style="background:var(--v6-purple-bg);color:var(--v6-purple)"><i class="bi bi-person-badge"></i></span><div><div class="l">Engineer assigned</div><div class="v">' + all.filter(function (b) { return b.assigned_name; }).length + '</div></div></div>' +
        '<div class="v6-strip-item"><span class="ico" style="background:var(--v6-green-bg);color:var(--v6-green)"><i class="bi bi-clipboard2-check"></i></span><div><div class="l">Survey done</div><div class="v">' + counts.completed + '</div></div></div></div>' +
      '<div class="v6-bk-grid"><div class="v6-card"><div class="v6-card-title"><div><h3>Booking queue</h3><small>Newest first. Real saved bookings.</small></div><label class="v6-search"><i class="bi bi-search"></i><input type="search" id="v6BkSearch" placeholder="Search name, phone, city" value="' + esc(S.bkQ) + '" oninput="v6BkSearch(this.value)"/></label></div>' +
        '<div class="v6-chips">' + chips + '</div><div class="v6-rows">' + list + '</div><div class="v6-card-title mt-2"><small>Showing ' + (rows.length ? ((S.bkPage - 1) * per + 1) + ' to ' + Math.min(rows.length, S.bkPage * per) + ' of ' + rows.length : '0 of 0') + ' bookings</small></div>' + pager + '</div>' +
        '<div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><h3>Today\'s route</h3><small>' + esc(dayShort(todayStr)) + ' · ' + route.length + ' visit' + (route.length === 1 ? '' : 's') + '</small></div>' + routeHtml + '</div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Engineer load today</h3></div>' + engHtml + '</div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Status meaning</h3></div><div class="v6-stack">' +
          '<div class="v6-note-box"><strong>' + pill('pending') + ' new customer request</strong>Needs your approval first.</div>' +
          '<div class="v6-note-box"><strong>' + pill('approved') + ' engineer assigned, date set</strong>Visit is scheduled.</div>' +
          '<div class="v6-note-box"><strong>' + pill('completed') + ' survey report in</strong>Work is done and recorded.</div>' +
          '<div class="v6-note-box"><strong>' + pill('rejected') + ' not feasible or duplicate</strong>Closed with reason.</div></div></div></div></div>';
    var se = document.getElementById('v6BkSearch'); if (se && S.bkFocus) { se.focus(); S.bkFocus = false; }
  }
  window.v6BkFilter = function (f) { S.bkFilter = f; S.bkPage = 1; reload('bookings'); };
  window.v6BkPage = function (p) { S.bkPage = p; reload('bookings'); };
  window.v6BkSearch = function (q) { S.bkQ = q; S.bkFocus = true; var host = document.getElementById('v6-bookings'); renderBookings(host); };
  window.v6BkAct = async function (id, status) {
    if (status === 'rejected' && !confirm('Reject this booking? The customer will be notified and any open visit will be cancelled.')) return;
    try { var d = await api('/api/bookings/' + id + '/status', 'PUT', { status: status }); toast((d && d.message) || 'Booking updated', 'success'); reload('bookings'); if (typeof loadBookings === 'function') loadBookings('all', null); }
    catch (e) { toast((e && e.message) || 'Could not update booking', 'danger'); }
  };
  window.v6BkAssign = function (id) { if (typeof openAssign === 'function') openAssign(id); };
  window.v6BkReview = function (id) { if (typeof openReviewBookingById === 'function') openReviewBookingById(id); };

  /* ---------------- Support Tickets ---------------- */
  async function renderSupport(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/support'); var all = (d && d.tickets) || []; host._loaded = true;
    var boss = BOSS();
    var counts = { all: all.length, open: 0, in_progress: 0, resolved: 0, closed: 0 };
    all.forEach(function (t) { if (counts[t.status] != null) counts[t.status]++; });
    var solved = counts.resolved + counts.closed;
    var solvedPct = all.length ? Math.round(solved / all.length * 100) : 0;
    var rows = all.filter(function (t) { if (S.supFilter !== 'all' && t.status !== S.supFilter) return false; if (S.supQ && (String(t.ticket_ref || '') + ' ' + t.name + ' ' + t.subject + ' ' + (t.category || '')).toLowerCase().indexOf(S.supQ.toLowerCase()) < 0) return false; return true; });
    var urgent = all.filter(function (t) { return String(t.priority || '').toLowerCase() === 'urgent' && !['resolved', 'closed'].includes(t.status); }).length;
    var listHtml = rows.length ? rows.map(function (t) {
      var pr = String(t.priority || 'normal').toLowerCase();
      return '<div class="v6-row st-' + esc(t.status) + '"><span class="v6-avatar" style="background:' + color(t.name) + '">' + esc(initials(t.name)) + '</span>' +
        '<div class="v6-row-main"><strong>' + esc(t.name || 'Customer') + '</strong> ' + pill(pr, pr === 'urgent' ? 'URGENT' : pr === 'high' ? 'HIGH' : pr === 'low' ? 'LOW' : 'NORMAL') + demo(t) +
        '<div class="v6-row-meta"><span>' + esc(t.ticket_ref || '#' + t.id) + '</span><span>' + esc(t.phone || '') + '</span><span>' + esc(dayShort(t.created_at)) + '</span></div>' +
        '<div class="v6-row-note"><span class="v6-tag">' + esc(t.category || 'General') + '</span> ' + esc(t.assigned_name || 'Unassigned · needs agent') + '</div></div>' +
        '<div class="v6-row-side">' + pill(t.status, String(t.status || '').replace('_', ' ').toUpperCase()) +
          (boss ? '<button type="button" class="v6-btn v6-btn-blue v6-btn-sm" onclick="' + (typeof openSupportAssign === 'function' ? 'openSupportAssign(' + Number(t.id) + ')' : '') + '"><i class="bi bi-person-plus"></i>Assign</button>' : '') +
          '<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="' + (typeof openSupportStatus === 'function' ? 'openSupportStatus(' + Number(t.id) + ')' : '') + '"><i class="bi bi-check2-circle"></i>Status</button></div></div>';
    }).join('') : empty('No tickets match this filter.');
    var cats = {}; all.forEach(function (t) { var c = t.category || 'General'; cats[c] = (cats[c] || 0) + 1; });
    var maxCat = Math.max.apply(null, [1].concat(Object.keys(cats).map(function (k) { return cats[k]; })));
    var catHtml = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; }).slice(0, 5).map(function (k) { return barLine(k, cats[k], maxCat, '', String(cats[k])); }).join('');
    var chips = [['all', 'All'], ['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['closed', 'Closed']].map(function (c) { return '<button type="button" class="v6-chip' + (S.supFilter === c[0] ? ' active' : '') + '" onclick="v6SupFilter(\'' + c[0] + '\')">' + c[1] + ' ' + counts[c[0]] + '</button>'; }).join('');
    host.innerHTML = head('Customer care', 'bi-headset', 'Support Tickets', 'Every customer question, complaint and service request in one queue. Assign an agent and update the status.', refresh('support')) +
      hero(longDate(), (counts.open + counts.in_progress) + ' tickets are open and need a reply today.', 'One is urgent. Assign an agent, add notes and close the ticket when the customer is satisfied.',
        [{ v: counts.open, l: 'Open', gold: true }, { v: counts.in_progress, l: 'In progress' }, { v: solved, l: 'Resolved' }, { v: urgent, l: 'Urgent' }]) +
      '<div class="v6-bk-grid"><div class="v6-card"><div class="v6-card-title"><div><h3>Ticket queue</h3><small>Newest first. Real customer tickets.</small></div><label class="v6-search"><i class="bi bi-search"></i><input type="search" placeholder="Search ticket, name, subject" value="' + esc(S.supQ) + '" oninput="v6SupSearch(this.value)"/></label></div>' +
        '<div class="v6-chips">' + chips + '</div><div class="v6-rows">' + listHtml + '</div>' +
        '<div class="v6-card-title mt-2"><small>Showing ' + rows.length + ' of ' + all.length + ' tickets</small></div></div>' +
        '<div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><h3>By category</h3><small>This month</small></div>' + (catHtml || '<div class="v6-muted">No tickets yet.</div>') + '</div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Problems solved</h3></div>' + donut(solvedPct, 'SOLVED', solved + ' of ' + all.length + ' tickets resolved') +
        '<div class="v6-legend mt-2"><span><i style="background:#0e8a5f"></i>Resolved and closed ' + solved + '</span><span><i style="background:#e3a12f"></i>Open ' + counts.open + '</span><span><i style="background:#3b82f6"></i>In progress ' + counts.in_progress + '</span></div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Priority meaning</h3></div><div class="v6-stack"><div class="v6-note-box"><strong>' + pill('urgent', 'URGENT') + ' answer today</strong>System down or safety issue.</div><div class="v6-note-box"><strong>' + pill('high', 'HIGH') + ' reply within a day</strong>Customer is blocked.</div><div class="v6-note-box"><strong>' + pill('normal', 'NORMAL') + ' reply in 2 days</strong>Standard request.</div></div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Status meaning</h3></div><div class="v6-stack"><div class="v6-note-box"><strong>' + pill('open') + ' new ticket</strong>Waiting for an agent.</div><div class="v6-note-box"><strong>' + pill('in_progress') + ' agent working</strong>Reply or visit in progress.</div><div class="v6-note-box"><strong>' + pill('resolved') + ' customer helped</strong>Work is done.</div><div class="v6-note-box"><strong>' + pill('closed') + ' no reply needed</strong>Ticket finished.</div></div></div></div></div>';
  }
  window.v6SupFilter = function (f) { S.supFilter = f; reload('support'); };
  window.v6SupSearch = function (q) { S.supQ = q; var h = document.getElementById('v6-support'); renderSupport(h); };

  /* ---------------- Service Tickets ---------------- */
  async function renderSvc(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/service'); var all = (d && d.requests) || []; host._loaded = true;
    var boss = BOSS();
    var c = { pending: 0, assigned: 0, running: 0, done: 0, cancelled: 0 };
    all.forEach(function (r) { if (r.status === 'pending') c.pending++; else if (['assigned', 'accepted'].includes(r.status)) c.assigned++; else if (['in_progress', 'on_hold'].includes(r.status)) c.running++; else if (r.status === 'completed') c.done++; else if (r.status === 'cancelled') c.cancelled++; });
    var solvedPct = all.length ? Math.round(c.done / all.length * 100) : 0;
    var rows = all.filter(function (r) { if (S.svcFilter !== 'all' && r.status !== S.svcFilter) return false; if (S.svcQ && (String(r.ticket_number || '') + ' ' + r.user_name + ' ' + (r.address || '') + ' ' + (r.type || '')).toLowerCase().indexOf(S.svcQ.toLowerCase()) < 0) return false; return true; });
    function actions(r) {
      var b = [], id = Number(r.id);
      if (boss) b.push('<button type="button" class="v6-btn v6-btn-blue v6-btn-sm" onclick="' + (typeof openSvcAssign === 'function' ? 'openSvcAssign(' + id + ')' : '') + '"><i class="bi bi-person-plus"></i>Assign</button>');
      if (r.status === 'assigned') b.push('<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6SvcStatus(' + id + ',\'accepted\')"><i class="bi bi-play"></i>Accept</button>');
      if (r.status === 'accepted') b.push('<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6SvcStatus(' + id + ',\'in_progress\')"><i class="bi bi-play-fill"></i>Start</button>');
      if (r.status === 'in_progress') b.push('<button type="button" class="v6-btn v6-btn-sm" onclick="v6SvcStatus(' + id + ',\'on_hold\')"><i class="bi bi-pause"></i>Hold</button>', '<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6SvcStatus(' + id + ',\'completed\')"><i class="bi bi-check2"></i>Complete</button>');
      if (r.status === 'on_hold') b.push('<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6SvcStatus(' + id + ',\'in_progress\')">Resume</button>');
      if (!['completed', 'cancelled'].includes(r.status)) b.push('<button type="button" class="v6-btn v6-btn-danger v6-btn-sm" onclick="v6SvcStatus(' + id + ',\'cancelled\')" aria-label="Cancel ticket"><i class="bi bi-x-lg"></i></button>');
      return b.join('');
    }
    var rowsHtml = rows.length ? rows.map(function (r) {
      var st = String(r.status || 'pending');
      return '<div class="v6-row st-' + esc(st) + '"><span class="v6-avatar" style="background:' + color(r.user_name) + '">' + esc(initials(r.user_name)) + '</span>' +
        '<div class="v6-row-main"><strong>' + esc(r.user_name || 'Customer') + '</strong> ' + pill(st, st.replace(/_/g, ' ').toUpperCase()) + demo(r) +
        '<div class="v6-row-meta"><span>' + esc(r.ticket_number || '#' + r.id) + '</span>' + (r.address ? '<span><i class="bi bi-geo-alt"></i> ' + esc(r.address) + '</span>' : '') + '</div>' +
        '<div class="v6-row-note"><span class="v6-tag">' + esc(r.type || 'Service') + '</span>' + (r.source === 'performance_alert' || r.auto ? ' <span class="v6-tag auto">AUTO</span>' : '') + ' ' + esc(r.description || '') + (r.assigned_name ? ' · <b>' + esc(r.assigned_name) + '</b>' : '') + '</div></div>' +
        '<div class="v6-row-side">' + (r.preferred_date ? '<span class="v6-tag"><i class="bi bi-calendar2-event"></i> ' + esc(dayShort(r.preferred_date)) + (r.preferred_time ? ' ' + esc(r.preferred_time) : '') + '</span>' : '') + actions(r) + '</div></div>';
    }).join('') : empty('No service tickets match this filter.');
    var chips = [['all', 'All'], ['pending', 'Pending'], ['assigned', 'Assigned'], ['accepted', 'Accepted'], ['in_progress', 'Running'], ['completed', 'Done']].map(function (x) {
      var n = x[0] === 'all' ? all.length : x[0] === 'assigned' ? all.filter(function (r) { return ['assigned', 'accepted'].includes(r.status); }).length : x[0] === 'in_progress' ? all.filter(function (r) { return ['in_progress', 'on_hold'].includes(r.status); }).length : all.filter(function (r) { return r.status === x[0]; }).length;
      return '<button type="button" class="v6-chip' + (S.svcFilter === x[0] ? ' active' : '') + '" onclick="v6SvcFilter(\'' + x[0] + '\')">' + x[1] + ' ' + n + '</button>';
    }).join('');
    var byType = {}; all.forEach(function (r) { var k = r.type || 'Service'; byType[k] = (byType[k] || 0) + 1; });
    var typeHtml = Object.keys(byType).slice(0, 5).map(function (k) { return '<div class="d-flex justify-content-between py-1 border-bottom"><span class="small fw-bold">' + esc(k) + '</span><span class="v6-muted">' + byType[k] + '</span></div>'; }).join('') || '<div class="v6-muted">No tickets yet.</div>';
    var steps = [['1', 'Pending', 'Customer raised it, no engineer'], ['2', 'Assigned', 'Boss picked an engineer'], ['3', 'Accepted', 'Engineer agreed and set visit time'], ['4', 'In progress', 'Work started on site'], ['5', 'Completed', 'Work done, report and photo in']];
    host.innerHTML = head('Field tickets', 'bi-tools', 'Service Tickets', 'Cleaning, repair and maintenance visits. Assign an engineer and move each ticket from pending to completed.', refresh('svcreq')) +
      hero(longDate(), c.pending + ' service ticket' + (c.pending === 1 ? '' : 's') + ' is pending and has no engineer yet.', c.running + ' tickets are in progress. Close them with a short note and photo when the work is done.',
        [{ v: c.pending, l: 'Pending', gold: true }, { v: c.assigned, l: 'Assigned' }, { v: c.running, l: 'Running' }, { v: solvedPct + '%', l: 'Solved' }]) +
      '<div class="v6-bk-grid"><div class="v6-card"><div class="v6-card-title"><div><h3>Service queue</h3><small>Newest first. Real customer requests.</small></div><label class="v6-search"><i class="bi bi-search"></i><input type="search" placeholder="Search ticket, name, city" value="' + esc(S.svcQ || '') + '" oninput="v6SvcSearch(this.value)"/></label></div>' +
        '<div class="v6-chips">' + chips + '</div><div class="v6-rows">' + rowsHtml + '</div><div class="v6-card-title mt-2"><small>Showing ' + rows.length + ' of ' + all.length + ' tickets</small></div></div>' +
        '<div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><h3>Problems solved</h3><small>All service tickets</small></div>' + ring(solvedPct, solvedPct + '%', 'SOLVED') +
        '<div class="v6-legend mt-2"><span><i style="background:#0e8a5f"></i>Solved ' + c.done + ' of ' + all.length + '</span><span><i style="background:#e3a12f"></i>Waiting ' + c.pending + '</span><span><i style="background:#3b82f6"></i>Running ' + c.running + '</span><span><i style="background:#94a3b8"></i>Cancelled ' + c.cancelled + '</span></div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>This month</h3><small>Solved ' + c.done + ' of ' + all.length + '</small></div><div class="v6-bar"><span style="width:' + solvedPct + '%"></span></div><div class="d-flex justify-content-between mt-2 small"><span class="v6-muted">Solved ratio</span><b>' + solvedPct + '%</b></div><div class="d-flex justify-content-between small"><span class="v6-muted">Open now</span><b>' + (c.pending + c.assigned + c.running) + '</b></div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Ticket flow</h3><small>Each step in order</small></div>' + steps.map(function (s) { return '<div class="v6-step on"><span class="dot">' + s[0] + '</span><div><strong>' + s[1] + '</strong><small>' + s[2] + '</small></div></div>'; }).join('') + '</div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>This month by type</h3></div>' + typeHtml + '</div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Auto tickets</h3></div><div class="v6-muted">When a solar system runs under 70% for a day, the system opens a service ticket by itself. It gets the AUTO tag so the team knows the customer did not call.</div></div></div></div>';
  }
  window.v6SvcFilter = function (f) { S.svcFilter = f; reload('svcreq'); };
  window.v6SvcSearch = function (q) { S.svcQ = q; renderSvc(document.getElementById('v6-svcreq')); };
  window.v6SvcStatus = async function (id, status) {
    if (status === 'cancelled' && !confirm('Cancel this service ticket?')) return;
    try { var d = await api('/api/service/' + id + '/status', 'PUT', { status: status }); toast((d && d.message) || 'Ticket updated', 'success'); reload('svcreq'); if (typeof loadSvcReq === 'function') loadSvcReq(); }
    catch (e) { toast((e && e.message) || 'Could not update ticket', 'danger'); }
  };

  /* ---------------- Free Audit Leads ---------------- */
  async function renderLeads(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/leads'); var leads = (d && d.leads) || []; host._loaded = true;
    var c = { all: leads.length, new: 0, contacted: 0, scheduled: 0, completed: 0, rejected: 0 };
    leads.forEach(function (l) { if (c[l.status] != null) c[l.status]++; });
    var booked = c.scheduled + c.completed;
    var rate = leads.length ? Math.round(booked / leads.length * 100) : 0;
    var rows = leads.filter(function (l) { if (S.leadFilter !== 'all' && l.status !== S.leadFilter) return false; if (S.leadQ && ((l.name || '') + ' ' + (l.phone || '') + ' ' + (l.state || '') + ' ' + (l.email || '')).toLowerCase().indexOf(S.leadQ.toLowerCase()) < 0) return false; return true; });
    var sts = ['new', 'contacted', 'scheduled', 'completed', 'rejected'];
    var list = rows.length ? rows.map(function (l) {
      var sms = l.email_approved_at || l.approval_email_sent_at || l.email_sent_at;
      return '<div class="v6-row st-' + esc(l.status) + '"><span class="v6-avatar" style="background:' + color(l.name) + '">' + esc(initials(l.name)) + '</span>' +
        '<div class="v6-row-main"><strong>' + esc(l.name) + '</strong>' + demo(l) + ' ' + pill(l.status, String(l.status || 'new').toUpperCase()) +
        '<div class="v6-row-meta"><span><i class="bi bi-telephone"></i> ' + esc(l.phone || '—') + '</span>' + (l.email ? '<span><i class="bi bi-envelope"></i> ' + esc(l.email) + '</span>' : '') + '<span><i class="bi bi-geo-alt"></i> ' + esc(l.state || l.city || 'Gujarat') + '</span></div>' +
        '<div class="v6-row-note">' + esc(l.message || l.notes || 'Asked for a free audit') + '</div>' +
        (sms ? '<div class="v6-row-note"><span class="v6-tag"><i class="bi bi-envelope-check"></i> Email sent ' + esc(dayShort(sms)) + '</span></div>' : '') + '</div>' +
        '<div class="v6-row-side">' + (l.phone ? '<a class="v6-btn v6-btn-soft v6-btn-sm" href="tel:' + esc(l.phone) + '"><i class="bi bi-telephone"></i>Call</a>' : '') + '<a class="v6-btn v6-btn-blue v6-btn-sm" href="booking.html"><i class="bi bi-calendar-plus"></i>Book</a>' +
        '<select class="form-select form-select-sm" style="width:auto;font-size:.68rem" aria-label="Lead status" onchange="v6LeadStatus(' + Number(l.id) + ', this.value)">' + sts.map(function (s) { return '<option value="' + s + '"' + (l.status === s ? ' selected' : '') + '>' + s.toUpperCase() + '</option>'; }).join('') + '</select></div></div>';
    }).join('') : empty('No leads match this filter.');
    var chips = [['all', 'All'], ['new', 'New'], ['contacted', 'Contacted'], ['scheduled', 'Scheduled'], ['completed', 'Completed'], ['rejected', 'Rejected']].map(function (x) { return '<button type="button" class="v6-chip' + (S.leadFilter === x[0] ? ' active' : '') + '" onclick="v6LeadFilter(\'' + x[0] + '\')">' + x[1] + ' ' + c[x[0]] + '</button>'; }).join('');
    var regions = {}; leads.forEach(function (l) { var r = l.state || l.city || 'Other'; regions[r] = (regions[r] || 0) + 1; });
    var regionHtml = Object.keys(regions).sort(function (a, b) { return regions[b] - regions[a]; }).slice(0, 5).map(function (k) { return '<div class="d-flex justify-content-between py-1 border-bottom"><span class="small fw-bold">' + esc(k) + '</span><span class="v6-muted">' + regions[k] + ' lead' + (regions[k] === 1 ? '' : 's') + '</span></div>'; }).join('') || '<div class="v6-muted">No leads yet.</div>';
    var steps = [['1', 'New', 'Form submitted, no call yet'], ['2', 'Contacted', 'Team called the customer'], ['3', 'Scheduled', 'Site visit date fixed'], ['4', 'Completed', 'Audit done, now a customer']];
    host.innerHTML = head('Inbound leads', 'bi-clipboard2-data-fill', 'Free Audit Leads', 'People who asked for a free energy audit from the website. Call them, move the status, and book a site visit.', refresh('leads')) +
      hero(longDate(), c.new + ' new leads came from the free audit form. Call them today.', 'New leads turn into site visits faster when the first call goes out within a day.',
        [{ v: c.new, l: 'New', gold: true }, { v: leads.length, l: 'Total' }, { v: booked, l: 'Booked' }, { v: rate + '%', l: 'Visit rate' }]) +
      '<div class="v6-bk-grid"><div class="v6-card"><div class="v6-card-title"><div><h3>Lead list</h3><small>Newest first. Real form submissions.</small></div><label class="v6-search"><i class="bi bi-search"></i><input type="search" placeholder="Search name, phone, city" value="' + esc(S.leadQ) + '" oninput="v6LeadSearch(this.value)"/></label></div>' +
        '<div class="v6-chips">' + chips + '</div><div class="v6-rows">' + list + '</div><div class="v6-card-title mt-2"><small>Showing ' + rows.length + ' of ' + leads.length + ' leads</small></div></div>' +
        '<div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><h3>Lead to visit ratio</h3></div>' + ring(rate, rate + '%', 'BOOKED') +
        '<div class="v6-legend mt-2"><span><i style="background:#0e8a5f"></i>Booked visit ' + booked + '</span><span><i style="background:#3b82f6"></i>Completed ' + c.completed + '</span><span><i style="background:#e3a12f"></i>New ' + c.new + '</span></div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Lead flow</h3><small>Each lead moves one step</small></div>' + steps.map(function (s) { return '<div class="v6-step on"><span class="dot">' + s[0] + '</span><div><strong>' + s[1] + '</strong><small>' + s[2] + '</small></div></div>'; }).join('') + '</div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>By region</h3></div>' + regionHtml + '</div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Fake lead control, no OTP</h3></div><div class="v6-muted">The audit form stays public and needs no OTP. Duplicate mobile in one day merges into the old lead. Same IP can send only 3 forms in an hour. Phone must be 10 digits and start with 6 to 9. Duplicate and unverified leads get a small tag.</div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3>Email to customer after approval</h3></div><div class="v6-muted">When the boss approves a lead (status Contacted or Scheduled), the system sends one email to the customer: we received your free audit request and our team will contact you. No email goes before approval. Each lead shows Email sent with the time.</div></div></div></div>';
  }
  window.v6LeadFilter = function (f) { S.leadFilter = f; reload('leads'); };
  window.v6LeadSearch = function (q) { S.leadQ = q; renderLeads(document.getElementById('v6-leads')); };
  window.v6LeadStatus = async function (id, status) {
    try { var d = await api('/api/leads/' + id + '/status', 'PUT', { status: status }); toast((d && (d.message || d.error)) || 'Lead updated', d && d.success ? 'success' : 'warning'); reload('leads'); if (typeof loadLeads === 'function') loadLeads(); }
    catch (e) { toast((e && e.message) || 'Could not update lead', 'danger'); }
  };

  /* ---------------- Customers merged page ---------------- */
  function custStatus(p) { if (p.solar_capacity_kw || p.visit_count) return ['active', 'ACTIVE']; if (p.subsidy_stage) return ['pending', 'PENDING']; if (p.booking_count) return ['scheduled', 'BOOKED']; return ['new', 'NEW']; }
  async function renderCustomers(host) {
    if (!host._loaded) loading(host);
    host.classList.remove('has-profile');
    var boss = BOSS();
    var d = await api('/api/users/profiles'); var all = (d && d.profiles) || [];
    var q = (S.custQ || '').toLowerCase();
    var rows = all.filter(function (p) {
      if (S.custFilter === 'system' && !p.solar_capacity_kw) return false;
      if (S.custFilter === 'pending' && !p.subsidy_stage) return false;
      if (S.custFilter === 'demo' && !Number(p.is_demo)) return false;
      if (q && ((p.name || '') + ' ' + (p.phone || '') + ' ' + (p.city || '') + ' ' + (p.state || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    host._profiles = all; host._loaded = true;
    var listHtml = rows.length ? rows.map(function (p) {
      var st = custStatus(p);
      return '<button type="button" class="v6-cust-row' + (Number(S.custSel) === Number(p.id) ? ' active' : '') + '" onclick="v6CustSelect(' + Number(p.id) + ')"><span class="v6-avatar" style="background:' + color(p.name) + '">' + esc(initials(p.name)) + '</span><span><span class="nm">' + esc(p.name || 'Customer') + '</span><span class="mt">' + esc(p.phone || '') + ' · ' + (p.solar_capacity_kw ? esc(p.solar_capacity_kw) + ' kW' : 'No system') + (p.city ? ' · ' + esc(p.city) : (p.state ? ' · ' + esc(p.state) : '')) + '</span></span><span class="st">' + pill(st[0], st[1]) + '</span></button>';
    }).join('') : empty('No customers match this search or filter.');
    var chips = [['all', 'All ' + all.length], ['system', 'With system ' + all.filter(function (p) { return p.solar_capacity_kw; }).length], ['pending', 'Pending ' + all.filter(function (p) { return p.subsidy_stage; }).length], ['demo', 'Demo ' + all.filter(function (p) { return Number(p.is_demo); }).length]].map(function (c) {
      return '<button type="button" class="v6-chip' + (S.custFilter === c[0] ? ' active' : '') + '" onclick="v6CustFilter(\'' + c[0] + '\')">' + esc(c[1]) + '</button>';
    }).join('');
    var profile = S.custSel ? await loadProfileHtml(S.custSel) : '<div class="v6-card"><div class="v6-card-title"><h3>Select a customer</h3></div><div class="v6-muted">Tap a customer on the left. The full 360 profile opens here with details, system, readings, bookings, subsidy and support.</div></div>';
    host.innerHTML = head('Client directory', 'bi-people-fill', 'Customers', 'Left side: all customers. Tap one and the full 360 profile opens on the right. One page instead of two.', (boss ? '<button type="button" class="v6-btn" onclick="v6CustExport()"><i class="bi bi-download"></i>Export CSV</button>' : '') + refresh('customers')) +
      '<div class="v6-cust' + (S.custSel && window.innerWidth < 992 ? ' has-profile' : '') + '" id="v6CustWrap"><div class="v6-cust-list"><label class="v6-search"><i class="bi bi-search"></i><input type="search" placeholder="Search name, phone, city" value="' + esc(S.custQ) + '" oninput="v6CustSearch(this.value)"/></label><div class="v6-chips">' + chips + '</div><div class="v6-cust-rows">' + listHtml + '</div><div class="v6-card-title mt-2"><small>Showing ' + rows.length + ' of ' + all.length + ' customers</small></div></div>' +
      '<div class="v6-profile" id="v6CustProfile">' + profile + '</div></div>';
  }
  async function loadProfileHtml(id) {
    var d = await api('/api/users/profile/' + id);
    var p = (d && d.profile) || {}, c = p.customer || {};
    var solar = null; try { var sd = await api('/api/solar/customers/' + id); if (sd && sd.success) solar = sd; } catch (_) {}
    var sys = p.solarSystem || (solar && solar.system) || null;
    var readings = (solar && solar.readings) || [];
    var sum = (solar && solar.summary) || {};
    var cap = sys && sys.capacity_kw ? Number(sys.capacity_kw) : 0;
    var sub = (p.subsidy || [])[0] || null;
    var openT = (p.serviceTickets || []).filter(function (t) { return !['completed', 'cancelled'].includes(t.status); }).length;
    var prop = (p.properties || [])[0] || {};
    var city = prop.city || c.state || 'Gujarat';
    var tabsDef = [['overview', 'Overview'], ['solar', 'Solar system'], ['readings', 'Readings & saving'], ['bookings', 'Bookings'], ['subsidy', 'Subsidy'], ['support', 'Support']];
    var tabHtml = tabs(tabsDef.map(function (t) { return { key: t[0], label: t[1], click: 'v6CustTab(\'' + t[0] + '\')' }; }), S.custTab);
    var pane = '';
    if (S.custTab === 'overview') {
      var notes = (p.notes || []).map(function (n) { return '<div class="v6-note-box"><strong>' + esc(n.author_name || 'Staff') + ' · ' + esc(day(n.created_at)) + '</strong>' + esc(n.note_text || '') + '</div>'; }).join('') || '<div class="v6-muted">No internal notes yet.</div>';
      var acts = [];
      (p.bookings || []).slice(0, 3).forEach(function (b) { acts.push('<div class="v6-ws-item"><div class="m"><strong>Site booking: ' + esc(b.service || 'Visit') + '</strong><small>' + esc(day(b.visit_date || b.created_at)) + ' · ' + esc(b.status || '') + '</small></div>' + pill(b.status) + '</div>'); });
      (p.serviceTickets || []).slice(0, 3).forEach(function (t) { acts.push('<div class="v6-ws-item"><div class="m"><strong>Service ticket: ' + esc(t.type || 'Service') + '</strong><small>' + esc(day(t.created_at)) + ' · ' + esc(t.status || '') + '</small></div>' + pill(t.status) + '</div>'); });
      pane = '<div class="v6-grid-2"><div class="v6-card"><div class="v6-card-title"><h4>Personal details</h4>' + (BOSS() ? '<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6CustEdit(' + Number(c.id) + ')"><i class="bi bi-pencil"></i>Edit</button>' : '') + '</div>' +
        '<table class="v6-table"><tbody><tr><td>Full name</td><td class="fw-bold">' + esc(c.name || '—') + '</td></tr><tr><td>Mobile</td><td class="fw-bold">' + esc(c.phone || '—') + '</td></tr><tr><td>Email</td><td class="fw-bold">' + esc(c.email || '—') + '</td></tr><tr><td>City</td><td class="fw-bold">' + esc(city) + '</td></tr><tr><td>Customer since</td><td class="fw-bold">' + esc(day(c.created_at)) + '</td></tr><tr><td>Account</td><td class="fw-bold">' + esc(c.role || 'customer') + '</td></tr></tbody></table></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h4>Recent activity</h4></div><div class="v6-rows">' + (acts.join('') || empty('No activity yet.')) + '</div></div></div>' +
        '<div class="v6-card mt-2"><div class="v6-card-title"><h4>Internal notes</h4></div><div class="v6-stack">' + notes + '</div></div>';
    } else if (S.custTab === 'solar') {
      pane = '<div class="v6-card"><div class="v6-card-title"><h4>Solar system</h4></div>' + (sys ? '<table class="v6-table"><tbody><tr><td>System size</td><td class="fw-bold">' + cap + ' kW</td></tr><tr><td>Installed on</td><td class="fw-bold">' + esc(day(sys.installed_on || sys.created_at)) + '</td></tr><tr><td>Status</td><td>' + pill(sys.status || 'active') + '</td></tr></tbody></table>' : empty('No solar system registered for this customer.')) +
        '</div><div class="v6-card mt-2"><div class="v6-card-title"><h4>Properties</h4></div>' + ((p.properties || []).length ? '<div class="v6-rows">' + p.properties.map(function (x) { return '<div class="v6-ws-item"><div class="m"><strong>' + esc(x.property_name || 'Property') + '</strong><small>' + esc([x.address, x.city, x.state].filter(Boolean).join(', ')) + '</small></div></div>'; }).join('') + '</div>' : empty('No properties added yet.')) + '</div>';
    } else if (S.custTab === 'readings') {
      pane = '<div class="v6-card"><div class="v6-card-title"><h4>Readings &amp; saving</h4>' + (solar ? '<small>' + (sum.periodProd != null ? Number(sum.periodProd).toFixed(1) + ' kWh produced' : '') + '</small>' : '') + '</div>' +
        (readings.length ? '<div class="v6-table-wrap"><table class="v6-table"><thead><tr><th>Date</th><th class="num">Produced</th><th class="num">Consumed</th><th class="num">Performance</th></tr></thead><tbody>' + readings.slice(0, 15).map(function (r) { return '<tr><td>' + esc(day(r.reading_date || r.created_at)) + '</td><td class="num">' + esc(r.units_produced != null ? Number(r.units_produced).toFixed(1) : (r.generation_kwh != null ? r.generation_kwh : '—')) + '</td><td class="num">' + esc(r.units_consumed != null ? Number(r.units_consumed).toFixed(1) : '—') + '</td><td class="num">' + (r.performance_pct != null ? esc(Number(r.performance_pct).toFixed(0)) + '%' : '—') + '</td></tr>'; }).join('') + '</tbody></table></div>' : empty('No readings recorded yet.')) + '</div>';
    } else if (S.custTab === 'bookings') {
      pane = '<div class="v6-card"><div class="v6-card-title"><h4>Site bookings</h4></div>' + ((p.bookings || []).length ? '<div class="v6-rows">' + p.bookings.map(function (b) { return '<div class="v6-row st-' + esc(bkState(b)) + '"><div class="v6-row-main"><strong>' + esc(b.service || 'Site visit') + '</strong><div class="v6-row-meta"><span>' + esc(day(b.visit_date || b.created_at)) + ' ' + esc(b.visit_time || '') + '</span>' + (b.assigned_engineer_name ? '<span>' + esc(b.assigned_engineer_name) + '</span>' : '') + '</div></div><div class="v6-row-side">' + pillBk(b) + '</div></div>'; }).join('') + '</div>' : empty('No bookings yet.')) + '</div>';
    } else if (S.custTab === 'subsidy') {
      pane = '<div class="v6-card"><div class="v6-card-title"><h4>Subsidy applications</h4></div>' + ((p.subsidy || []).length ? '<div class="v6-rows">' + p.subsidy.map(function (s) { return '<div class="v6-row"><div class="v6-row-main"><strong>' + esc(s.scheme || s.application_number || 'Subsidy') + '</strong><div class="v6-row-meta"><span>' + esc(day(s.created_at)) + '</span>' + (s.amount ? '<span>' + money(s.amount) + '</span>' : '') + '</div></div><div class="v6-row-side">' + pill(s.status || 'pending', String(s.status || 'pending').replace(/_/g, ' ').toUpperCase()) + '</div></div>'; }).join('') + '</div>' : empty('No subsidy application yet.')) + '</div>';
    } else {
      pane = '<div class="v6-card"><div class="v6-card-title"><h4>Support &amp; service</h4></div>' + ((p.serviceTickets || []).length ? '<div class="v6-rows">' + p.serviceTickets.map(function (t) { return '<div class="v6-row st-' + esc(t.status) + '"><div class="v6-row-main"><strong>' + esc(t.type || 'Service') + '</strong><div class="v6-row-meta"><span>' + esc(day(t.created_at)) + '</span><span>' + esc(t.description || '') + '</span></div></div><div class="v6-row-side">' + pill(t.status) + '</div></div>'; }).join('') + '</div>' : empty('No service tickets yet.')) + '</div>';
    }
    return '<div class="v6-profile-hero"><span class="v6-profile-avatar">' + esc(initials(c.name)) + '</span><div style="flex:1 1 220px"><button type="button" class="v6-btn v6-btn-sm v6-cust-back" onclick="v6CustBack()"><i class="bi bi-arrow-left"></i>Back</button><h2>' + esc(c.name || 'Customer') + '</h2><div class="hmeta"><span><i class="bi bi-telephone"></i> ' + esc(c.phone || '—') + '</span><span><i class="bi bi-envelope"></i> ' + esc(c.email || '—') + '</span></div><div class="htags"><span>' + (cap ? cap + ' kW SYSTEM' : 'NO SYSTEM') + '</span><span>' + esc(city).toUpperCase() + '</span><span>CUSTOMER SINCE ' + esc(day(c.created_at).toUpperCase()) + '</span></div></div>' +
      '<div class="hact">' + (c.phone ? '<a class="v6-btn" href="tel:' + esc(c.phone) + '"><i class="bi bi-telephone"></i>Call</a><a class="v6-btn" target="_blank" rel="noopener" href="https://wa.me/91' + esc(c.phone) + '"><i class="bi bi-whatsapp"></i>WhatsApp</a>' : '') + (BOSS() ? '<button type="button" class="v6-btn" onclick="v6CustEdit(' + Number(c.id) + ')"><i class="bi bi-pencil"></i>Edit details</button>' : '') + '<a class="v6-btn gold" href="booking.html"><i class="bi bi-plus-lg"></i>New booking</a></div></div>' +
      '<div class="v6-cust-stats"><div class="v6-cust-stat"><div class="l">System size</div><div class="v">' + (cap ? cap + ' kW' : '—') + '</div><div class="s">' + (sys ? esc(sys.system_type || 'Rooftop on grid') : 'No system yet') + '</div></div>' +
      '<div class="v6-cust-stat"><div class="l">Saving this month</div><div class="v">' + (sum.savingPeriod != null ? money(sum.savingPeriod) : '—') + '</div><div class="s">' + (sum.periodProd != null ? Number(sum.periodProd).toFixed(0) + ' units produced' : 'No readings yet') + '</div></div>' +
      '<div class="v6-cust-stat"><div class="l">Subsidy</div><div class="v">' + (sub && sub.amount ? money(sub.amount) : '—') + '</div><div class="s">' + (sub ? esc(String(sub.status || 'pending').replace(/_/g, ' ')) : 'No application') + '</div></div>' +
      '<div class="v6-cust-stat"><div class="l">Open tickets</div><div class="v">' + openT + '</div><div class="s">' + (openT ? 'Need follow-up' : 'All clear') + '</div></div></div>' +
      '<div class="v6-card">' + tabHtml + pane + '</div>';
  }
  window.v6CustFilter = function (f) { S.custFilter = f; reload('customers'); };
  window.v6CustSearch = function (q) { S.custQ = q; var h = document.getElementById('v6-customers'); renderCustomers(h); };
  window.v6CustSelect = function (id) { S.custSel = id; S.custTab = 'overview'; renderCustomers(document.getElementById('v6-customers')); };
  window.v6CustTab = function (t) { S.custTab = t; renderCustomers(document.getElementById('v6-customers')); };
  window.v6CustBack = function () { S.custSel = null; renderCustomers(document.getElementById('v6-customers')); };
  window.v6CustExport = function () {
    var rows = (document.getElementById('v6-customers') || {})._profiles || [];
    var csv = 'Name,Phone,Email,City,State,System kW,Created\n' + rows.map(function (p) { return [p.name, p.phone, p.email, p.city, p.state, p.solar_capacity_kw || '', String(p.created_at || '').slice(0, 10)].map(function (v) { return '"' + String(v || '').replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'suryavayu-customers.csv'; a.click();
  };
  window.v6CustEdit = function (id) {
    var rows = (document.getElementById('v6-customers') || {})._profiles || [];
    var p = rows.find(function (x) { return Number(x.id) === Number(id); }) || { id: id };
    openModal('Edit customer details',
      '<div class="v6-form-grid">' + field('Full name', 'v6cName', 'text', p.name) + field('Phone', 'v6cPhone', 'tel', p.phone) + field('Email', 'v6cEmail', 'email', p.email) + field('City / state', 'v6cState', 'text', p.state || p.city) + '</div><p class="v6-muted mt-2">Changes save to the database and show in the list on the left.</p>',
      '<button type="button" class="v6-btn v6-btn-green" onclick="v6CustSave(' + Number(id) + ')"><i class="bi bi-check2"></i>Save customer</button><button type="button" class="v6-btn" onclick="v6CloseModal()">Cancel</button>');
  };
  window.v6CustSave = async function (id) {
    var v = function (x) { var e = document.getElementById(x); return e ? e.value.trim() : ''; };
    try {
      await api('/api/users/profile/' + id, 'PUT', { name: v('v6cName'), phone: v('v6cPhone'), email: v('v6cEmail'), state: v('v6cState') });
      toast('Customer details saved', 'success'); window.v6CloseModal(); S.custTab = 'overview'; renderCustomers(document.getElementById('v6-customers'));
    } catch (e) { toast((e && e.message) || 'Could not save customer', 'danger'); }
  };

  /* ---------------- Sales CRM ---------------- */
  var CRM_STAGES = ['lead_captured', 'site_audit_scheduled', 'site_audit_completed', 'proposal_sent', 'negotiation', 'closed_won', 'closed_lost'];
  var CRM_LABEL = { lead_captured: 'Lead captured', site_audit_scheduled: 'Audit scheduled', site_audit_completed: 'Audit done', proposal_sent: 'Proposal sent', negotiation: 'Negotiation', closed_won: 'Closed won', closed_lost: 'Closed lost' };
  async function renderCrm(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/crm/deals'); var deals = (d && d.deals) || []; host._loaded = true;
    var won = deals.filter(function (x) { return x.stage === 'closed_won'; }); var lost = deals.filter(function (x) { return x.stage === 'closed_lost'; });
    var openDeals = deals.filter(function (x) { return !['closed_won', 'closed_lost'].includes(x.stage); });
    var pipe = deals.filter(function (x) { return x.stage !== 'closed_lost'; }).reduce(function (s, x) { return s + Number(x.deal_value || 0); }, 0);
    var winPct = (won.length + lost.length) ? Math.round(won.length / (won.length + lost.length) * 100) : 0;
    var wonThisMonth = won.filter(function (x) { return String(x.updated_at || x.created_at || '').slice(0, 7) === today().slice(0, 7); }).reduce(function (s, x) { return s + Number(x.deal_value || 0); }, 0);
    var stageCounts = CRM_STAGES.map(function (st) { return { stage: st, n: deals.filter(function (x) { return x.stage === st; }).length, v: deals.filter(function (x) { return x.stage === st; }).reduce(function (s, x) { return s + Number(x.deal_value || 0); }, 0) }; }).filter(function (x) { return x.n; });
    var maxStage = Math.max.apply(null, [1].concat(stageCounts.map(function (x) { return x.n; })));
    var reps = {}; deals.forEach(function (x) { var r = x.rep_name || 'Unassigned'; reps[r] = (reps[r] || 0) + Number(x.deal_value || 0); });
    var repKeys = Object.keys(reps).sort(function (a, b) { return reps[b] - reps[a]; }).slice(0, 4); var maxRep = Math.max.apply(null, [1].concat(repKeys.map(function (k) { return reps[k]; })));
    var rows = deals.filter(function (x) {
      if (S.crmFilter === 'mine' && x.rep_name !== ((window.CU && window.CU.name) || '')) return false;
      if (S.crmFilter === 'followup' && !(x.next_followup_date && String(x.next_followup_date).slice(0, 10) <= today())) return false;
      if (S.crmFilter === 'overdue' && !(x.next_followup_date && String(x.next_followup_date).slice(0, 10) < today())) return false;
      if (S.crmQ && ((x.title || '') + ' ' + (x.customer_name || '') + ' ' + (x.rep_name || '')).toLowerCase().indexOf(S.crmQ.toLowerCase()) < 0) return false;
      return true;
    });
    var dealRows = rows.length ? rows.map(function (x) {
      var st = x.stage;
      return '<tr><td><strong>' + esc(x.title || 'Deal') + '</strong>' + demo(x) + '<div class="v6-muted">' + esc(x.customer_name || 'Customer #' + x.customer_id) + (x.proposed_kw ? ' · ' + esc(x.proposed_kw) + ' kW' : '') + '</div></td><td class="num"><b>' + money(x.deal_value) + '</b></td><td>' + pill(st === 'closed_won' ? 'completed' : st === 'closed_lost' ? 'rejected' : st === 'lead_captured' ? 'pending' : 'approved', CRM_LABEL[st] || st) + '</td><td>' + esc(x.rep_name || 'Unassigned') + '</td><td>' + esc(x.next_followup_date ? dayShort(x.next_followup_date) : '—') + '</td><td class="num"><button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6CrmMove(' + Number(x.id) + ')">Move &rarr;</button></td></tr>';
    }).join('') : '';
    var kanban = CRM_STAGES.slice(0, 6).map(function (st) {
      var list = rows.filter(function (x) { return x.stage === st; });
      return '<div class="v6-col"><div class="v6-col-head"><span>' + esc(CRM_LABEL[st]) + '</span><em>' + list.length + '</em></div>' + (list.length ? list.map(function (x) {
        return '<div class="v6-deal"><div class="amt">' + money(x.deal_value) + '</div><div class="ttl">' + esc(x.title || 'Deal') + ' · ' + esc(x.customer_name || '') + '</div><div class="meta">' + (x.proposed_kw ? '<span class="v6-tag">' + esc(x.proposed_kw) + ' kWp</span>' : '') + '<span class="v6-tag">' + esc(x.rep_name || 'Unassigned') + '</span>' + (x.next_followup_date ? '<span class="v6-tag"><i class="bi bi-calendar2-event"></i> ' + esc(dayShort(x.next_followup_date)) + '</span>' : '') + '</div><div class="foot"><button type="button" class="v6-btn v6-btn-sm" onclick="v6CrmMove(' + Number(x.id) + ')">Move &rarr;</button></div></div>';
      }).join('') : '<div class="v6-muted p-2">No deals</div>') + '</div>';
    }).join('');
    var recent = deals.slice().sort(function (a, b) { return new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0); }).slice(0, 5).map(function (x) {
      return '<div class="v6-ws-item"><div class="m"><strong>' + esc(x.title || 'Deal') + ' · ' + esc(CRM_LABEL[x.stage] || x.stage) + '</strong><small>' + esc(x.rep_name || 'Unassigned') + ' · ' + esc(x.customer_name || '') + ' · ' + esc(dayShort(x.updated_at || x.created_at)) + '</small></div>' + money(x.deal_value) + '</div>';
    }).join('') || empty('No recent activity yet.');
    var tasksHtml = '<div class="v6-muted">Loading tasks…</div>';
    host.innerHTML = head('Sales pipeline', 'bi-bar-chart-steps', 'Sales CRM', 'Admin / Sales Pipeline. A board of every deal. Each column is a stage. Move a deal right with a short note.', '<label class="v6-search"><i class="bi bi-search"></i><input type="search" placeholder="Search deals, customers" value="' + esc(S.crmQ || '') + '" oninput="v6CrmSearch(this.value)"/></label>' + refresh('crm') + '<button type="button" class="v6-btn v6-btn-soft" onclick="v6CrmNew()"><i class="bi bi-plus-lg"></i>New Deal</button>') +
      '<div class="v6-grid-2 mb-2">' +
        '<div class="v6-kpi blue"><div><div class="l">Open deals</div><div class="v">' + openDeals.length + '</div><div class="s">' + openDeals.filter(function (x) { return String(x.created_at || '').slice(0, 7) === today().slice(0, 7); }).length + ' this month</div></div><span class="ico"><i class="bi bi-briefcase"></i></span></div>' +
        '<div class="v6-kpi green"><div><div class="l">Pipeline value</div><div class="v">' + money(pipe) + '</div><div class="s">Open + won estimates</div></div><span class="ico"><i class="bi bi-graph-up-arrow"></i></span></div>' +
        '<div class="v6-kpi gold"><div><div class="l">Win rate</div><div class="v">' + winPct + '%</div><div class="s">' + won.length + ' won · ' + lost.length + ' lost</div></div><span class="ico"><i class="bi bi-bullseye"></i></span></div>' +
        '<div class="v6-kpi purple"><div><div class="l">Won this month</div><div class="v">' + money(wonThisMonth) + '</div><div class="s">' + won.length + ' total won</div></div><span class="ico"><i class="bi bi-trophy"></i></span></div>' +
      '</div>' +
      '<div class="v6-grid-3 mb-2"><div class="v6-card"><div class="v6-card-title"><h3>Pipeline by stage</h3><small>Deals</small></div>' + (stageCounts.length ? stageCounts.map(function (x) { return barLine(CRM_LABEL[x.stage], x.n, maxStage, x.stage === 'closed_won' ? '' : 'blue', x.n + ' · ' + money(x.v)); }).join('') : '<div class="v6-muted">No deals yet.</div>') + '</div>' +
      '<div class="v6-card"><div class="v6-card-title"><h3>Win rate</h3><small>All time</small></div>' + donut(winPct, 'WON') + '<div class="v6-legend mt-2"><span><i style="background:#0e8a5f"></i>Won ' + won.length + ' deals · ' + money(won.reduce(function (s, x) { return s + Number(x.deal_value || 0); }, 0)) + '</span><span><i style="background:#e05a4f"></i>Lost ' + lost.length + ' deals</span><span><i style="background:#3b82f6"></i>Open ' + openDeals.length + ' deals · ' + money(pipe) + '</span></div></div>' +
      '<div class="v6-card"><div class="v6-card-title"><h3>Rep performance</h3><small>Value</small></div>' + (repKeys.length ? repKeys.map(function (k) { return barLine(k, reps[k], maxRep, '', money(reps[k])); }).join('') : '<div class="v6-muted">No reps yet.</div>') + '<div class="d-flex justify-content-between mt-2 small border-top pt-2"><span class="v6-muted">Total pipeline</span><b>' + money(pipe) + '</b></div></div></div>' +
      tabs([{ key: 'all', label: 'All deals', click: 'v6CrmFilter(\'all\')' }, { key: 'mine', label: 'My deals', click: 'v6CrmFilter(\'mine\')' }, { key: 'followup', label: 'Follow-up due', click: 'v6CrmFilter(\'followup\')' }, { key: 'overdue', label: 'Overdue', click: 'v6CrmFilter(\'overdue\')' }], S.crmFilter) +
      '<div class="v6-card mb-2"><div class="v6-card-title"><h3>Deals pipeline</h3><small>' + rows.length + ' deal' + (rows.length === 1 ? '' : 's') + '</small></div><div class="v6-kanban">' + kanban + '</div></div>' +
      '<div class="v6-card mb-2"><div class="v6-table-wrap"><table class="v6-table"><thead><tr><th>Deal</th><th class="num">Value</th><th>Stage</th><th>Owner</th><th>Next</th><th></th></tr></thead><tbody>' + (dealRows || '<tr><td colspan="6">' + empty('No deals match this filter.') + '</td></tr>') + '</tbody></table></div></div>' +
      '<div class="v6-grid-2"><div class="v6-card"><div class="v6-card-title"><h3>Recent activity</h3><small>Live</small></div><div class="v6-rows">' + recent + '</div></div><div class="v6-card"><div class="v6-card-title"><h3>Tasks today</h3></div><div id="v6CrmTasks">' + tasksHtml + '</div></div></div>' +
      '<div class="v6-quote-admin" id="v6QuoteAdmin"></div>';
    setTimeout(function () { var qh = document.getElementById('v6QuoteAdmin'); if (qh && typeof window.svQuoteMountAdmin === 'function') window.svQuoteMountAdmin(qh); }, 0);
    api('/api/tasks').then(function (td) {
      var tasks = ((td && td.tasks) || []).slice(0, 5); var el = document.getElementById('v6CrmTasks'); if (!el) return;
      el.innerHTML = tasks.length ? '<div class="v6-rows">' + tasks.map(function (t) { return '<div class="v6-ws-item"><div class="m"><strong>' + esc(t.title) + '</strong><small>' + esc(t.emp_name || '') + ' · due ' + esc(t.due_date ? dayShort(t.due_date) : '—') + '</small></div>' + pill(t.status === 'completed' ? 'done' : (t.due_date && String(t.due_date).slice(0, 10) < today() ? 'urgent' : 'pending'), t.status === 'completed' ? 'DONE' : (t.due_date && String(t.due_date).slice(0, 10) < today() ? 'OVERDUE' : 'PENDING')) + '</div>'; }).join('') + '</div>' : '<div class="v6-muted">No tasks today.</div>';
    }).catch(function () { var el = document.getElementById('v6CrmTasks'); if (el) el.innerHTML = '<div class="v6-muted">Could not load tasks.</div>'; });
  }
  window.v6CrmFilter = function (f) { S.crmFilter = f; reload('crm'); };
  window.v6CrmSearch = function (q) { S.crmQ = q; renderCrm(document.getElementById('v6-crm')); };
  window.v6CrmMove = function (id) {
    var host = document.getElementById('v6-crm'); var deals = host && host._deals ? host._deals : [];
    openModal('Move deal to next stage',
      '<div class="v6-field"><label for="v6CrmStage">Stage</label><select id="v6CrmStage">' + CRM_STAGES.map(function (s) { return '<option value="' + s + '">' + esc(CRM_LABEL[s]) + '</option>'; }).join('') + '</select></div>' +
      '<div class="v6-field mt-2"><label for="v6CrmNote">Short note (required)</label><textarea id="v6CrmNote" rows="3" placeholder="Evidence or reason for this stage change"></textarea></div>',
      '<button type="button" class="v6-btn v6-btn-green" onclick="v6CrmSaveMove(' + Number(id) + ')"><i class="bi bi-check2"></i>Save stage</button><button type="button" class="v6-btn" onclick="v6CloseModal()">Cancel</button>');
  };
  window.v6CrmSaveMove = async function (id) {
    var stage = document.getElementById('v6CrmStage').value; var notes = (document.getElementById('v6CrmNote').value || '').trim();
    if (!notes) { toast('Enter a short note for this stage change', 'danger'); return; }
    try {
      await api('/api/crm/deals/' + id + '/stage', 'PUT', { stage: stage, notes: notes, loss_reason: stage === 'closed_lost' ? notes : undefined });
      toast('Stage updated', 'success'); window.v6CloseModal(); reload('crm'); if (typeof loadCrm === 'function') loadCrm();
    } catch (e) { toast((e && e.message) || 'Could not move deal', 'danger'); }
  };
  window.v6CrmNew = function () {
    openModal('New deal',
      '<div class="v6-form-grid">' + field('Opportunity title', 'v6dealTitle', 'text', '') + field('Customer ID', 'v6dealCustomer', 'number', '', 'min="1"') + field('Estimated value (₹)', 'v6dealValue', 'number', '0', 'min="0"') + field('Proposed kWp', 'v6dealKw', 'number', '', 'min="0.01" step="0.01"') + field('Next follow-up', 'v6dealFollow', 'date', '') + '</div><div class="v6-field mt-2"><label for="v6dealNotes">Notes</label><textarea id="v6dealNotes" rows="2"></textarea></div><p class="v6-muted mt-2">New deals start as Lead captured. Amounts are estimates, not received payments.</p>',
      '<button type="button" class="v6-btn v6-btn-green" onclick="v6CrmCreate()"><i class="bi bi-check2"></i>Create deal</button><button type="button" class="v6-btn" onclick="v6CloseModal()">Cancel</button>');
  };
  window.v6CrmCreate = async function () {
    var v = function (x) { return (document.getElementById(x) || {}).value || ''; };
    var payload = { title: v('v6dealTitle').trim(), customer_id: Number(v('v6dealCustomer')), deal_value: Number(v('v6dealValue') || 0), proposed_kw: Number(v('v6dealKw')), stage: 'lead_captured', next_followup_date: v('v6dealFollow') || null, notes: v('v6dealNotes').trim() || null };
    if (!payload.title || !payload.customer_id || !payload.proposed_kw) { toast('Enter title, customer ID and kWp', 'danger'); return; }
    try { await api('/api/crm/deals', 'POST', payload); toast('Deal created', 'success'); window.v6CloseModal(); reload('crm'); if (typeof loadCrm === 'function') loadCrm(); }
    catch (e) { toast((e && e.message) || 'Could not create deal', 'danger'); }
  };

  /* ---------------- Field Visits & Expenses ---------------- */
  async function renderFieldops(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/field/admin/visits'); var visits = (d && d.visits) || []; var sum = (d && d.summary) || {};
    var e = await api('/api/field/expenses'); var expenses = (e && e.expenses) || []; host._loaded = true;
    var isPetrol = function (x) { return /petrol|fuel|diesel/i.test((x.category || '') + ' ' + (x.description || '')); };
    var todayStr = today();
    var todays = visits.filter(function (v) { return String(v.scheduled_date || '').slice(0, 10) === todayStr; });
    var petrolToday = expenses.filter(function (x) { return isPetrol(x) && String(x.created_at || '').slice(0, 10) === todayStr; }).reduce(function (s, x) { return s + Number(x.amount || 0); }, 0);
    var pendingEx = expenses.filter(function (x) { return x.status === 'pending'; });
    var weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var now = new Date(); var monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    var weekTotals = weekDays.map(function (_, i) { var dt = new Date(monday); dt.setDate(monday.getDate() + i); var key = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'); return { label: weekDays[i], key: key, total: expenses.filter(function (x) { return String(x.created_at || '').slice(0, 10) === key; }).reduce(function (s, x) { return s + Number(x.amount || 0); }, 0) }; });
    var maxWeek = Math.max.apply(null, [1].concat(weekTotals.map(function (x) { return x.total; })));
    var totalDist = expenses.reduce(function (s, x) { return s + Number(x.distance_km || 0); }, 0);
    var petrolTotal = expenses.filter(isPetrol).reduce(function (s, x) { return s + Number(x.amount || 0); }, 0);
    var route = (todays.length ? todays : visits).slice(0, 4);
    var routeHtml = route.length ? route.map(function (v, i) {
      var addr = [v.booking_address, v.city].filter(Boolean).join(', ') || 'Ahmedabad';
      var st = v.status === 'completed' ? 'completed' : v.status === 'in_progress' ? 'approved' : 'pending';
      return '<div class="v6-tl-item"><div class="v6-tl-time">' + esc(v.scheduled_time || '—') + '</div><div class="v6-tl-pin">' + (i + 1) + '</div><div class="v6-tl-body"><strong>' + esc(v.visit_purpose || 'Site visit') + ' · ' + esc(v.customer_name || 'Customer') + '</strong><small>' + esc(addr) + (v.distance_km ? ' · ' + esc(v.distance_km) + ' km' : '') + ' · ' + esc(v.engineer_name || 'Engineer') + '</small></div><div class="v6-tl-side">' + pill(st, st === 'approved' ? 'ON THE WAY' : st === 'pending' ? (i === 0 ? 'ON THE WAY' : 'SCHEDULED') : 'DONE') + ' <a class="v6-btn v6-btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addr) + '"><i class="bi bi-geo-alt"></i>Open map</a></div></div>';
    }).join('') : empty('No visits scheduled.');
    var expRows = expenses.slice(0, 8).map(function (x) {
      var st = x.status === 'approved' ? 'completed' : x.status === 'rejected' ? 'rejected' : 'pending';
      var acts = x.status === 'pending' ? ' <button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6FieldExpense(' + Number(x.id) + ',\'approved\')">Approve</button><button type="button" class="v6-btn v6-btn-danger v6-btn-sm" onclick="v6FieldExpense(' + Number(x.id) + ',\'rejected\')">Reject</button>' : '';
      return '<tr><td><strong>' + esc(x.engineer_name || x.emp_name || 'Employee #' + x.emp_id) + '</strong>' + demo(x) + '</td><td>' + esc(x.category || 'Expense') + ' · ' + esc(x.description || '') + '</td><td class="num">' + (x.distance_km ? esc(x.distance_km) + ' km' : '—') + '</td><td class="num"><b>' + money(x.amount) + '</b></td><td>' + pill(st, st.toUpperCase()) + acts + '</td></tr>';
    }).join('');
    var pendingHtml = pendingEx.length ? '<div class="v6-rows">' + pendingEx.slice(0, 5).map(function (x) { return '<div class="v6-ws-item"><div class="m"><strong>' + esc(x.engineer_name || x.emp_name || 'Employee') + ' · ' + esc(x.category || 'Expense') + '</strong><small>' + esc(x.description || '') + ' · ' + esc(dayShort(x.created_at)) + '</small></div><span class="v6-rows" style="display:flex;gap:4px;align-items:center"><b>' + money(x.amount) + '</b><button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6FieldExpense(' + Number(x.id) + ',\'approved\')">Approve</button><button type="button" class="v6-btn v6-btn-sm" onclick="v6FieldExpense(' + Number(x.id) + ',\'rejected\')">Reject</button></span></div>'; }).join('') + '</div>' : '<div class="v6-muted">No expense claims wait for approval.</div>';
    host.innerHTML = head('Dispatch & field ops', 'bi-geo-alt-fill', 'Field Visits & Expenses', 'Today\'s route, site visits, distance and petrol spend for every engineer.', '<button type="button" class="v6-btn" onclick="v6FieldExport()"><i class="bi bi-download"></i>Export</button><a class="v6-btn v6-btn-gold" href="booking.html"><i class="bi bi-plus-lg"></i>Add visit</a>' + refresh('fieldops')) +
      '<div class="v6-kpis">' +
        '<div class="v6-kpi green"><div><div class="l">Visits today</div><div class="v">' + (sum.today_visits != null ? sum.today_visits : todays.length) + '</div><div class="s">Scheduled today</div></div><span class="ico"><i class="bi bi-geo-alt"></i></span></div>' +
        '<div class="v6-kpi blue"><div><div class="l">Completed audits</div><div class="v">' + (sum.completed_visits != null ? sum.completed_visits : visits.filter(function (v) { return v.status === 'completed'; }).length) + '</div><div class="s">All time</div></div><span class="ico"><i class="bi bi-clipboard2-check"></i></span></div>' +
        '<div class="v6-kpi gold"><div><div class="l">Delayed / pending</div><div class="v">' + (sum.delayed_visits != null ? sum.delayed_visits : 0) + '</div><div class="s">Past due date</div></div><span class="ico"><i class="bi bi-hourglass-split"></i></span></div>' +
        '<div class="v6-kpi purple"><div><div class="l">Total dispatches</div><div class="v">' + (sum.total_visits != null ? sum.total_visits : visits.length) + '</div><div class="s">All visits</div></div><span class="ico"><i class="bi bi-signpost-split"></i></span></div></div>' +
      '<div class="v6-grid"><div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><div><h3><i class="bi bi-geo-alt"></i> Today\'s route</h3><small>' + esc(route[0] && route[0].engineer_name ? route[0].engineer_name + ' · starts ' + (route[0].scheduled_time || 'today') : 'Today · ' + esc(dayShort(todayStr))) + '</small></div><small>' + esc(dayShort(todayStr)) + ' · ' + route.length + ' stops</small></div><div class="v6-timeline">' + routeHtml + '</div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><div><h3><i class="bi bi-receipt"></i> Expenses</h3><small>Real entries from engineers. Boss approves petrol to pay out.</small></div><small>' + esc(dayShort(todayStr)) + '</small></div><div class="v6-table-wrap"><table class="v6-table"><thead><tr><th>Engineer</th><th>Purpose</th><th class="num">Distance</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>' + (expRows || '<tr><td colspan="5">' + empty('No expense claims yet.') + '</td></tr>') + '</tbody></table></div></div></div>' +
        '<div class="v6-stack"><div class="v6-card v6-dark"><div class="v6-card-title"><div><strong>Today\'s petrol total</strong><div class="v6-muted" style="color:rgba(233,255,244,.7)">' + pendingEx.length + ' pending · ' + expenses.filter(function (x) { return x.status === 'approved'; }).length + ' approved</div></div><span class="v6-big-num" style="color:inherit">' + money(petrolToday || petrolTotal) + '</span></div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3><i class="bi bi-fuel-pump"></i> This week spend</h3></div>' + weekTotals.map(function (w) { return barLine(w.label, w.total, maxWeek, w.key === todayStr ? 'gold' : '', money(w.total)); }).join('') + '<div class="d-flex justify-content-between border-top mt-2 pt-2 small"><span class="v6-muted">Week total</span><b>' + money(weekTotals.reduce(function (s, x) { return s + x.total; }, 0)) + '</b></div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3><i class="bi bi-fuel-pump"></i> Petrol rate</h3></div><table class="v6-table"><tbody><tr><td>Petrol price</td><td class="num fw-bold">₹94.49 / litre</td></tr><tr><td>Avg distance</td><td class="num fw-bold">' + (expenses.length ? Math.round(totalDist / Math.max(1, expenses.length)) : 0) + ' km</td></tr><tr><td>Distance logged</td><td class="num fw-bold">' + Math.round(totalDist) + ' km</td></tr><tr><td>Petrol logged</td><td class="num fw-bold">' + money(petrolTotal) + '</td></tr></tbody></table><div class="v6-muted mt-2">Rates are a guide. Real amount always comes from saved expense entries.</div></div>' +
        '<div class="v6-card"><div class="v6-card-title"><h3><i class="bi bi-check2-circle"></i> Pending approval</h3><small>' + pendingEx.length + ' entries</small></div>' + pendingHtml + '</div></div></div>';
  }
  window.v6FieldExpense = async function (id, status) {
    var note = prompt('Record your expense review reason:'); if (!note || !note.trim()) return;
    try { await api('/api/field/admin/expenses/' + id, 'PUT', { status: status, review_notes: note.trim() }); toast('Expense ' + status, 'success'); reload('fieldops'); if (typeof loadFieldOps === 'function') loadFieldOps(); }
    catch (e) { toast((e && e.message) || 'Could not review expense', 'danger'); }
  };
  window.v6FieldExport = function () {
    var rows = (document.getElementById('v6-fieldops') || {})._expenses || [];
    toast('Expense table ready. Use the table below to review entries.', 'success');
  };

  /* ---------------- Field Engineers ---------------- */
  var ENG_TABS = [['overview', 'Overview'], ['visits', 'Visits'], ['expenses', 'Expenses'], ['attendance', 'Attendance'], ['salary', 'Salary'], ['documents', 'Documents']];
  async function renderEmployees(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/employees'); var emps = (d && d.employees) || []; host._loaded = true; host._emps = emps;
    if (S.engSel) {
      var emp = emps.find(function (e) { return Number(e.id) === Number(S.engSel); });
      if (!emp) { S.engSel = null; return renderEmployees(host); }
      var visits = [], expenses = [];
      try { var vd = await api('/api/field/admin/visits'); visits = (vd.visits || []).filter(function (v) { return v.engineer_name === emp.name; }); } catch (_) {}
      try { var ed = await api('/api/field/expenses'); expenses = (ed.expenses || []).filter(function (x) { return Number(x.emp_id) === Number(emp.id) || x.engineer_name === emp.name; }); } catch (_) {}
      var pane = '';
      if (S.engTab === 'overview') {
        pane = '<div class="v6-grid-2"><div class="v6-card"><div class="v6-card-title"><h4>Details</h4></div><table class="v6-table"><tbody><tr><td>Name</td><td class="fw-bold">' + esc(emp.name) + '</td></tr><tr><td>Designation</td><td class="fw-bold">' + esc(emp.designation || '—') + '</td></tr><tr><td>Department</td><td class="fw-bold">' + esc(emp.department || '—') + '</td></tr><tr><td>Phone</td><td class="fw-bold">' + esc(emp.phone || '—') + '</td></tr><tr><td>Email</td><td class="fw-bold">' + esc(emp.email || '—') + '</td></tr><tr><td>City hub</td><td class="fw-bold">' + esc(emp.city || '—') + '</td></tr><tr><td>Status</td><td>' + pill(emp.active ? 'active' : 'rejected', emp.active ? 'ACTIVE' : 'DEACTIVATED') + '</td></tr></tbody></table></div>' +
          '<div class="v6-card"><div class="v6-card-title"><h4>Work summary</h4></div><div class="v6-kpis" style="grid-template-columns:1fr 1fr"><div class="v6-kpi green"><div><div class="l">Visits</div><div class="v">' + visits.length + '</div></div></div><div class="v6-kpi gold"><div><div class="l">Expense claims</div><div class="v">' + expenses.length + '</div></div></div></div></div></div>';
      } else if (S.engTab === 'visits') {
        pane = visits.length ? '<div class="v6-rows">' + visits.slice(0, 20).map(function (v) { return '<div class="v6-row"><div class="v6-row-main"><strong>' + esc(v.visit_purpose || 'Visit #' + v.id) + ' · ' + esc(v.customer_name || '') + '</strong><div class="v6-row-meta"><span>' + esc(dayShort(v.scheduled_date)) + ' ' + esc(v.scheduled_time || '') + '</span><span>' + esc(v.booking_address || '') + '</span></div></div><div class="v6-row-side">' + pill(v.status || 'pending') + '</div></div>'; }).join('') + '</div>' : empty('No visits recorded for this engineer.');
      } else if (S.engTab === 'expenses') {
        pane = expenses.length ? '<div class="v6-table-wrap"><table class="v6-table"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th class="num">Distance</th><th class="num">Amount</th><th>Status</th></tr></thead><tbody>' + expenses.map(function (x) { return '<tr><td>' + esc(dayShort(x.created_at)) + '</td><td>' + esc(x.category || '') + '</td><td>' + esc(x.description || '') + '</td><td class="num">' + (x.distance_km ? esc(x.distance_km) + ' km' : '—') + '</td><td class="num"><b>' + money(x.amount) + '</b></td><td>' + pill(x.status === 'approved' ? 'completed' : x.status === 'rejected' ? 'rejected' : 'pending') + '</td></tr>'; }).join('') + '</tbody></table></div>' : empty('No expense claims from this engineer.');
      } else if (S.engTab === 'attendance') {
        var att = visits.slice(0, 20).map(function (v) { return '<tr><td>' + esc(dayShort(v.scheduled_date)) + '</td><td>' + esc(v.checkin_time || 'Not checked in') + '</td><td>' + esc(v.checkout_time || 'Not checked out') + '</td><td>' + pill(v.status || 'pending') + '</td></tr>'; }).join('');
        pane = att ? '<div class="v6-table-wrap"><table class="v6-table"><thead><tr><th>Visit date</th><th>Check-in</th><th>Check-out</th><th>Status</th></tr></thead><tbody>' + att + '</tbody></table></div>' : empty('No attendance records yet. Attendance is recorded from field visit check-in and check-out.');
      } else if (S.engTab === 'salary') {
        pane = '<div class="v6-card"><div class="v6-card-title"><h4>Salary</h4></div><table class="v6-table"><tbody><tr><td>Monthly compensation</td><td class="fw-bold">' + money(emp.salary) + '</td></tr><tr><td>Current month</td><td>' + (emp.sal_paid ? pill('completed', 'DISBURSED') : pill('pending', 'NOT PAID')) + '</td></tr></tbody></table>' + (!emp.sal_paid && BOSS() && typeof markPaid === 'function' ? '<div class="v6-actions-row"><button type="button" class="v6-btn v6-btn-green" onclick="markPaid(' + Number(emp.id) + ')">Mark disbursed</button></div>' : '') + '</div>';
      } else {
        var docs = visits.filter(function (v) { return v.status === 'report_submitted' || v.status === 'completed'; });
        pane = docs.length ? '<div class="v6-rows">' + docs.slice(0, 15).map(function (v) { return '<div class="v6-ws-item"><div class="m"><strong>Visit report #' + Number(v.id) + ' · ' + esc(v.customer_name || '') + '</strong><small>' + esc(dayShort(v.scheduled_date)) + ' · ' + esc(v.status) + '</small></div></div>'; }).join('') + '</div>' : empty('No visit reports or documents stored yet.');
      }
      host.innerHTML = head('Engineering staff', 'bi-people-fill', 'Field Engineers', 'Engineer cards open a full profile with visits, expenses, attendance, salary and documents.', '<button type="button" class="v6-btn" onclick="v6EngOpen(null)"><i class="bi bi-arrow-left"></i>All engineers</button>' + refresh('employees')) +
        '<div class="v6-card"><div class="v6-profile-hero" style="margin-bottom:12px"><span class="v6-profile-avatar">' + esc(initials(emp.name)) + '</span><div style="flex:1 1 220px"><h2>' + esc(emp.name) + '</h2><div class="hmeta"><span>' + esc(emp.designation || 'Engineer') + '</span><span>' + esc(emp.phone || '') + '</span><span>' + esc(emp.city || '') + '</span></div><div class="htags"><span>' + esc((emp.department || 'Field').toUpperCase()) + '</span><span>' + esc(emp.active ? 'ACTIVE' : 'INACTIVE') + '</span></div></div></div>' +
        tabs(ENG_TABS.map(function (t) { return { key: t[0], label: t[1], click: 'v6EngTab(\'' + t[0] + '\')' }; }), S.engTab) + '<div class="v6-tabpane active">' + pane + '</div></div>';
      return;
    }
    var cards = emps.length ? emps.map(function (e) {
      return '<button type="button" class="v6-eng-card" onclick="v6EngOpen(' + Number(e.id) + ')"><div class="v6-eng-head"><span class="v6-avatar" style="background:' + color(e.name) + '">' + esc(initials(e.name)) + '</span><span><span class="nm">' + esc(e.name) + '</span><span class="rl">' + esc(e.designation || 'Field engineer') + '</span></span>' + demo(e) + '</div><div class="v6-eng-rows"><span>Phone <b>' + esc(e.phone || '—') + '</b></span><span>City hub <b>' + esc(e.city || '—') + '</b></span><span>Salary <b>' + money(e.salary) + '/mo</b></span><span>Status <b>' + (e.sal_paid ? 'Disbursed' : 'Not paid') + '</b></span></div><div class="v6-actions-row">' + pill(e.active ? 'active' : 'rejected', e.active ? 'ACTIVE' : 'DEACTIVATED') + '<span class="v6-btn v6-btn-soft v6-btn-sm">Open profile &rarr;</span></div></button>';
    }).join('') : empty('No engineers registered.');
    host.innerHTML = head('Engineering staff', 'bi-people-fill', 'Field Engineers', 'Real staff records. Open a card to see the full engineer profile.', refresh('employees')) +
      '<div class="v6-strip"><div class="v6-strip-item"><span class="ico" style="background:var(--v6-green-bg);color:var(--v6-green)"><i class="bi bi-people"></i></span><div><div class="l">Total engineers</div><div class="v">' + emps.length + '</div></div></div>' +
      '<div class="v6-strip-item"><span class="ico" style="background:var(--v6-blue-bg);color:var(--v6-blue)"><i class="bi bi-person-check"></i></span><div><div class="l">Active</div><div class="v">' + emps.filter(function (e) { return e.active; }).length + '</div></div></div>' +
      '<div class="v6-strip-item"><span class="ico" style="background:var(--v6-gold-bg);color:var(--v6-gold)"><i class="bi bi-cash-stack"></i></span><div><div class="l">Monthly payroll</div><div class="v">' + money(emps.reduce(function (s, e) { return s + Number(e.salary || 0); }, 0)) + '</div></div></div>' +
      '<div class="v6-strip-item"><span class="ico" style="background:var(--v6-purple-bg);color:var(--v6-purple)"><i class="bi bi-check2-circle"></i></span><div><div class="l">Paid this cycle</div><div class="v">' + emps.filter(function (e) { return e.sal_paid; }).length + '</div></div></div></div>' +
      '<div class="v6-eng-grid">' + cards + '</div>';
  }
  window.v6EngOpen = function (id) { S.engSel = id; S.engTab = 'overview'; reload('employees'); };
  window.v6EngTab = function (t) { S.engTab = t; reload('employees'); };

  /* ---------------- Payroll & Salary ---------------- */
  async function renderSalary(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/employees'); var emps = (d && d.employees) || []; host._loaded = true;
    var total = emps.reduce(function (s, e) { return s + Number(e.salary || 0); }, 0);
    var paid = emps.filter(function (e) { return e.sal_paid; }); var due = emps.filter(function (e) { return !e.sal_paid; });
    var rows = emps.map(function (e) {
      return '<tr><td><strong>' + esc(e.name) + '</strong>' + demo(e) + '<div class="v6-muted">' + esc(e.designation || '') + '</div></td><td>' + esc(e.city || '—') + '</td><td class="num"><b>' + money(e.salary) + '</b></td><td>' + (e.sal_paid ? pill('completed', 'DISBURSED') : pill('pending', 'PENDING')) + '</td><td class="num">' + (e.sal_paid ? '<span class="v6-muted">Paid</span>' : (BOSS() ? '<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6MarkPaid(' + Number(e.id) + ')">Mark paid</button>' : '<span class="v6-muted">Restricted</span>')) + '</td></tr>';
    }).join('');
    host.innerHTML = head('Finance & payroll', 'bi-cash-stack', 'Payroll & Salary', 'Monthly engineering payroll, who is paid and who is still pending.', refresh('salary')) +
      hero(longDate(), money(total) + ' monthly engineering payroll across ' + emps.length + ' engineers.', due.length + ' salary payment' + (due.length === 1 ? '' : 's') + ' still pending this month.',
        [{ v: money(total), l: 'Payroll' }, { v: emps.length, l: 'Engineers' }, { v: paid.length, l: 'Paid' }, { v: due.length, l: 'Pending', gold: due.length > 0 }]) +
      '<div class="v6-card"><div class="v6-card-title"><div><h3>Salary register</h3><small>Real staff records.</small></div><span class="v6-tag">' + esc(new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })) + '</span></div>' +
      '<div class="v6-table-wrap"><table class="v6-table"><thead><tr><th>Engineer</th><th>City hub</th><th class="num">Monthly compensation</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5">' + empty('No employee payroll data.') + '</td></tr>') + '</tbody></table></div></div>';
  }
  window.v6MarkPaid = async function (id) {
    try { var d = await api('/api/employees/' + id + '/salary', 'PUT'); toast((d && d.message) || 'Salary marked as paid', 'success'); reload('salary'); if (typeof loadSalary === 'function') loadSalary(); }
    catch (e) { toast((e && e.message) || 'Could not update salary', 'danger'); }
  };

  /* ---------------- Operational Tasks ---------------- */
  async function renderTasks(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/tasks'); var tasks = (d && d.tasks) || [];
    var empList = [];
    if (BOSS()) { try { var ed = await api('/api/employees'); empList = (ed.employees || []).filter(function (e) { return e.active; }); } catch (_) {} }
    host._loaded = true; host._tasks = tasks;
    var todayStr = today();
    var counts = { all: tasks.length, pending: 0, in_progress: 0, completed: 0, overdue: 0 };
    tasks.forEach(function (t) { if (counts[t.status] != null) counts[t.status]++; if (t.status !== 'completed' && t.due_date && String(t.due_date).slice(0, 10) < todayStr) counts.overdue++; });
    var rows = tasks.filter(function (t) {
      if (S.taskFilter === 'overdue') { if (!(t.status !== 'completed' && t.due_date && String(t.due_date).slice(0, 10) < todayStr)) return false; }
      else if (S.taskFilter !== 'all' && t.status !== S.taskFilter) return false;
      if (S.taskQ && ((t.title || '') + ' ' + (t.emp_name || '')).toLowerCase().indexOf(S.taskQ.toLowerCase()) < 0) return false;
      return true;
    });
    var list = rows.length ? rows.map(function (t) {
      var overdue = t.status !== 'completed' && t.due_date && String(t.due_date).slice(0, 10) < todayStr;
      var st = t.status === 'completed' ? 'completed' : overdue ? 'urgent' : t.status === 'in_progress' ? 'approved' : 'pending';
      var acts = (t.status === 'pending' ? '<button type="button" class="v6-btn v6-btn-blue v6-btn-sm" onclick="v6TaskUpd(' + Number(t.id) + ',\'in_progress\')"><i class="bi bi-play"></i>Start</button>' : '') +
        (t.status !== 'completed' ? '<button type="button" class="v6-btn v6-btn-soft v6-btn-sm" onclick="v6TaskUpd(' + Number(t.id) + ',\'completed\')"><i class="bi bi-check2"></i>Mark done</button>' : '') +
        (BOSS() ? '<button type="button" class="v6-btn v6-btn-danger v6-btn-sm" onclick="v6TaskDel(' + Number(t.id) + ')" aria-label="Delete task"><i class="bi bi-trash"></i></button>' : '');
      return '<div class="v6-row st-' + st + '"><div class="v6-row-main"><strong>' + esc(t.title) + '</strong>' + demo(t) + ' ' + pill(t.status === 'completed' ? 'completed' : overdue ? 'urgent' : t.status === 'in_progress' ? 'approved' : 'pending', t.status === 'completed' ? 'COMPLETED' : overdue ? 'OVERDUE' : t.status === 'in_progress' ? 'IN PROGRESS' : 'PENDING') +
        (t.description ? '<div class="v6-row-note">' + esc(t.description) + '</div>' : '') + '<div class="v6-row-meta"><span><i class="bi bi-person-badge"></i> ' + esc(t.emp_name || 'Unassigned') + '</span><span><i class="bi bi-calendar2-event"></i> ' + (t.due_date ? esc(dayShort(t.due_date)) : 'No due date') + '</span>' + (overdue ? '<span style="color:var(--v6-red);font-weight:800">Overdue</span>' : '') + '</div></div><div class="v6-row-side">' + acts + '</div></div>';
    }).join('') : empty('No tasks match this filter.');
    var chips = [['all', 'All'], ['pending', 'Pending'], ['in_progress', 'In progress'], ['completed', 'Completed'], ['overdue', 'Overdue']].map(function (x) { return '<button type="button" class="v6-chip' + (S.taskFilter === x[0] ? ' active' : '') + '" onclick="v6TaskFilter(\'' + x[0] + '\')">' + x[1] + ' ' + counts[x[0]] + '</button>'; }).join('');
    var load = {}; tasks.forEach(function (t) { if (t.status !== 'completed') load[t.emp_name || 'Unassigned'] = (load[t.emp_name || 'Unassigned'] || 0) + 1; });
    var lk = Object.keys(load).sort(function (a, b) { return load[b] - load[a]; }).slice(0, 4); var maxL = Math.max.apply(null, [1].concat(lk.map(function (k) { return load[k]; })));
    var overdueList = tasks.filter(function (t) { return t.status !== 'completed' && t.due_date && String(t.due_date).slice(0, 10) < todayStr; });
    var overdueHtml = overdueList.length ? overdueList.slice(0, 2).map(function (t) { var days = Math.max(1, Math.floor((new Date(todayStr) - new Date(String(t.due_date).slice(0, 10))) / 86400000)); return '<div class="v6-note-box"><strong>Check ' + esc(t.title) + '</strong>Overdue by ' + days + ' day' + (days === 1 ? '' : 's') + '. Ask ' + esc(t.emp_name || 'the engineer') + ' to finish or update it.</div>'; }).join('') : '<div class="v6-muted">Nothing overdue. Good work.</div>';
    var assignForm = BOSS() ? '<div class="v6-card mb-2 boss-only" id="v6TaskForm"><div class="v6-card-title"><div><h3>Assign a task</h3><small>Boss only. The engineer sees this task in their own list.</small></div></div>' +
      '<div class="v6-form-grid"><div class="v6-field"><label for="v6TaskEmp">Employee</label><select id="v6TaskEmp"><option value="">Select employee...</option>' + empList.map(function (e) { return '<option value="' + Number(e.id) + '|' + esc(e.name) + '">' + esc(e.name) + '</option>'; }).join('') + '</select></div>' + field('Task title / objective', 'v6TaskTitle', 'text', '', 'placeholder="Check inverter earthing at Nikol site"') + field('Due date', 'v6TaskDue', 'date', '') + '</div>' +
      '<div class="v6-field mt-2"><label for="v6TaskDesc">Scope / instructions</label><input id="v6TaskDesc" type="text" placeholder="What to check, parts to carry, customer gate instructions..."/></div>' +
      '<div class="v6-actions-row"><button type="button" class="v6-btn v6-btn-green" onclick="v6TaskAssign()"><i class="bi bi-send"></i>Assign task</button><span class="v6-muted">The engineer gets it right away.</span></div></div>' : '';
    host.innerHTML = head('Action items', 'bi-list-task', 'Operational Tasks', 'Assign work to engineers, track what is pending, running and done. Boss sees all, staff sees own tasks.', refresh('tasks')) +
      '<div class="v6-grid-3 mb-2"><div class="v6-kpi gold"><div><div class="l">Pending</div><div class="v">' + counts.pending + '</div><div class="s">Not started yet</div></div><span class="ico"><i class="bi bi-hourglass"></i></span></div><div class="v6-kpi blue"><div><div class="l">In progress</div><div class="v">' + counts.in_progress + '</div><div class="s">Engineer working</div></div><span class="ico"><i class="bi bi-arrow-repeat"></i></span></div><div class="v6-kpi green"><div><div class="l">Done this month</div><div class="v">' + counts.completed + '</div><div class="s">Completed tasks</div></div><span class="ico"><i class="bi bi-check2-circle"></i></span></div></div>' +
      assignForm +
      '<div class="v6-grid"><div class="v6-card"><div class="v6-card-title"><div><h3>Task list</h3><small>Newest first. Real saved tasks.</small></div><label class="v6-search"><i class="bi bi-search"></i><input type="search" placeholder="Search task or engineer" value="' + esc(S.taskQ) + '" oninput="v6TaskSearch(this.value)"/></label></div>' +
      '<div class="v6-chips">' + chips + '</div><div class="v6-rows">' + list + '</div></div>' +
      '<div class="v6-stack"><div class="v6-card" style="border-left:4px solid var(--v6-red)"><div class="v6-card-title"><div><h3>Overdue</h3><small>Tasks past their due date.</small></div><span class="v6-pill p-urgent">' + counts.overdue + ' late</span></div>' + overdueHtml + '</div>' +
      '<div class="v6-card"><div class="v6-card-title"><h3>Workload by engineer</h3><small>Open tasks right now</small></div>' + (lk.length ? lk.map(function (k) { return barLine(k, load[k], maxL, '', String(load[k])); }).join('') : '<div class="v6-muted">No open tasks.</div>') + '</div>' +
      '<div class="v6-card"><div class="v6-card-title"><h3>Status meaning</h3></div><div class="v6-stack"><div class="v6-note-box"><strong>' + pill('pending') + ' assigned, not started</strong>Engineer has not started yet.</div><div class="v6-note-box"><strong>' + pill('approved') + ' engineer started it</strong>Work is in progress.</div><div class="v6-note-box"><strong>' + pill('completed') + ' done and closed</strong>Task finished.</div><div class="v6-note-box"><strong>' + pill('urgent') + ' due date passed</strong>Needs a reminder.</div></div></div></div></div>';
  }
  window.v6TaskFilter = function (f) { S.taskFilter = f; reload('tasks'); };
  window.v6TaskSearch = function (q) { S.taskQ = q; renderTasks(document.getElementById('v6-tasks')); };
  window.v6TaskAssign = async function () {
    var sel = document.getElementById('v6TaskEmp').value; var title = (document.getElementById('v6TaskTitle').value || '').trim();
    if (!sel || !title) { toast('Select employee and enter title', 'danger'); return; }
    var parts = sel.split('|');
    try {
      var d = await api('/api/tasks', 'POST', { emp_id: parts[0], emp_name: parts[1], title: title, description: (document.getElementById('v6TaskDesc').value || '').trim(), due_date: document.getElementById('v6TaskDue').value });
      toast((d && d.message) || 'Task assigned', 'success'); reload('tasks'); if (typeof loadTasks === 'function') loadTasks();
    } catch (e) { toast((e && e.message) || 'Failed to assign task', 'danger'); }
  };
  window.v6TaskUpd = async function (id, status) {
    try { var d = await api('/api/tasks/' + id, 'PUT', { status: status }); toast((d && d.message) || 'Task updated', 'success'); reload('tasks'); if (typeof loadTasks === 'function') loadTasks(); }
    catch (e) { toast((e && e.message) || 'Failed to update task', 'danger'); }
  };
  window.v6TaskDel = async function (id) {
    if (!confirm('Delete this task?')) return;
    try { var d = await api('/api/tasks/' + id, 'DELETE'); toast((d && d.message) || 'Task deleted', 'success'); reload('tasks'); if (typeof loadTasks === 'function') loadTasks(); }
    catch (e) { toast((e && e.message) || 'Failed to delete task', 'danger'); }
  };

  /* ---------------- My Work Entries ---------------- */
  var WORK_TYPES = [['site_visit', 'Site visit', 'bi-geo-alt', '#0e8a5f'], ['work_note', 'Work note', 'bi-journal-text', '#64748b'], ['booking', 'Booking', 'bi-calendar-check', '#2563eb'], ['customer', 'Customer', 'bi-person', '#6d28d9'], ['payment', 'Payment', 'bi-currency-rupee', '#0f766e'], ['petrol', 'Petrol', 'bi-fuel-pump', '#b45309']];
  async function renderWork(host) {
    if (!host._loaded) loading(host);
    var d = await api('/api/work'); var entries = (d && d.entries) || []; var emps = (d && d.employees) || []; host._loaded = true;
    var month = today().slice(0, 7);
    var mEntries = entries.filter(function (e) { return String(e.work_date || e.created_at || '').slice(0, 7) === month; });
    var payments = mEntries.filter(function (e) { return e.entry_type === 'payment'; }).reduce(function (s, e) { return s + Number(e.amount || 0); }, 0);
    var dist = mEntries.filter(function (e) { return e.entry_type === 'petrol' || e.entry_type === 'site_visit'; }).reduce(function (s, e) { return s + Number(e.distance_km || 0); }, 0);
    var byType = {}; mEntries.forEach(function (e) { byType[e.entry_type] = (byType[e.entry_type] || 0) + 1; });
    var maxType = Math.max.apply(null, [1].concat(Object.keys(byType).map(function (k) { return byType[k]; })));
    var rows = entries.slice(0, 20).map(function (e) {
      var t = WORK_TYPES.find(function (x) { return x[0] === e.entry_type; }) || ['work_note', e.entry_type || 'Entry', 'bi-journal-text', '#64748b'];
      var amt = [e.amount != null ? money(e.amount) : '', e.distance_km != null ? Number(e.distance_km) + ' km' : ''].filter(Boolean).join(' / ') || '—';
      return '<tr><td class="text-nowrap"><b>' + esc(dayShort(e.work_date || e.created_at)) + '</b></td><td>' + pill(e.entry_type, t[1].toUpperCase()) + '</td><td><strong>' + esc(e.title || '') + '</strong>' + demo(e) + (e.description ? '<div class="v6-muted">' + esc(e.description) + '</div>' : '') + '</td><td>' + esc(e.customer_name || '—') + (e.customer_phone ? '<div class="v6-muted">' + esc(e.customer_phone) + '</div>' : '') + (e.employee_name ? '<div class="v6-muted">' + esc(e.employee_name) + '</div>' : '') + '</td><td class="num"><b>' + esc(amt) + '</b></td></tr>';
    }).join('');
    var empOptions = BOSS() ? '<div class="v6-field"><label for="v6WorkEmp">Employee (boss only)</label><select id="v6WorkEmp"><option value="">Select employee...</option>' + emps.filter(function (e) { return e.active; }).map(function (e) { return '<option value="' + Number(e.id) + '">' + esc(e.name) + ' · ' + esc(e.designation || 'Staff') + '</option>'; }).join('') + '</select></div>' : '';
    var typeChips = WORK_TYPES.map(function (t) { return '<button type="button" class="v6-chip' + (S.workType === t[0] ? ' active' : '') + '" data-wtype="' + t[0] + '" onclick="v6WorkPick(\'' + t[0] + '\')"><i class="bi ' + t[2] + '"></i> ' + t[1] + '</button>'; }).join('');
    host.innerHTML = head('Employee work log', 'bi-journal-text', 'My Work Entries', 'Site visits, notes, bookings, payments and petrol in one place. Staff see their own entries, boss sees all.', refresh('work')) +
      '<div class="v6-kpis"><div class="v6-kpi green"><div><div class="l">Entries</div><div class="v">' + mEntries.length + '</div><div class="s">This month</div></div><span class="ico"><i class="bi bi-journal-text"></i></span></div>' +
      '<div class="v6-kpi blue"><div><div class="l">Site visits</div><div class="v">' + (byType.site_visit || 0) + '</div><div class="s">This month</div></div><span class="ico"><i class="bi bi-geo-alt"></i></span></div>' +
      '<div class="v6-kpi gold"><div><div class="l">Payments logged</div><div class="v">' + money(payments) + '</div><div class="s">This month</div></div><span class="ico"><i class="bi bi-currency-rupee"></i></span></div>' +
      '<div class="v6-kpi purple"><div><div class="l">Distance</div><div class="v">' + Math.round(dist) + ' km</div><div class="s">This month</div></div><span class="ico"><i class="bi bi-signpost"></i></span></div></div>' +
      '<div class="v6-grid"><div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><div><h3>Add work entry</h3><small>Pick a type first. The form shows only the fields that type needs.</small></div></div>' +
      '<div class="v6-chips">' + typeChips + '</div><div class="v6-form-grid">' + empOptions +
      '<div class="v6-field" id="v6WorkTitleWrap"><label for="v6WorkTitle" id="v6WorkTitleLbl">Title / work summary</label><input id="v6WorkTitle" type="text" maxlength="200" placeholder="Site survey at Nikol, 3 kW rooftop"/></div>' +
      '<div class="v6-field" id="v6WorkCustomerWrap"><label for="v6WorkCustomer">Customer name</label><input id="v6WorkCustomer" type="text" maxlength="150" placeholder="Optional"/></div>' +
      '<div class="v6-field" id="v6WorkPhoneWrap"><label for="v6WorkPhone">Customer mobile</label><input id="v6WorkPhone" type="tel" maxlength="10" inputmode="numeric" placeholder="10-digit"/></div>' +
      '<div class="v6-field"><label for="v6WorkDate">Date</label><input id="v6WorkDate" type="date" value="' + esc(today()) + '"/></div>' +
      '<div class="v6-field" id="v6WorkDistWrap"><label for="v6WorkDistance">Distance (km)</label><input id="v6WorkDistance" type="number" min="0" step="0.01" value="0.00"/></div>' +
      '<div class="v6-field" id="v6WorkAmtWrap"><label for="v6WorkAmount">Amount (₹)</label><input id="v6WorkAmount" type="number" min="0.01" step="0.01" placeholder="Not needed"/></div></div>' +
      '<div class="v6-field mt-2"><label for="v6WorkDesc">Details / notes</label><input id="v6WorkDesc" type="text" maxlength="5000" placeholder="Work done, vehicle, odometer..."/></div>' +
      '<div class="v6-actions-row"><button type="button" class="v6-btn v6-btn-green" onclick="v6WorkSubmit()"><i class="bi bi-check2"></i>Save entry</button><span id="v6WorkAlert" class="v6-muted"></span></div></div>' +
      '<div class="v6-card"><div class="v6-card-title"><div><h3>Work entries</h3><small>Real saved entries. Newest first.</small></div><small>Showing 1 to ' + Math.min(20, entries.length) + ' of ' + entries.length + '</small></div>' +
      '<div class="v6-table-wrap"><table class="v6-table"><thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Customer</th><th class="num">Amount / km</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5">' + empty('No work entries yet. Add the first entry above.') + '</td></tr>') + '</tbody></table></div></div></div>' +
      '<div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><div><h3>This month</h3><small>Count by type, from your saved entries.</small></div></div>' +
      (Object.keys(byType).length ? Object.keys(byType).map(function (k) { var t = WORK_TYPES.find(function (x) { return x[0] === k; }); return barLine(t ? t[1] : k, byType[k], maxType, '', String(byType[k])); }).join('') : '<div class="v6-muted">No entries this month.</div>') + '</div>' +
      '<div class="v6-card"><div class="v6-card-title"><h3>Type needs</h3></div><div class="v6-stack"><div class="v6-note-box"><strong>Site visit</strong>title, date, km, customer</div><div class="v6-note-box"><strong>Work note</strong>title, details</div><div class="v6-note-box"><strong>Booking</strong>customer, mobile, amount</div><div class="v6-note-box"><strong>Customer</strong>customer, mobile</div><div class="v6-note-box"><strong>Payment</strong>customer, mobile, amount</div><div class="v6-note-box"><strong>Petrol</strong>km, details</div></div></div>' +
      '<div class="v6-card v6-dark"><strong>Tip</strong><div class="v6-muted" style="color:rgba(233,255,244,.75)">Add a petrol entry after each site visit. The km then shows in Field Visits &amp; Expenses for the daily petrol amount.</div></div></div></div>';
    window.v6WorkSyncForm && window.v6WorkSyncForm();
  }
  window.v6WorkPick = function (t) {
    S.workType = t; var host = document.getElementById('v6-work'); if (!host) return;
    host.querySelectorAll('[data-wtype]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-wtype') === t); });
    var lbl = document.getElementById('v6WorkTitleLbl'); if (lbl) lbl.textContent = t === 'work_note' ? 'Work note' : t === 'booking' ? 'Booking summary' : t === 'customer' ? 'Customer name' : t === 'payment' ? 'Payment reference' : t === 'petrol' ? 'Vehicle / fuel note' : 'Title / work summary';
    var place = { site_visit: 'Site survey at Nikol, 3 kW rooftop', work_note: 'Called customer, inverter check', booking: 'Booking confirmed', customer: 'New customer added', payment: 'Advance received, UPI ref', petrol: 'Bike fuel, odometer' }[t] || '';
    var inp = document.getElementById('v6WorkTitle'); if (inp) inp.placeholder = place;
  };
  window.v6WorkSubmit = async function () {
    var v = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; };
    var alertEl = document.getElementById('v6WorkAlert');
    var payload = { entry_type: S.workType, work_date: v('v6WorkDate') || today(), title: v('v6WorkTitle'), customer_name: v('v6WorkCustomer'), customer_phone: v('v6WorkPhone'), description: v('v6WorkDesc') };
    if (BOSS()) { if (!v('v6WorkEmp')) { if (alertEl) alertEl.textContent = 'Choose an employee first.'; return; } payload.emp_id = Number(v('v6WorkEmp')); }
    if (v('v6WorkAmount')) payload.amount = Number(v('v6WorkAmount'));
    if (v('v6WorkDistance')) payload.distance_km = Number(v('v6WorkDistance'));
    if (!payload.title) { if (alertEl) alertEl.textContent = 'Enter a title or work summary.'; return; }
    if (alertEl) alertEl.textContent = 'Saving...';
    try {
      var d = await api('/api/work', 'POST', payload);
      toast((d && d.message) || 'Work entry saved', 'success'); if (alertEl) alertEl.textContent = (d && d.message) || 'Saved';
      reload('work'); if (typeof loadWorkEntries === 'function') loadWorkEntries();
    } catch (e) { if (alertEl) alertEl.textContent = (e && e.message) || 'Could not save work entry'; toast((e && e.message) || 'Could not save work entry', 'danger'); }
  };

  /* ---------------- Solar Telemetry ---------------- */
  async function renderSolar(host) {
    if (!host._loaded) loading(host);
    if (S.solarSel) return renderSolarReading(host);
    var d = await api('/api/solar/customers'); var plants = (d && d.customers) || []; host._loaded = true;
    var alerts = []; try { var ad = await api('/api/solar/alerts'); alerts = (ad && ad.alerts) || []; } catch (_) {}
    var activeAlerts = alerts.filter(function (a) { return ['open', 'notified', 'service_booked'].includes(a.status); });
    var totalCap = plants.reduce(function (s, p) { return s + Number(p.capacity_kw || 0); }, 0);
    var cards = plants.length ? plants.map(function (p) {
      var al = activeAlerts.find(function (a) { return Number(a.customer_id) === Number(p.customer_id); });
      return '<button type="button" class="v6-plant" onclick="v6SolarPlant(' + Number(p.customer_id) + ')"><div class="nm"><i class="bi bi-sun-fill" style="color:var(--v6-gold)"></i>' + esc(p.customer_name || 'Customer') + demo(p) + '</div><div class="v6-muted">' + esc(p.customer_phone || '') + ' · ' + Number(p.capacity_kw || 0).toFixed(1) + ' kW</div><div class="v6-actions-row">' + (al ? pill('urgent', Number(al.performance_pct || 0).toFixed(0) + '% OF EXPECTED') : pill('active', 'NORMAL')) + '<span class="v6-btn v6-btn-soft v6-btn-sm">Open readings &rarr;</span></div></button>';
    }).join('') : empty('No solar systems registered yet.');
    host.innerHTML = head('IoT monitoring', 'bi-broadcast-pin', 'Solar Telemetry', 'Live plants and customers. Click a plant to open its readings page.', refresh('solar')) +
      hero(longDate(), plants.length + ' solar plants monitored across ' + totalCap.toFixed(1) + ' kW.', activeAlerts.length + ' plant' + (activeAlerts.length === 1 ? '' : 's') + ' below expected performance. Open the readings to check the cause.',
        [{ v: plants.length, l: 'Plants' }, { v: totalCap.toFixed(1), l: 'Total kW', gold: true }, { v: activeAlerts.length, l: 'Alerts' }, { v: 'Live', l: 'Data' }]) +
      '<div class="v6-grid"><div class="v6-card"><div class="v6-card-title"><div><h3>Plants &amp; customers</h3><small>Tap a card to open its readings page.</small></div></div><div class="v6-plant-grid">' + cards + '</div></div>' +
      '<div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><h3>Performance alerts</h3><small>' + activeAlerts.length + ' open</small></div>' + (activeAlerts.length ? '<div class="v6-rows">' + activeAlerts.slice(0, 6).map(function (a) { return '<div class="v6-ws-item"><div class="m"><strong>' + esc(a.customer_name || 'Customer') + '</strong><small>' + Number(a.performance_pct || 0).toFixed(0) + '% of expected · ' + esc(dayShort(a.created_at)) + '</small></div>' + pill('urgent', String(a.status || '').replace(/_/g, ' ').toUpperCase()) + '</div>'; }).join('') + '</div>' : '<div class="v6-muted">No open alerts. All plants run normally.</div>') + '</div>' +
      '<div class="v6-card"><div class="v6-card-title"><h3>How telemetry works</h3></div><div class="v6-muted">Each plant sends daily readings. If a plant runs under 70% for a day, the system opens a service ticket by itself with an AUTO tag. Open a plant to see its readings, saving and health.</div></div></div></div>';
    host._loaded = true;
  }
  async function renderSolarReading(host) {
    var id = S.solarSel; host.innerHTML = '<div class="v6-card"><div class="v6-muted"><span class="spinner-border spinner-border-sm me-2"></span>Loading readings…</div></div>';
    var d = await api('/api/solar/customers/' + id);
    var s = (d && d.system) || {}, sum = (d && d.summary) || {}, p = (d && d.period) || {}, cust = (d && d.customer) || {}, readings = (d && d.readings) || [], alerts = (d && d.alerts) || [], maintenance = (d && d.maintenance) || [];
    var perf = d && d.performancePct != null ? Number(d.performancePct) : null;
    var perfLabel = perf == null ? 'No data' : perf >= 90 ? 'Optimal' : perf >= 80 ? 'Fair' : 'Low';
    var readingCards = readings.slice(0, 6).map(function (r) {
      var pf = r.performance_pct != null ? Number(r.performance_pct) : null;
      return '<div class="v6-row"><div class="v6-row-main"><strong>' + esc(day(r.reading_date || r.created_at)) + '</strong><div class="v6-row-meta"><span>Produced ' + esc(r.units_produced != null ? Number(r.units_produced).toFixed(1) : (r.generation_kwh != null ? r.generation_kwh : '—')) + '</span><span>Consumed ' + esc(r.units_consumed != null ? Number(r.units_consumed).toFixed(1) : '—') + '</span></div></div><div class="v6-row-side">' + pill(pf == null ? 'pending' : pf >= 90 ? 'completed' : pf >= 80 ? 'approved' : 'urgent', pf == null ? 'NO DATA' : pf.toFixed(0) + '% ' + (pf >= 90 ? 'OPTIMAL' : pf >= 80 ? 'FAIR' : 'LOW')) + '</div></div>';
    }).join('');
    host.innerHTML = head('Solar telemetry', 'bi-sun-fill', cust.name ? esc(cust.name) + ' — Readings' : 'Customer Readings', esc([s.device_id || '', s.system_type || 'Rooftop system', (s.capacity_kw || 0) + ' kW'].filter(Boolean).join(' · ')), '<button type="button" class="v6-btn" onclick="v6SolarBack()"><i class="bi bi-arrow-left"></i>All plants</button>' + refresh('solar')) +
      hero(longDate(), 'System health: ' + (perf != null ? perf.toFixed(0) + '% ' : '') + perfLabel + (cust.name ? ' — ' + esc(cust.name) : ''), 'Readings, savings and service history for this plant. Click All plants to go back.', [{ v: (s.capacity_kw || 0) + ' kW', l: 'Size' }, { v: perf != null ? perf.toFixed(0) + '%' : '—', l: 'Health', gold: true }, { v: sum.periodProd != null ? Number(sum.periodProd).toFixed(0) : '—', l: 'Units' }, { v: sum.savingPeriod != null ? money(sum.savingPeriod) : '—', l: 'Saving' }]) +
      '<div class="v6-reading-grid"><div class="v6-kpi green"><div><div class="l">Produced this period</div><div class="v">' + (sum.periodProd != null ? Number(sum.periodProd).toFixed(1) : '—') + ' kWh</div></div><span class="ico"><i class="bi bi-lightning-charge"></i></span></div><div class="v6-kpi blue"><div><div class="l">Consumed</div><div class="v">' + (sum.periodCons != null ? Number(sum.periodCons).toFixed(1) : '—') + ' kWh</div></div><span class="ico"><i class="bi bi-plug"></i></span></div><div class="v6-kpi gold"><div><div class="l">Saving</div><div class="v">' + (sum.savingPeriod != null ? money(sum.savingPeriod) : '—') + '</div></div><span class="ico"><i class="bi bi-cash-coin"></i></span></div><div class="v6-kpi purple"><div><div class="l">Send to grid</div><div class="v">' + (p.unitsToGrid != null ? Number(p.unitsToGrid).toFixed(1) : '—') + ' kWh</div></div><span class="ico"><i class="bi bi-transmission-tower"></i></span></div></div>' +
      '<div class="v6-grid"><div class="v6-card"><div class="v6-card-title"><div><h3>Recent readings</h3><small>Latest first</small></div><small>' + readings.length + ' total</small></div><div class="v6-rows">' + (readingCards || empty('No readings recorded for this plant yet.')) + '</div></div>' +
      '<div class="v6-stack"><div class="v6-card"><div class="v6-card-title"><h3>Plant details</h3></div><table class="v6-table"><tbody><tr><td>Customer</td><td class="fw-bold">' + esc(cust.name || '—') + '</td></tr><tr><td>Phone</td><td class="fw-bold">' + esc(cust.phone || '—') + '</td></tr><tr><td>Device ID</td><td class="fw-bold">' + esc(s.device_id || '—') + '</td></tr><tr><td>Capacity</td><td class="fw-bold">' + (s.capacity_kw || 0) + ' kW</td></tr><tr><td>Status</td><td>' + pill(perf != null && perf < 80 ? 'urgent' : 'active', perfLabel.toUpperCase()) + '</td></tr></tbody></table></div>' +
      '<div class="v6-card"><div class="v6-card-title"><h3>Service history</h3><small>' + (alerts.length + maintenance.length) + ' items</small></div>' + (alerts.length || maintenance.length ? '<div class="v6-rows">' + alerts.slice(0, 3).map(function (a) { return '<div class="v6-ws-item"><div class="m"><strong>Alert: ' + Number(a.performance_pct || 0).toFixed(0) + '% of expected</strong><small>' + esc(dayShort(a.created_at)) + '</small></div>' + pill(a.status || 'open') + '</div>'; }).join('') + maintenance.slice(0, 3).map(function (mt) { return '<div class="v6-ws-item"><div class="m"><strong>' + esc(mt.type || 'Service') + '</strong><small>' + esc(dayShort(mt.created_at)) + '</small></div>' + pill(mt.status || 'pending') + '</div>'; }).join('') + '</div>' : '<div class="v6-muted">No alerts or service tickets for this plant.</div>') + '</div></div></div>';
  }
  window.v6SolarPlant = function (id) { S.solarSel = id; reload('solar'); };
  window.v6SolarBack = function () { S.solarSel = null; reload('solar'); };

  /* ---------------- Router / mount ---------------- */
  var RENDERERS = { bookings: renderBookings, support: renderSupport, svcreq: renderSvc, leads: renderLeads, customers: renderCustomers, crm: renderCrm, fieldops: renderFieldops, employees: renderEmployees, salary: renderSalary, tasks: renderTasks, work: renderWork, solar: renderSolar };
  function reload(sec) {
    var el = document.getElementById('sec-' + sec); if (!el) return;
    var host = el.querySelector('.v6-page'); if (!host) { activate(sec); return; }
    host._loaded = false;
    activate(sec);
  }
  window.v6Reload = reload;
  function activate(sec) {
    var r = RENDERERS[sec]; if (!r) return;
    var el = document.getElementById('sec-' + sec); if (!el) return;
    el.classList.add('v6-on');
    var host = el.querySelector('.v6-page');
    if (!host) { host = document.createElement('div'); host.className = 'v6-page'; host.id = 'v6-' + sec; el.prepend(host); }
    if (host._busy) return; host._busy = true;
    Promise.resolve().then(function () { return r(host); }).catch(function (e) { fail(host, e); }).then(function () { host._busy = false; });
  }
  function boot() {
    if (typeof window.api !== 'function') return;
    var orig = window.showSec;
    if (typeof orig === 'function' && !orig.__v6) {
      var wrapped = function (name, el, opts) {
        if (name === 'profiles') name = 'customers';
        var r = orig.call(this, name, el, opts);
        setTimeout(function () { if (RENDERERS[name]) activate(name); }, 30);
        return r;
      };
      wrapped.__v6 = true; window.showSec = wrapped;
    }
    var initial = (location.hash.match(/^#sec-([a-z]+)/) || [])[1];
    if (initial === 'profiles') initial = 'customers';
    if (initial && RENDERERS[initial]) setTimeout(function () { activate(initial); }, 60);
    var active = document.querySelector('.admin-section.active');
    if (active && active.id && RENDERERS[active.id.replace('sec-', '')]) activate(active.id.replace('sec-', ''));
    document.addEventListener('click', function (e) {
      var link = e.target.closest && e.target.closest('.admin-sidebar [data-sec="profiles"], .admin-sidebar [data-sec="customers"]');
      if (link) setTimeout(function () { activate('customers'); }, 60);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', function () { setTimeout(boot, 80); });
})();
