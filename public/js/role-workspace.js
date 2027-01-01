// Role workspace v3 summary panels. Data comes from /api/platform/workspace and keeps existing page tools below.
(function () {
  const path = location.pathname.split('/').pop();
  const cfg = {
    'field.html': 'field', 'sales.html': 'sales', 'technician.html': 'technician',
    'operations.html': 'operations', 'accounting.html': 'accounting'
  }[path];
  if (!cfg) return;
  const fmt = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const stat = (label, id, value, sub = '') => `<div class="col-6 col-lg-3"><div class="sv3-stat"><div class="lbl">${label}</div><div class="val" id="${id}">${value}</div>${sub ? `<div class="small text-muted">${sub}</div>` : ''}</div></div>`;
  const card = (title, body, link = '') => `<div class="sv3-app-card mb-3"><div class="d-flex justify-content-between align-items-center gap-2 mb-2"><h2 class="sv-num fs-5 mb-0">${title}</h2>${link}</div>${body}</div>`;
  const empty = t => `<div class="sv-empty"><i class="bi bi-inbox"></i><span>${t}</span></div>`;
  const panel = document.createElement('div');
  panel.id = 'roleV3Panel';
  panel.className = 'role-v3-panel';
  const host = document.querySelector('.sv-workspace-main') || document.querySelector('main') || document.querySelector('.container-fluid');
  if (host) {
    const head = host.querySelector('.sv-workspace-top');
    host.insertBefore(panel, head ? head.nextSibling : host.firstChild);
  } else document.body.prepend(panel);
  panel.innerHTML = '<div class="sv-empty py-3"><span class="spinner-border spinner-border-sm me-2"></span>Loading your workspace…</div>';

  async function load() {
    let d;
    try { d = await api('/api/platform/workspace'); } catch (e) {
      panel.innerHTML = `<div class="alert alert-danger small fw-bold">${esc(e.message || 'Could not load your workspace')}</div>`;
      return;
    }
    const s = d.stats || {}, role = cfg;
    const mapBtn = (addr) => `<a class="btn btn-sm btn-outline-success fw-bold" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr || 'Ahmedabad Gujarat')}"><i class="bi bi-geo-alt"></i> Open map</a>`;
    let html = `<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3"><div><div class="sv-label">${esc(d.role_label || 'Employee')} workspace</div><h1 class="sv-num fs-2 mb-0">${cfg === 'field' ? 'My field work today' : cfg === 'sales' ? 'My sales desk' : cfg === 'technician' ? 'My service queue' : cfg === 'operations' ? 'Operations work board' : 'Accounts & finance'}</h1></div><span class="sv-tag">${esc(d.employee?.name || '')}</span></div>`;
    if (role === 'field') {
      html += `<div class="row g-3 mb-3">${stat('Today site visits', 'rwFieldVisits', s.todayVisits ?? 0, 'Assigned to me')}${stat('Distance today', 'rwFieldDistance', (s.distanceToday || 0) + ' km', 'Auto from visits')}${stat('Petrol today', 'rwFieldPetrol', fmt(s.petrolToday), 'Auto at ₹15/km')}${stat('Month visits', 'rwFieldMonth', s.monthVisits ?? 0, 'This month')}</div>`;
      const visits = d.todayVisits || [];
      html += `<div class="row g-3"><div class="col-lg-7">${card('My visits today', visits.length ? visits.map(v => `<div class="d-flex justify-content-between align-items-start gap-2 border-bottom py-2 flex-wrap"><div><strong>${esc(v.customer_name || 'Customer')}</strong><div class="small text-muted">${esc([v.address, v.city].filter(Boolean).join(', ') || 'Address on booking')} · ${esc(v.scheduled_time || 'Time TBD')} · ${Number(v.distance_km || 0)} km · petrol ${fmt(Number(v.distance_km || 0) * 15)}</div></div><div class="d-flex gap-1">${mapBtn([v.address, v.city].filter(Boolean).join(', ') || 'Ahmedabad')}<button type="button" class="btn btn-sm btn-success fw-bold" onclick="rwVisitDone(${Number(v.id)}, this)">Done</button></div></div>`).join('') : empty('No site visits scheduled for today.'), '<a class="btn btn-sm btn-success fw-bold" href="booking.html">+ Add visit</a>')}</div>`;
      const exps = (d.expenses || []).filter(e => d.today && String(e.created_at || '').slice(0, 10) === d.today);
      html += `<div class="col-lg-5">${card('My expenses today', (exps.length ? exps.map(e => `<div class="d-flex justify-content-between border-bottom py-2 small"><span>${esc(e.description || e.category)} · ${esc(e.category)}</span><strong>${fmt(e.amount)}</strong></div>`).join('') : empty('No other bills added today.')) + `<div class="d-flex justify-content-between mt-2 fw-bold"><span>Petrol auto (${s.distanceToday || 0} km × ₹15)</span><span>${fmt(s.petrolToday)}</span></div><div class="d-flex justify-content-between fw-bold"><span>Total expenses today</span><span>${fmt(s.expensesToday || 0)}</span></div><div class="d-flex flex-wrap gap-2 mt-3"><a class="btn btn-sm btn-outline-secondary fw-bold" href="field.html#tab-expenses">Add bill photo</a><button type="button" class="btn btn-sm btn-success fw-bold" onclick="rwSendUpdate()">Send daily update to boss</button></div>`)}</div></div>`;
    } else if (role === 'sales') {
      html += `<div class="row g-3 mb-3">${stat('New leads today', 'rwSalesLeads', s.newLeadsToday ?? 0)}${stat('Follow-ups today', 'rwSalesFollow', s.followupsToday ?? 0)}${stat('Bookings done', 'rwSalesBookings', s.bookingsDoneToday ?? 0)}${stat('Target', 'rwSalesTarget', (s.targetPct ?? 0) + '%', (s.bookingsDoneToday ?? 0) + ' of ' + (s.target ?? 8) + ' bookings')}</div>`;
      const leads = d.leads || [];
      html += `<div class="row g-3"><div class="col-lg-8">${card('My leads', leads.length ? leads.slice(0, 10).map(l => `<div class="d-flex justify-content-between align-items-center border-bottom py-2 gap-2 flex-wrap"><div><strong>${esc(l.name)}</strong>${Number(l.is_demo) ? ' <span class="demo-tag">Demo</span>' : ''}<div class="small text-muted">${esc(l.phone || '')} · ${esc(l.city || l.state || 'Gujarat')}</div></div><span class="badge rounded-pill ${l.status === 'completed' ? 'text-bg-success' : ['contacted', 'scheduled'].includes(l.status) ? 'text-bg-warning' : 'text-bg-light border'}">${esc(String(l.status || 'new').toUpperCase())}</span></div>`).join('') : empty('No leads assigned today.'))}</div>`;
      html += `<div class="col-lg-4">${card('Target bars', `<div class="small fw-bold d-flex justify-content-between"><span>My target</span><span>${s.bookingsDoneToday ?? 0} / ${s.target ?? 8}</span></div><div class="progress my-2" style="height:10px"><div class="progress-bar bg-success" style="width:${Math.min(100, s.targetPct ?? 0)}%"></div></div><div class="d-flex justify-content-between border-top pt-2 mt-2"><span class="small text-muted">My sales</span><strong>${fmt(s.mySales)}</strong></div><div class="d-flex justify-content-between"><span class="small text-muted">Today's calls done</span><strong>${s.callsDone ?? 0}</strong></div>`)}</div></div>`;
    } else if (role === 'technician') {
      html += `<div class="row g-3 mb-3">${stat('Open tickets', 'rwTechOpen', s.openTickets ?? 0, (s.urgentTickets ?? 0) + ' urgent')}${stat('Visits today', 'rwTechVisits', s.visitsToday ?? 0)}${stat('Closed this week', 'rwTechClosed', s.closedThisWeek ?? 0)}${stat('AMC due', 'rwTechAmc', s.amcDue ?? 0)}</div>`;
      const services = d.services || [];
      html += `<div class="row g-3"><div class="col-lg-8">${card('My tickets', services.length ? services.slice(0, 8).map(t => `<div class="d-flex justify-content-between align-items-start gap-2 border-bottom py-2 flex-wrap"><div><strong>${esc(t.ticket_number || ('#' + t.id))} · ${esc(t.type || 'Service')}</strong>${['emergency', 'urgent', 'high'].includes(String(t.priority || '').toLowerCase()) ? ' <span class="badge rounded-pill text-bg-danger">URGENT</span>' : ''}<div class="small text-muted">${esc(t.user_name || t.customer_name || '')} · ${esc(String(t.description || '').slice(0, 90))}</div></div><div class="d-flex gap-1">${mapBtn(t.address || t.user_name || 'Ahmedabad')}<span class="badge rounded-pill text-bg-light border align-self-center">${esc(String(t.status || '').replaceAll('_', ' ').toUpperCase())}</span></div></div>`).join('') : empty('No open tickets.'))}</div>`;
      const off = d.offlineDevices || [];
      html += `<div class="col-lg-4">${card('Device alerts today', off.length ? off.slice(0, 6).map(x => `<div class="border-bottom py-2 small"><strong>${esc(x.customer_name || 'Customer')}</strong>${Number(x.is_demo) ? ' <span class="demo-tag">Demo</span>' : ''}<div class="text-muted">${esc(x.device_id)} · offline, no reading yet</div></div>`).join('') : empty('No offline devices.'))}${card('After-visit photo + note', `<label class="sv-label" for="rwTechNote">Visit note</label><textarea id="rwTechNote" class="form-control form-control-sm mb-2" rows="2" placeholder="Work done, parts used, reading..."></textarea><button type="button" class="btn btn-sm btn-success fw-bold" onclick="rwTechSave()">Send visit note</button>`)}</div></div>`;
    } else if (role === 'operations') {
      html += `<div class="row g-3 mb-3">${stat('Bookings today', 'rwOpsBookings', s.bookingsToday ?? 0)}${stat('Tasks open', 'rwOpsTasks', s.tasksOpen ?? 0)}${stat('Projects active', 'rwOpsProjects', s.projectsActive ?? 0)}${stat('Staff updates', 'rwOpsStaff', (s.staffUpdates ?? 0) + ' of ' + (s.staffTotal ?? 0), 'Sent today')}</div>`;
      const tasks = d.tasks || [];
      const staff = d.staff || [];
      const sent = new Set((d.staffWorkToday || []).map(w => Number(w.emp_id)));
      html += `<div class="row g-3"><div class="col-lg-7">${card('Today work board', tasks.length ? tasks.slice(0, 8).map(t => `<div class="d-flex justify-content-between align-items-center border-bottom py-2 gap-2 flex-wrap"><div><strong>${esc(t.title)}</strong>${Number(t.is_demo) ? ' <span class="demo-tag">Demo</span>' : ''}<div class="small text-muted">${esc(t.emp_name || 'Unassigned')} · due ${esc(String(t.due_date || '').slice(0, 10) || '—')}</div></div><span class="badge rounded-pill ${t.status === 'completed' ? 'text-bg-success' : 'text-bg-warning'}">${esc(String(t.status || 'pending').replaceAll('_', ' ').toUpperCase())}</span></div>`).join('') : empty('No open tasks.'), '<a class="btn btn-sm btn-outline-success fw-bold" href="admin.html">Task board</a>')}</div>`;
      html += `<div class="col-lg-5">${card('Staff updates today', staff.length ? staff.map(e => `<div class="d-flex justify-content-between align-items-center border-bottom py-2"><div><strong>${esc(e.name)}</strong><div class="small text-muted">${esc(e.designation || e.work_role || 'Staff')}</div></div><span class="badge rounded-pill ${sent.has(Number(e.id)) ? 'text-bg-success' : 'text-bg-danger'}">${sent.has(Number(e.id)) ? 'SENT' : 'PENDING'}</span></div>`).join('') : empty('No staff.'))}</div></div>`;
    } else if (role === 'accounting') {
      html += `<div class="row g-3 mb-3">${stat('Money received today', 'rwAccReceived', fmt(s.moneyReceivedToday))}${stat('Pending payments', 'rwAccPending', fmt(s.pendingPayments), (s.pendingCount ?? 0) + ' customers')}${stat('Invoices to send', 'rwAccInvoices', s.invoicesToSend ?? 0)}${stat('Expenses today', 'rwAccExpenses', fmt(s.expensesToday))}</div>`;
      const pays = d.payments || [];
      const days = d.days || [];
      const max = Math.max(1, ...days.map(x => Math.max(Number(x.moneyIn) || 0, Number(x.moneyOut) || 0)));
      html += `<div class="row g-3"><div class="col-lg-7">${card("Today's payments", pays.length ? pays.slice(0, 8).map(p => `<div class="d-flex justify-content-between border-bottom py-2 small gap-2"><span>${esc(p.customer_name || 'Customer')} · ${esc(p.milestone_name || 'Payment')}${Number(p.is_demo) ? ' <span class="demo-tag">Demo</span>' : ''}</span><span><strong>${fmt(p.amount)}</strong> <span class="badge rounded-pill ${['received', 'verified'].includes(p.status) ? 'text-bg-success' : 'text-bg-warning'}">${esc(String(p.status).toUpperCase())}</span></span></div>`).join('') : empty('No payments recorded.'))}</div>`;
      html += `<div class="col-lg-5">${card('Money in vs money out', `<div class="d-flex align-items-end gap-2" style="height:120px">${days.map(x => `<div class="flex-fill text-center"><div class="d-flex align-items-end justify-content-center gap-1" style="height:90px"><div title="Money in" style="width:10px;height:${Math.max(2, (Number(x.moneyIn) || 0) / max * 86)}px;background:#0b7a52;border-radius:3px"></div><div title="Money out" style="width:10px;height:${Math.max(2, (Number(x.moneyOut) || 0) / max * 86)}px;background:#ef6a6a;border-radius:3px"></div></div><div class="text-muted" style="font-size:.6rem">${esc(String(x.date).slice(8, 10))}</div></div>`).join('')}</div><div class="small text-muted mt-2"><span class="text-success">■</span> In &nbsp; <span class="text-danger">■</span> Out · last 7 days</div>`)}</div></div>`;
    }
    panel.innerHTML = html + `<div class="text-muted small mt-2">Your detailed tools are below. Access is checked on the server for your role.</div>`;
  }
  window.rwVisitDone = async (id, btn) => {
    if (btn) btn.disabled = true;
    try { await api('/api/field/visits/' + id + '/status', 'PUT', { status: 'completed' }); showToast('Visit completed', 'success'); load(); }
    catch (e) { showToast(e.message || 'Complete the visit report below before closing it', 'warning'); if (btn) btn.disabled = false; }
  };
  window.rwSendUpdate = async () => {
    try { await api('/api/work', 'POST', { entry_type: 'work_note', title: 'Daily field update', description: 'Daily field update sent from my workspace.' }); showToast('Daily update sent to boss', 'success'); }
    catch (e) { showToast(e.message || 'Could not send update', 'danger'); }
  };
  window.rwTechSave = async () => {
    const note = document.getElementById('rwTechNote')?.value.trim();
    if (!note) { showToast('Enter a visit note first', 'warning'); return; }
    try { await api('/api/work', 'POST', { entry_type: 'work_note', title: 'Service visit note', description: note }); showToast('Visit note sent', 'success'); document.getElementById('rwTechNote').value = ''; }
    catch (e) { showToast(e.message || 'Could not save note', 'danger'); }
  };
  document.addEventListener('DOMContentLoaded', () => { loadCurrentUser().then(load); });
})();
