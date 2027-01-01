/* SuryaVayu Energy OS — employee workspace designs (v6). Each of the 9 roles has its own look, light + dark. */
(function () {
  'use strict';
  var main = document.querySelector('.sv-workspace-main');
  if (!main) return;
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]); }); };
  var money = function (n) { var v = Number(n); return isFinite(v) ? '₹' + Math.round(v).toLocaleString('en-IN') : '₹0'; };
  var pill = function (s, t) { var k = String(s || '').toLowerCase().replace(/[^a-z_]/g, ''); return '<span class="v6-pill p-' + k + '">' + esc(t || String(s || '').replace(/_/g, ' ').toUpperCase()) + '</span>'; };
  var dayS = function (v) { if (!v) return '—'; var d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }); };
  function toast(m, t) { if (typeof window.showToast === 'function') window.showToast(m, t || 'success'); }
  var LOOKS = {
    field_engineer: ['field', 'Field operations', 'My field work today', 'Your visits, distance and petrol for today.'],
    sales_executive: ['sales', 'Sales desk', 'My sales day', 'Leads, follow-ups, bookings and target.'],
    service_technician: ['technician', 'Service desk', 'My service queue', 'Tickets, visits and device alerts for today.'],
    operations_manager: ['operations', 'Operations board', 'Operations work board', 'Today\'s work, tasks and staff updates.'],
    accountant: ['accounting', 'Finance desk', 'Accounts & finance', 'Payments, money in and money out.'],
    subsidy_officer: ['subsidy', 'Subsidy desk', 'Subsidy files', 'Files, next steps and papers to check.'],
    hr: ['hr', 'People desk', 'HR & staff', 'People, attendance and staff updates.'],
    solar_monitor: ['monitor', 'Monitor desk', 'Plant monitor', 'Alerts, offline devices and open tickets.'],
    general_employee: ['general', 'My workspace', 'My work today', 'Your own work entries, tasks and updates.']
  };
  var host = document.createElement('section');
  host.id = 'v6Workspace';
  host.className = 'v6-ws';
  var top = main.querySelector('.sv-workspace-top');
  if (top && top.nextSibling) main.insertBefore(host, top.nextSibling); else main.prepend(host);
  document.body.classList.add('v6-ws-page');

  function stat(l, v, s) { return '<div class="v6-ws-stat"><div class="l">' + esc(l) + '</div><div class="v">' + esc(v) + '</div>' + (s ? '<div class="s">' + esc(s) + '</div>' : '') + '</div>'; }
  function card(t, body, right) { return '<div class="v6-card"><div class="v6-card-title"><h3>' + esc(t) + '</h3>' + (right || '') + '</div>' + body + '</div>'; }
  function empty(t) { return '<div class="v6-empty">' + esc(t) + '</div>'; }
  function item(title, sub, meta) { return '<div class="v6-ws-item"><div class="m"><strong>' + title + '</strong>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (meta || '') + '</div>'; }

  async function load() {
    host.innerHTML = '<div class="v6-card"><div class="v6-muted"><span class="spinner-border spinner-border-sm me-2"></span>Loading your workspace…</div></div>';
    var d;
    try { d = await api('/api/platform/workspace'); } catch (e) { host.innerHTML = '<div class="v6-card"><div class="alert alert-danger mb-0">' + esc((e && e.message) || 'Could not load your workspace') + '</div></div>'; return; }
    var role = d.role || 'general_employee';
    if (role === 'employee' || role === 'boss') role = document.body.classList.contains('sv-role-field') ? 'field_engineer' : role === 'boss' ? 'operations_manager' : 'general_employee';
    var look = LOOKS[role] || LOOKS.general_employee;
    var s = d.stats || {};
    host.className = 'v6-ws v6-ws-look-' + look[0];
    var who = d.employee && d.employee.name ? esc(d.employee.name) : '';
    var hero = function (title, sub, badge) {
      return '<div class="v6-ws-hero"><div><span class="v6-ws-badge"><i class="bi bi-person-workspace"></i>' + esc(badge || look[1]) + '</span><h2>' + esc(title || look[2]) + '</h2><p>' + esc(sub || look[3]) + '</p></div><div class="d-flex align-items-center gap-2 flex-wrap">' + (who ? '<span class="who"><i class="bi bi-person-badge"></i> ' + who + '</span>' : '') + '<button type="button" class="v6-btn" onclick="v6WsReload()" style="background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.26);color:#fff"><i class="bi bi-arrow-clockwise"></i>Refresh</button></div></div>';
    };
    var html = '';
    if (look[0] === 'field') {
      var visits = d.todayVisits || [];
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('Today site visits', s.todayVisits != null ? s.todayVisits : visits.length, 'Assigned to me') + stat('Distance today', (s.distanceToday || 0) + ' km', 'Auto from visits') + stat('Petrol today', money(s.petrolToday), 'Auto at ₹15/km') + stat('Month visits', s.monthVisits != null ? s.monthVisits : 0, 'This month') + '</div>';
      var vHtml = visits.length ? visits.map(function (v) {
        var addr = [v.address, v.city].filter(Boolean).join(', ') || 'Ahmedabad';
        return item(esc(v.customer_name || 'Customer'), esc(addr) + ' · ' + esc(v.scheduled_time || 'Time TBD') + ' · ' + Number(v.distance_km || 0) + ' km · petrol ' + money(Number(v.distance_km || 0) * 15), '<a class="v6-btn v6-btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addr) + '"><i class="bi bi-geo-alt"></i>Map</a><button type="button" class="v6-btn v6-btn-green v6-btn-sm" onclick="v6WsVisitDone(' + Number(v.id) + ',this)">Done</button>');
      }).join('') : empty('No site visits scheduled for today.');
      var exps = (d.expenses || []).filter(function (e) { return d.today && String(e.created_at || '').slice(0, 10) === d.today; });
      var expHtml = (exps.length ? exps.map(function (e) { return item(esc(e.description || e.category || 'Expense'), esc(e.category || ''), '<b>' + money(e.amount) + '</b>'); }).join('') : empty('No other bills added today.')) + '<div class="d-flex justify-content-between border-top mt-2 pt-2 small"><span class="v6-muted">Petrol auto (' + (s.distanceToday || 0) + ' km × ₹15)</span><b>' + money(s.petrolToday) + '</b></div><div class="d-flex justify-content-between small"><span class="v6-muted">Total expenses today</span><b>' + money(s.expensesToday) + '</b></div><div class="v6-actions-row"><a class="v6-btn v6-btn-sm" href="field.html#tab-expenses">Add bill photo</a><button type="button" class="v6-btn v6-btn-green v6-btn-sm" onclick="v6WsNote(\'Daily field update\')">Send daily update</button></div>';
      html += '<div class="v6-ws-grid">' + card('My visits today', '<div class="v6-ws-list">' + vHtml + '</div>', '<a class="v6-btn v6-btn-soft v6-btn-sm" href="booking.html">+ Add visit</a>') + card('My expenses today', expHtml) + '</div>';
    } else if (look[0] === 'sales') {
      var leads = d.leads || [];
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('New leads today', s.newLeadsToday || 0) + stat('Follow-ups today', s.followupsToday || 0) + stat('Bookings done', s.bookingsDoneToday || 0) + stat('Target', (s.targetPct || 0) + '%', (s.bookingsDoneToday || 0) + ' of ' + (s.target || 8) + ' bookings') + '</div>';
      var leadHtml = leads.length ? leads.slice(0, 10).map(function (l) { return item(esc(l.name) + (Number(l.is_demo) ? ' <span class="v6-tag demo">Demo</span>' : ''), esc(l.phone || '') + ' · ' + esc(l.city || l.state || 'Gujarat'), pill(l.status || 'new')); }).join('') : empty('No leads assigned today.');
      html += '<div class="v6-ws-grid">' + card('My leads', '<div class="v6-ws-list">' + leadHtml + '</div>', '<a class="v6-btn v6-btn-soft v6-btn-sm" href="sales.html">Open CRM</a>') +
        '<div class="v6-stack">' + card('Target bar', '<div class="d-flex justify-content-between small"><span>My target</span><b>' + (s.bookingsDoneToday || 0) + ' / ' + (s.target || 8) + '</b></div><div class="v6-bar mt-2"><span style="width:' + Math.min(100, s.targetPct || 0) + '%"></span></div><div class="d-flex justify-content-between border-top mt-2 pt-2 small"><span class="v6-muted">My sales</span><b>' + money(s.mySales) + '</b></div><div class="d-flex justify-content-between small"><span class="v6-muted">Calls done</span><b>' + (s.callsDone || 0) + '</b></div>') + card('Deals in pipeline', (d.deals || []).length ? '<div class="v6-ws-list">' + (d.deals || []).slice(0, 4).map(function (x) { return item(esc(x.title || 'Deal'), esc(x.customer_name || x.name || '') + ' · ' + money(x.deal_value), pill(x.stage === 'closed_won' ? 'completed' : 'approved', String(x.stage || '').replace(/_/g, ' ').toUpperCase())); }).join('') + '</div>' : empty('No deals yet.')) + '</div></div>';
    } else if (look[0] === 'technician') {
      var svcs = d.services || [];
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('Open tickets', s.openTickets || 0, (s.urgentTickets || 0) + ' urgent') + stat('Visits today', s.visitsToday || 0) + stat('Closed this week', s.closedThisWeek || 0) + stat('AMC due', s.amcDue || 0) + '</div>';
      var tHtml = svcs.length ? svcs.slice(0, 8).map(function (t) { return item(esc(t.ticket_number || '#' + t.id) + ' · ' + esc(t.type || 'Service') + (['emergency', 'urgent', 'high'].includes(String(t.priority || '').toLowerCase()) ? ' <span class="v6-pill p-urgent">URGENT</span>' : ''), esc(t.user_name || t.customer_name || '') + ' · ' + esc(String(t.description || '').slice(0, 80)), '<a class="v6-btn v6-btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t.address || t.user_name || 'Ahmedabad') + '"><i class="bi bi-geo-alt"></i>Map</a>' + pill(t.status)); }).join('') : empty('No open tickets.');
      var offs = d.offlineDevices || [];
      html += '<div class="v6-ws-grid">' + card('My tickets', '<div class="v6-ws-list">' + tHtml + '</div>') + '<div class="v6-stack">' + card('Device alerts today', offs.length ? '<div class="v6-ws-list">' + offs.slice(0, 6).map(function (x) { return item(esc(x.customer_name || 'Customer') + (Number(x.is_demo) ? ' <span class="v6-tag demo">Demo</span>' : ''), esc(x.device_id) + ' · offline, no reading yet', pill('urgent', 'OFFLINE')); }).join('') + '</div>' : empty('No offline devices.')) + card('After-visit note', '<label class="v6-label" for="v6TechNote">Visit note</label><textarea id="v6TechNote" class="form-control form-control-sm mb-2" rows="2" placeholder="Work done, parts used, reading..."></textarea><button type="button" class="v6-btn v6-btn-green v6-btn-sm" onclick="v6WsTechNote()">Send visit note</button>') + '</div></div>';
    } else if (look[0] === 'operations') {
      var tasks = d.tasks || []; var staff = d.staff || []; var sent = {}; (d.staffWorkToday || []).forEach(function (w) { sent[Number(w.emp_id)] = true; });
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('Bookings today', s.bookingsToday || 0) + stat('Tasks open', s.tasksOpen || 0) + stat('Projects active', s.projectsActive || 0) + stat('Staff updates', (s.staffUpdates || 0) + ' of ' + (s.staffTotal || 0), 'Sent today') + '</div>';
      var taskHtml = tasks.length ? tasks.slice(0, 8).map(function (t) { return item(esc(t.title) + (Number(t.is_demo) ? ' <span class="v6-tag demo">Demo</span>' : ''), esc(t.emp_name || 'Unassigned') + ' · due ' + esc(String(t.due_date || '').slice(0, 10) || '—'), pill(t.status === 'completed' ? 'completed' : 'pending', String(t.status || 'pending').replace(/_/g, ' ').toUpperCase())); }).join('') : empty('No open tasks.');
      var staffHtml = staff.length ? staff.map(function (e) { return item(esc(e.name), esc(e.designation || e.work_role || 'Staff'), pill(sent[Number(e.id)] ? 'completed' : 'rejected', sent[Number(e.id)] ? 'SENT' : 'PENDING')); }).join('') : empty('No staff.');
      html += '<div class="v6-ws-grid">' + card('Today work board', '<div class="v6-ws-list">' + taskHtml + '</div>', '<a class="v6-btn v6-btn-soft v6-btn-sm" href="admin.html#sec-tasks">Task board</a>') + card('Staff updates today', '<div class="v6-ws-list">' + staffHtml + '</div>') + '</div>';
    } else if (look[0] === 'accounting') {
      var pays = d.payments || []; var days = d.days || []; var max = Math.max.apply(null, [1].concat(days.map(function (x) { return Math.max(Number(x.moneyIn) || 0, Number(x.moneyOut) || 0); })));
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('Money received today', money(s.moneyReceivedToday)) + stat('Pending payments', money(s.pendingPayments), (s.pendingCount || 0) + ' customers') + stat('Invoices to send', s.invoicesToSend || 0) + stat('Expenses today', money(s.expensesToday)) + '</div>';
      var payHtml = pays.length ? pays.slice(0, 8).map(function (p) { return item(esc(p.customer_name || 'Customer') + ' · ' + esc(p.milestone_name || 'Payment') + (Number(p.is_demo) ? ' <span class="v6-tag demo">Demo</span>' : ''), esc(dayS(p.created_at || p.payment_date)), '<b>' + money(p.amount) + '</b> ' + pill(['received', 'verified'].includes(p.status) ? 'completed' : 'pending', String(p.status || '').toUpperCase())); }).join('') : empty('No payments recorded.');
      var bars = days.map(function (x) { var hin = Math.max(2, (Number(x.moneyIn) || 0) / max * 86), hout = Math.max(2, (Number(x.moneyOut) || 0) / max * 86); return '<div class="flex-fill text-center"><div class="d-flex align-items-end justify-content-center gap-1" style="height:92px"><div title="Money in" style="width:10px;height:' + hin + 'px;background:#0e8a5f;border-radius:3px"></div><div title="Money out" style="width:10px;height:' + hout + 'px;background:#e05a4f;border-radius:3px"></div></div><div class="v6-muted" style="font-size:.6rem">' + esc(String(x.date).slice(8, 10)) + '</div></div>'; }).join('');
      html += '<div class="v6-ws-grid">' + card("Today's payments", '<div class="v6-ws-list">' + payHtml + '</div>') + card('Money in vs money out', (bars ? '<div class="d-flex align-items-end gap-2">' + bars + '</div>' : empty('No recent money records.')) + '<div class="v6-muted mt-2"><span style="color:#0e8a5f">■</span> In &nbsp; <span style="color:#e05a4f">■</span> Out · last 7 days</div>') + '</div>';
    } else if (look[0] === 'monitor') {
      var offs2 = d.offlineDevices || []; var al2 = d.alerts || [];
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('Alerts open', al2.length) + stat('Offline devices', offs2.length, 'No reading yet') + stat('Open tickets', s.openTickets || 0, (s.urgentTickets || 0) + ' urgent') + stat('Active projects', s.projectsActive || 0) + '</div>';
      html += '<div class="v6-ws-grid">' + card('Performance alerts', al2.length ? '<div class="v6-ws-list">' + al2.slice(0, 8).map(function (a) { return item(esc(a.customer_name || 'Plant'), Number(a.performance_pct || 0).toFixed(0) + '% of expected · ' + esc(dayS(a.created_at)), pill('urgent', String(a.status || '').replace(/_/g, ' ').toUpperCase())); }).join('') + '</div>' : empty('No open alerts. All plants run normally.')) + card('Offline devices', offs2.length ? '<div class="v6-ws-list">' + offs2.slice(0, 8).map(function (x) { return item(esc(x.customer_name || 'Customer') + (Number(x.is_demo) ? ' <span class="v6-tag demo">Demo</span>' : ''), esc(x.device_id), pill('urgent', 'OFFLINE')); }).join('') + '</div>' : empty('No offline devices.')) + '</div>';
    } else if (look[0] === 'hr') {
      var staff2 = d.staff || [];
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('Staff', s.staffTotal || staff2.length) + stat('Updates sent today', s.staffUpdates || 0) + stat('Tasks open', s.tasksOpen || 0) + stat('Interviews / reviews', 0, 'Not recorded yet') + '</div>';
      var sh = staff2.length ? staff2.map(function (e) { return item(esc(e.name), esc(e.designation || e.work_role || 'Staff') + ' · ' + esc(e.city || e.phone || ''), e.active === false ? pill('rejected', 'INACTIVE') : pill('active', 'ACTIVE')); }).join('') : empty('No staff records.');
      html += '<div class="v6-ws-grid">' + card('People directory', '<div class="v6-ws-list">' + sh + '</div>', '<a class="v6-btn v6-btn-soft v6-btn-sm" href="admin.html#sec-employees">All engineers</a>') + card('Work notes today', (d.workEntries || []).length ? '<div class="v6-ws-list">' + (d.workEntries || []).slice(0, 6).map(function (w) { return item(esc(w.title || w.entry_type), esc(w.employee_name || '') + ' · ' + esc(dayS(w.work_date || w.created_at))); }).join('') + '</div>' : empty('No work notes today.')) + '</div>';
    } else if (look[0] === 'subsidy') {
      var subs = (d.subsidyFiles || d.subsidy || d.applications || []);
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('Open tasks', s.tasksOpen || 0) + stat('Visits today', s.visitsToday || 0) + stat('Work entries', (d.workEntries || []).length) + stat('Bookings today', s.bookingsToday || 0) + '</div>';
      html += '<div class="v6-ws-grid">' + card('My work entries', (d.workEntries || []).length ? '<div class="v6-ws-list">' + (d.workEntries || []).slice(0, 8).map(function (w) { return item(esc(w.title || w.entry_type), esc(dayS(w.work_date || w.created_at)) + ' · ' + esc(w.description || '')); }).join('') + '</div>' : empty('No work entries yet.')) + card('My tasks', (d.tasks || []).length ? '<div class="v6-ws-list">' + (d.tasks || []).slice(0, 6).map(function (t) { return item(esc(t.title), esc(t.due_date ? dayS(t.due_date) : 'No due date'), pill(t.status === 'completed' ? 'completed' : 'pending')); }).join('') + '</div>' : empty('No tasks assigned.')) + '</div>';
    } else {
      html += hero(look[2]) + '<div class="v6-ws-stats">' + stat('Today visits', s.todayVisits || 0) + stat('Leads today', s.newLeadsToday || 0) + stat('Tasks open', s.tasksOpen || 0) + stat('Entries', (d.workEntries || []).length) + '</div>';
      html += '<div class="v6-ws-grid">' + card('My work entries', (d.workEntries || []).length ? '<div class="v6-ws-list">' + (d.workEntries || []).slice(0, 8).map(function (w) { return item(esc(w.title || w.entry_type), esc(dayS(w.work_date || w.created_at)) + ' · ' + esc(w.description || '')); }).join('') + '</div>' : empty('No work entries yet.')) + card('My tasks', (d.tasks || []).length ? '<div class="v6-ws-list">' + (d.tasks || []).slice(0, 6).map(function (t) { return item(esc(t.title), esc(t.due_date ? dayS(t.due_date) : 'No due date'), pill(t.status === 'completed' ? 'completed' : 'pending')); }).join('') + '</div>' : empty('No tasks assigned.')) + '</div>';
    }
    html += '<div class="v6-muted">Your detailed tools are below. Access is checked on the server for your role.</div>';
    host.innerHTML = html;
  }
  window.v6WsReload = load;
  window.v6WsVisitDone = async function (id, btn) {
    if (btn) btn.disabled = true;
    try { await api('/api/field/visits/' + id + '/status', 'PUT', { status: 'completed' }); toast('Visit completed', 'success'); load(); }
    catch (e) { toast((e && e.message) || 'Complete the visit report below before closing it', 'warning'); if (btn) btn.disabled = false; }
  };
  window.v6WsNote = async function (title) {
    try { await api('/api/work', 'POST', { entry_type: 'work_note', title: title || 'Daily update', description: 'Update sent from my workspace.' }); toast('Update sent to boss', 'success'); }
    catch (e) { toast((e && e.message) || 'Could not send update', 'danger'); }
  };
  window.v6WsTechNote = async function () {
    var el = document.getElementById('v6TechNote'); var note = el && el.value.trim();
    if (!note) { toast('Enter a visit note first', 'warning'); return; }
    try { await api('/api/work', 'POST', { entry_type: 'work_note', title: 'Service visit note', description: note }); toast('Visit note sent', 'success'); el.value = ''; }
    catch (e) { toast((e && e.message) || 'Could not save note', 'danger'); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(load, 60); }); else setTimeout(load, 60);
})();
