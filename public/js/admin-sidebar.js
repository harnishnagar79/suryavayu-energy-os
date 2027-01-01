// Shared admin sidebar partial (v4 features, v5 white look) + admin theme switch.
// Used by admin.html and every admin sub-page. All labels and counts come from real data.
(function () {
  const SCRIPT = {
    groups: [
      { key: 'main', label: 'Main Menu', items: [
        { key: 'overview', label: 'Executive Overview', icon: 'bi-grid-1x2-fill', sec: 'overview', activeOnAdmin: true },
        { key: 'work', label: 'My Work Entries', icon: 'bi-journal-text', sec: 'work', id: 'navWork' },
        { key: 'tasks', label: 'Operational Tasks', icon: 'bi-list-task', sec: 'tasks' }
      ]},
      { key: 'records', label: 'Records', items: [
        { key: 'bookings', label: 'Site Bookings', icon: 'bi-calendar-check-fill', sec: 'bookings', badge: 'bookings' },
        { key: 'support', label: 'Support Tickets', icon: 'bi-headset', sec: 'support', badge: 'support' },
        { key: 'svcreq', label: 'Service Tickets', icon: 'bi-tools', sec: 'svcreq', badge: 'svcreq', badgeGold: true },
        { key: 'leads', label: 'Free Audit Leads', icon: 'bi-clipboard2-data-fill', sec: 'leads', boss: true, badge: 'leads' },
        { key: 'customers', label: 'Customer Database', icon: 'bi-person-lines-fill', sec: 'customers', boss: true },
        { key: 'profiles', label: 'Customer 360', icon: 'bi-person-badge-fill', sec: 'profiles', boss: true }
      ]},
      { key: 'workspace', label: 'Workspace', items: [
        { key: 'crm', label: 'Sales CRM', icon: 'bi-bar-chart-steps', sec: 'crm' },
        { key: 'fieldops', label: 'Field Visits & Expenses', icon: 'bi-geo-alt-fill', sec: 'fieldops', boss: true },
        { key: 'solar', label: 'Solar Telemetry', icon: 'bi-sun-fill', sec: 'solar' }
      ]},
      { key: 'team', label: 'Team & Finance', items: [
        { key: 'employees', label: 'Field Engineers', icon: 'bi-people-fill', sec: 'employees', boss: true },
        { key: 'salary', label: 'Payroll & Salary', icon: 'bi-cash-stack', sec: 'salary', boss: true }
      ]},
      { key: 'admin', label: 'Admin', items: [
        { key: 'website-settings', label: 'Website Settings', icon: 'bi-gear-fill', href: 'website-settings.html', page: 'website-settings.html', boss: true, id: 'navWebsiteSettings' },
        { key: 'subsidy-admin', label: 'Subsidy Applications', icon: 'bi-patch-check', href: 'subsidy-admin.html', page: 'subsidy-admin.html' },
        { key: 'access-roles', label: 'Roles & Access', icon: 'bi-shield-lock', href: 'access-roles.html', page: 'access-roles.html' },
        { key: 'languages', label: 'Languages', icon: 'bi-translate', href: 'languages.html', page: 'languages.html' }
      ]},
      { key: 'workspaces', label: 'Employee Workspaces', count: 9, items: [
        { key: 'field', label: 'Field Engineer', icon: 'bi-phone', href: 'field.html', page: 'field.html', roleKey: 'field_engineer', target: '_blank' },
        { key: 'sales', label: 'Sales Executive', icon: 'bi-graph-up-arrow', href: 'sales.html', page: 'sales.html', roleKey: 'sales_executive', target: '_blank' },
        { key: 'technician', label: 'Service Technician', icon: 'bi-wrench', href: 'technician.html', page: 'technician.html', roleKey: 'service_technician', target: '_blank' },
        { key: 'operations', label: 'Operations Manager', icon: 'bi-sliders', href: 'operations.html', page: 'operations.html', roleKey: 'operations_manager', target: '_blank' },
        { key: 'accounting', label: 'Accountant & Finance', icon: 'bi-cash', href: 'accounting.html', page: 'accounting.html', roleKey: 'accountant', target: '_blank' },
        { key: 'subsidy-manage', label: 'Subsidy Officer', icon: 'bi-file-earmark-check', href: 'subsidy-manage.html', page: 'subsidy-manage.html', roleKey: 'subsidy_officer', target: '_blank' },
        { key: 'hr', label: 'HR', icon: 'bi-people', href: 'operations.html', page: 'operations.html', roleKey: 'hr', target: '_blank' },
        { key: 'solar_monitor', label: 'Solar Monitor', icon: 'bi-broadcast-pin', href: 'iot.html', page: 'iot.html', roleKey: 'solar_monitor', target: '_blank' },
        { key: 'general_employee', label: 'General Employee', icon: 'bi-person-badge', href: 'field.html', page: 'field.html', roleKey: 'general_employee', target: '_blank' }
      ]}
    ]
  };
  const PAGE = (location.pathname.split('/').pop() || 'admin.html');
  const IS_ADMIN = PAGE === 'admin.html';
  const THEME_KEY = 'svAdminTheme';
  const COLLAPSE_KEY = 'svAdminSidebarCollapsed';
  const GROUP_KEY = 'svAdminGroupState';
  const THEME_CHANNEL = 'sv-admin-theme';
  let sidebar = null, user = null, pins = [], channel = null;

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function roleLabel() {
    if (!user) return 'Loading profile...';
    if (user.role === 'boss') return 'Executive / Boss';
    if (typeof profileRoleLabel === 'function') { try { return profileRoleLabel(); } catch (_) {} }
    return 'Staff';
  }

  function rowHtml(item, forPinned) {
    const boss = item.boss ? ' boss-only' : '';
    const cls = 'nav-link text-start' + boss;
    const icon = '<i class="bi ' + item.icon + '"></i>';
    const badge = item.badge ? '<span class="sb-badge' + (item.badgeGold ? ' gold' : '') + ' d-none" data-sb-badge="' + item.badge + '"></span>' : '';
    const ext = item.target === '_blank' ? '<i class="bi bi-box-arrow-up-right sb-ext" aria-hidden="true"></i>' : '';
    const idAttr = (!forPinned && item.id) ? ' id="' + item.id + '"' : '';
    let main;
    if (item.sec) {
      if (IS_ADMIN) {
        main = '<button type="button" class="' + cls + '"' + idAttr + ' data-sec="' + item.sec + '" data-label="' + esc(item.label) + '" onclick="showSec(\'' + item.sec + '\',this)">' + icon + '<span>' + esc(item.label) + '</span>' + badge + ext + '</button>';
      } else {
        main = '<a class="' + cls + '"' + idAttr + ' href="admin.html#sec-' + item.sec + '" data-sec="' + item.sec + '" data-label="' + esc(item.label) + '">' + icon + '<span>' + esc(item.label) + '</span>' + badge + ext + '</a>';
      }
    } else {
      main = '<a class="' + cls + '"' + idAttr + ' href="' + item.href + '" data-page="' + (item.page || item.href) + '"' + (item.roleKey ? ' data-role="' + item.roleKey + '"' : '') + ' data-label="' + esc(item.label) + '"' + (item.target ? ' target="' + item.target + '"' : '') + '>' + icon + '<span>' + esc(item.label) + '</span>' + badge + ext + '</a>';
    }
    return '<div class="sb-row" data-pin-key="' + item.key + '">' + main +
      '<button type="button" class="sb-star" data-pin-key="' + item.key + '" title="Pin ' + esc(item.label) + '" aria-label="Pin ' + esc(item.label) + '"><i class="bi bi-star"></i></button></div>';
  }

  function sidebarInnerHtml() {
    let groupsHtml = '';
    for (const g of SCRIPT.groups) {
      const items = g.items.map(i => rowHtml(i, false)).join('');
      const count = g.count ? '<em class="sb-group-count" data-count="' + g.count + '"></em>' : '';
      groupsHtml += '<div class="sb-group" data-group="' + g.key + '">' +
        '<button type="button" class="side-group sb-group-toggle" aria-expanded="true"><span>' + esc(g.label) + '</span>' + count + '<i class="bi bi-chevron-down"></i></button>' +
        '<div class="sb-group-items">' + items + '</div></div>';
    }
    return '<div class="sb-top">' +
      '<div class="sb-profile-wrap" id="sbProfileWrap">' +
        '<button type="button" class="sb-profile" id="sbProfileBtn" aria-haspopup="true" aria-expanded="false">' +
          '<span class="side-avatar sb-avatar" id="sideAvatar">U<span class="sb-online" title="Signed in"></span></span>' +
          '<span class="side-profile-text sb-profile-text"><span class="side-name sb-name" id="sideProfileName">Loading...</span><span class="side-role sb-role" id="sideRoleLabel">Loading profile...</span></span>' +
          '<i class="bi bi-chevron-down sb-chev"></i>' +
        '</button>' +
        '<button type="button" class="sb-collapse" id="sbCollapseBtn" title="Collapse sidebar" aria-label="Collapse sidebar"><i class="bi bi-chevron-double-left"></i></button>' +
        '<div class="sb-menu" id="sbProfileMenu" role="menu">' +
          '<div class="sb-menu-head"><strong id="sbMenuName">Account</strong><span id="sbMenuRole">Member</span></div>' +
          '<a class="sb-menu-item" id="sbMenuAdmin" href="admin.html" role="menuitem"><i class="bi bi-grid-1x2"></i>Admin panel</a>' +
          '<button type="button" class="sb-menu-item sb-signout" role="menuitem" onclick="logout()"><i class="bi bi-box-arrow-right"></i>Sign Out</button>' +
        '</div>' +
      '</div>' +
      '<label class="sb-search"><i class="bi bi-search"></i><input type="search" id="sbSearch" placeholder="Search menu" aria-label="Search menu" autocomplete="off"/><kbd>Ctrl K</kbd></label>' +
      '<div class="sb-actions">' +
        '<a class="sb-btn sb-btn-gold" href="booking.html" title="Open booking form"><i class="bi bi-plus-lg"></i>New Booking</a>' +
        '<a class="sb-btn sb-btn-soft" href="../index.html#free-audit" title="Open free audit lead form"><i class="bi bi-person-plus"></i>Add Lead</a>' +
      '</div>' +
      '<a class="sb-today" id="sbToday" href="admin.html#sec-bookings:pending"><span class="sb-dot"></span><span id="sbTodayText">Today &middot; loading</span></a>' +
    '</div>' +
    '<nav class="nav flex-column side-nav sb-nav" id="sbNav" aria-label="Admin sections">' +
      '<div class="sb-pinned" id="sbPinned" hidden></div>' + groupsHtml +
    '</nav>' +
    '<div class="side-footer">' +
      '<button type="button" class="admin-help sb-help"><i class="bi bi-question-circle"></i><span>Help &amp; Guide</span></button>' +
      '<button type="button" class="admin-signout" onclick="logout()"><i class="bi bi-box-arrow-right"></i><span>Sign Out</span></button>' +
      '<div class="side-version">SURYA VAYU ENERGY OS &middot; v1.3</div>' +
    '</div>';
  }

  function ensureBackdrop() {
    let b = document.getElementById('sbBackdrop');
    if (!b) { b = document.createElement('div'); b.id = 'sbBackdrop'; b.className = 'sb-backdrop'; document.body.appendChild(b); }
    return b;
  }

  function ensureMobileButton() {
    if (IS_ADMIN) return;
    if (!document.querySelector('.sb-mobile-btn')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sb-mobile-btn sb-mobile-fixed d-lg-none'; b.setAttribute('aria-label', 'Open admin menu');
      b.innerHTML = '<i class="bi bi-list"></i>';
      document.body.appendChild(b);
    }
  }

  function ensureHelpModal() {
    if (document.getElementById('sbHelpModal')) return;
    const el = document.createElement('div');
    el.id = 'sbHelpModal'; el.className = 'sb-modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Help and Guide');
    el.innerHTML = '<div class="sb-modal-card">' +
      '<div class="sb-modal-head"><div><h5>Help &amp; Guide</h5><p>Short steps for the main admin areas.</p></div><button type="button" class="sb-modal-close" data-sb-help-close aria-label="Close help"><i class="bi bi-x-lg"></i></button></div>' +
      '<ul class="sb-help-list">' +
        '<li><i class="bi bi-calendar-check"></i><div><strong>Site Bookings</strong><span>Open Site Bookings, review pending requests, then approve or assign an engineer.</span></div></li>' +
        '<li><i class="bi bi-clipboard2-data"></i><div><strong>Free Audit Leads</strong><span>Open Free Audit Leads to see new audit requests and call the customer.</span></div></li>' +
        '<li><i class="bi bi-list-task"></i><div><strong>Operational Tasks</strong><span>Open Operational Tasks to assign work and mark tasks done.</span></div></li>' +
        '<li><i class="bi bi-sun"></i><div><strong>Solar Telemetry</strong><span>Open Solar Telemetry to check systems, add readings and send service tickets.</span></div></li>' +
        '<li><i class="bi bi-people"></i><div><strong>Team &amp; Finance</strong><span>Use Field Engineers and Payroll &amp; Salary for staff and pay records.</span></div></li>' +
        '<li><i class="bi bi-gear"></i><div><strong>Website Settings</strong><span>Edit public text, prices, photos and the default admin theme.</span></div></li>' +
      '</ul>' +
      '<button type="button" class="sb-help-visit" data-sb-help-close>Got it</button>' +
    '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-sb-help-close]')) closeHelp(); });
  }
  function openHelp() { ensureHelpModal(); document.getElementById('sbHelpModal').classList.add('show'); }
  function closeHelp() { const m = document.getElementById('sbHelpModal'); if (m) m.classList.remove('show'); }

  // ── Theme (light default, dark saved in site_settings by the boss) ──
  function storedTheme() { try { return localStorage.getItem(THEME_KEY); } catch (_) { return null; } }
  function paintTheme(mode) {
    const m = mode === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-admin-theme', m);
    document.querySelectorAll('#adminThemeToggle, .admin-theme-toggle').forEach(b => {
      b.innerHTML = '<i class="bi ' + (m === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill') + '"></i>';
      b.setAttribute('title', m === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      b.setAttribute('aria-label', m === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      b.setAttribute('aria-pressed', m === 'dark' ? 'true' : 'false');
    });
  }
  function applyTheme(mode, sync) {
    const m = mode === 'dark' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, m); } catch (_) {}
    paintTheme(m);
    if (sync !== false) {
      if (channel) { try { channel.postMessage(m); } catch (_) {} }
      try { window.dispatchEvent(new CustomEvent('sv-admin-theme', { detail: m })); } catch (_) {}
    }
  }
  window.svAdminApplyTheme = function (mode) { applyTheme(mode, true); };
  window.svAdminRefreshThemeIcons = function () { paintTheme(document.documentElement.getAttribute('data-admin-theme') || storedTheme() || 'light'); };

  async function loadThemeFromDb() {
    try {
      let data;
      if (user && user.role === 'boss' && typeof api === 'function') data = await api('/api/site-settings/admin');
      else data = await api('/api/site-settings');
      const dbMode = data && data.settings && data.settings.admin_theme;
      if (dbMode === 'dark' || dbMode === 'light') applyTheme(dbMode, false);
    } catch (_) { /* local theme stays */ }
  }

  async function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-admin-theme') === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
    if (user && user.role === 'boss' && typeof api === 'function') {
      try { await api('/api/site-settings/admin', 'PUT', { key: 'admin_theme', value: next }); }
      catch (e) { if (typeof showToast === 'function') showToast(e.message || 'Could not save theme', 'danger'); }
    }
  }
  window.svAdminToggleTheme = toggleTheme;

  // ── Sidebar state helpers ──
  function pinKey() { return 'svAdminPins_' + (user && user.id ? user.id : 'guest'); }
  function loadPins() { try { const raw = JSON.parse(localStorage.getItem(pinKey()) || '[]'); pins = Array.isArray(raw) ? raw : []; } catch (_) { pins = []; } }
  function savePins() { try { localStorage.setItem(pinKey(), JSON.stringify(pins)); } catch (_) {} }

  function itemDef(key) {
    for (const g of SCRIPT.groups) for (const it of g.items) if (it.key === key) return it;
    return null;
  }
  function hideBossOnly() {
    if (!sidebar) return;
    if (!user || user.role !== 'boss') {
      sidebar.querySelectorAll('.boss-only').forEach(el => el.style.display = 'none');
    } else {
      sidebar.querySelectorAll('.boss-only').forEach(el => el.style.display = '');
    }
  }
  function renderPinned() {
    if (!sidebar) return;
    const host = sidebar.querySelector('#sbPinned');
    if (!host) return;
    const usable = pins.filter(k => itemDef(k)).filter(k => !(itemDef(k).boss && (!user || user.role !== 'boss')));
    if (!usable.length) { host.hidden = true; host.innerHTML = ''; syncStars(); return; }
    host.hidden = false;
    host.innerHTML = '<div class="side-group"><span>Pinned</span></div>' + usable.map(k => rowHtml(itemDef(k), true)).join('');
    host.querySelectorAll('.sb-star').forEach(btn => { btn.classList.add('pinned'); btn.querySelector('i') && btn.querySelector('i').classList.replace('bi-star', 'bi-star-fill'); });
    syncStars();
  }
  function syncStars() {
    if (!sidebar) return;
    sidebar.querySelectorAll('.sb-row .sb-star').forEach(btn => {
      const k = btn.getAttribute('data-pin-key');
      const on = pins.includes(k);
      btn.classList.toggle('pinned', on);
      const i = btn.querySelector('i');
      if (i) { i.classList.toggle('bi-star-fill', on); i.classList.toggle('bi-star', !on); }
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const active = sidebar.querySelector('.sb-row .sb-star');
    if (active) void active;
  }
  function togglePin(key) {
    if (!key) return;
    if (pins.includes(key)) pins = pins.filter(k => k !== key); else pins.push(key);
    savePins(); renderPinned();
  }
  function applyGroupState() {
    if (!sidebar) return;
    let state = {};
    try { state = JSON.parse(localStorage.getItem(GROUP_KEY) || '{}') || {}; } catch (_) { state = {}; }
    sidebar.querySelectorAll('.sb-group[data-group]').forEach(g => {
      const key = g.getAttribute('data-group');
      const collapsed = state[key] === false;
      g.classList.toggle('collapsed', collapsed);
      const btn = g.querySelector('.sb-group-toggle');
      if (btn) btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    });
  }
  function toggleGroup(groupEl) {
    if (!groupEl) return;
    const key = groupEl.getAttribute('data-group');
    const collapsed = !groupEl.classList.contains('collapsed');
    groupEl.classList.toggle('collapsed', collapsed);
    const btn = groupEl.querySelector('.sb-group-toggle');
    if (btn) btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    let state = {};
    try { state = JSON.parse(localStorage.getItem(GROUP_KEY) || '{}') || {}; } catch (_) { state = {}; }
    state[key] = !collapsed;
    try { localStorage.setItem(GROUP_KEY, JSON.stringify(state)); } catch (_) {}
  }
  function applyCollapsed() {
    if (!sidebar) return;
    let saved = false;
    try { saved = localStorage.getItem(COLLAPSE_KEY) === '1'; } catch (_) {}
    sidebar.classList.toggle('sb-collapsed', saved);
    const btn = sidebar.querySelector('#sbCollapseBtn');
    if (btn) { btn.setAttribute('title', saved ? 'Expand sidebar' : 'Collapse sidebar'); btn.setAttribute('aria-label', saved ? 'Expand sidebar' : 'Collapse sidebar'); }
  }
  function toggleCollapsed() {
    if (!sidebar) return;
    const on = !sidebar.classList.contains('sb-collapsed');
    sidebar.classList.toggle('sb-collapsed', on);
    try { localStorage.setItem(COLLAPSE_KEY, on ? '1' : '0'); } catch (_) {}
    const btn = sidebar.querySelector('#sbCollapseBtn');
    if (btn) { btn.setAttribute('title', on ? 'Expand sidebar' : 'Collapse sidebar'); btn.setAttribute('aria-label', on ? 'Expand sidebar' : 'Collapse sidebar'); }
  }
  function closeDrawer() {
    if (!sidebar) return;
    sidebar.classList.remove('sb-mobile-open');
    const b = document.getElementById('sbBackdrop'); if (b) b.classList.remove('show');
  }
  function openDrawer() {
    if (!sidebar) return;
    sidebar.classList.add('sb-mobile-open');
    ensureBackdrop().classList.add('show');
  }

  function searchMenu(q) {
    if (!sidebar) return;
    const term = String(q || '').trim().toLowerCase();
    if (!term) {
      sidebar.querySelectorAll('.sb-row, .sb-group, .sb-pinned').forEach(el => el.classList.remove('sb-hidden'));
      const pinned = sidebar.querySelector('#sbPinned'); if (pinned) pinned.hidden = !pins.length;
      return;
    }
    const pinned = sidebar.querySelector('#sbPinned'); if (pinned) pinned.hidden = true;
    sidebar.querySelectorAll('.sb-group[data-group]').forEach(g => {
      let matches = 0;
      g.querySelectorAll('.sb-group-items > .sb-row').forEach(row => {
        const label = (row.querySelector('.nav-link')?.getAttribute('data-label') || row.textContent || '').toLowerCase();
        const on = label.includes(term);
        row.classList.toggle('sb-hidden', !on);
        if (on) matches++;
      });
      g.classList.toggle('sb-hidden', matches === 0);
    });
  }

  function fillUser() {
    if (!sidebar) return;
    const name = (user && user.name ? String(user.name).trim() : '') || 'Account';
    const initial = name.charAt(0).toUpperCase();
    const avatar = sidebar.querySelector('#sideAvatar');
    if (avatar) {
      const dot = avatar.querySelector('.sb-online');
      avatar.textContent = '';
      avatar.appendChild(document.createTextNode(initial));
      if (dot) avatar.appendChild(dot);
      else { const d = document.createElement('span'); d.className = 'sb-online'; d.title = 'Signed in'; avatar.appendChild(d); }
    }
    const nm = sidebar.querySelector('#sideProfileName'); if (nm) nm.textContent = name;
    const rl = sidebar.querySelector('#sideRoleLabel'); if (rl) rl.textContent = roleLabel();
    const mn = sidebar.querySelector('#sbMenuName'); if (mn) mn.textContent = name;
    const mr = sidebar.querySelector('#sbMenuRole'); if (mr) mr.textContent = roleLabel();
    hideBossOnly();
    loadPins();
    renderPinned();
    applyRoleAccent();
  }

  function applyRoleAccent() {
    if (!user || document.body.classList.contains('sv-command-center')) return;
    const map = {
      field_engineer: 'sv-role-field', sales_executive: 'sv-role-sales', service_technician: 'sv-role-technician',
      operations_manager: 'sv-role-operations', accountant: 'sv-role-accounting', subsidy_officer: 'sv-role-subsidy',
      solar_monitor: 'sv-role-monitor', hr: 'sv-role-hr', general_employee: 'sv-role-general'
    };
    const cls = map[user.work_role];
    if (cls) document.body.classList.add(cls);
  }

  function setStats(stats) {
    if (!sidebar) return;
    stats = stats || {};
    const map = {
      bookings: Number(stats.pendingBookings) || 0,
      support: Number(stats.openSupport) || 0,
      svcreq: Number(stats.openMaintenance) || 0,
      leads: Number(stats.freeAuditLeads) || 0
    };
    sidebar.querySelectorAll('[data-sb-badge]').forEach(el => {
      const n = map[el.getAttribute('data-sb-badge')] || 0;
      el.textContent = n > 0 ? String(n) : '';
      el.classList.toggle('d-none', n <= 0);
    });
    const today = sidebar.querySelector('#sbTodayText');
    if (today) {
      const total = Number(stats.totalBookings) || 0;
      const pending = Number(stats.pendingBookings) || 0;
      today.textContent = 'Today · ' + total + ' booking' + (total === 1 ? '' : 's') + ', ' + pending + ' need approval';
    }
  }
  window.svAdminSidebarSetStats = setStats;

  async function loadCounts() {
    if (!user || user.role !== 'boss') {
      setStats({});
      if (sidebar) {
        sidebar.querySelectorAll('[data-sb-badge]').forEach(el => { el.textContent = ''; el.classList.add('d-none'); });
        const today = sidebar.querySelector('#sbTodayText'); if (today) today.textContent = 'Today · live counts for boss';
      }
      return;
    }
    const d = new Date();
    const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    try {
      const data = await api('/api/users/overview?from=' + day + '&to=' + day);
      if (data && data.success && data.stats) setStats(data.stats);
    } catch (_) { /* keep hidden badges */ }
  }

  function bind() {
    if (!sidebar) return;
    const wrap = sidebar.querySelector('#sbProfileWrap');
    const pbtn = sidebar.querySelector('#sbProfileBtn');
    if (pbtn) pbtn.addEventListener('click', e => { e.stopPropagation(); const open = wrap.classList.toggle('open'); pbtn.setAttribute('aria-expanded', open ? 'true' : 'false'); });
    document.addEventListener('click', e => {
      if (wrap && wrap.classList.contains('open') && !wrap.contains(e.target)) { wrap.classList.remove('open'); if (pbtn) pbtn.setAttribute('aria-expanded', 'false'); }
      const openMenu = sidebar.querySelector('.sb-group .side-group');
      if (openMenu) void openMenu;
    });

    const collapse = sidebar.querySelector('#sbCollapseBtn');
    if (collapse) collapse.addEventListener('click', toggleCollapsed);

    sidebar.querySelectorAll('.sb-group-toggle').forEach(btn => {
      if (btn.closest('.sb-pinned')) return;
      btn.addEventListener('click', () => toggleGroup(btn.closest('.sb-group')));
    });

    sidebar.addEventListener('click', e => {
      const star = e.target.closest('.sb-star');
      if (star) { e.preventDefault(); e.stopPropagation(); togglePin(star.getAttribute('data-pin-key')); return; }
      const link = e.target.closest('.nav-link');
      if (link && window.innerWidth <= 991.98) closeDrawer();
      if (link && link.hasAttribute('data-sec') && IS_ADMIN && typeof showSec === 'function') {
        // Admin buttons already call showSec; this covers pinned clones and links.
        if (!link.getAttribute('onclick')) { e.preventDefault(); showSec(link.getAttribute('data-sec'), link); }
      }
    });

    const search = sidebar.querySelector('#sbSearch');
    if (search) {
      search.addEventListener('input', () => searchMenu(search.value));
      search.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          const first = sidebar.querySelector('.sb-row:not(.sb-hidden) .nav-link');
          if (first) { e.preventDefault(); first.click(); }
        } else if (e.key === 'Escape') { search.value = ''; searchMenu(''); search.blur(); }
      });
    }
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
        if (!sidebar || !sidebar.offsetParent) return;
        e.preventDefault();
        const s = sidebar.querySelector('#sbSearch'); if (s) { s.focus(); s.select && s.select(); }
      }
      if (e.key === 'Escape') { closeHelp(); closeDrawer(); }
    });

    const today = sidebar.querySelector('#sbToday');
    if (today) {
      today.addEventListener('click', e => {
        if (IS_ADMIN && typeof ovOpenBookings === 'function') { e.preventDefault(); closeDrawer(); ovOpenBookings('pending'); }
        else closeDrawer();
      });
    }

    sidebar.querySelectorAll('.sb-help').forEach(b => b.addEventListener('click', e => { e.preventDefault(); openHelp(); }));

    bindThemeOnly();

    const mob = ensureBackdrop();
    mob.addEventListener('click', closeDrawer);
    const menuBtn = document.getElementById('adminMenuBtn');
    if (menuBtn) menuBtn.addEventListener('click', e => { e.preventDefault(); sidebar.classList.contains('sb-mobile-open') ? closeDrawer() : openDrawer(); });
    const injectedBtn = document.querySelector('.sb-mobile-btn.sb-mobile-fixed');
    if (injectedBtn) injectedBtn.addEventListener('click', openDrawer);
  }

  function markActivePage() {
    if (!sidebar || IS_ADMIN) return;
    let link = null;
    const workRole = user && (user.work_role || user.role_key || (user.role === 'boss' ? 'boss' : ''));
    if (workRole) {
      const roleLink = sidebar.querySelector('.nav-link[data-role="' + workRole + '"]');
      if (roleLink) link = roleLink;
    }
    if (!link) link = sidebar.querySelector('.nav-link[data-page="' + PAGE + '"]');
    if (link && !link.classList.contains('boss-only') || (link && link.classList.contains('boss-only') && user && user.role === 'boss')) {
      link.classList.add('active');
    }
  }

  function bindThemeOnly() {
    document.querySelectorAll('#adminThemeToggle, .admin-theme-toggle, .sv-theme-btn').forEach(b => {
      if (b.__svThemeBound) return; b.__svThemeBound = true;
      b.addEventListener('click', toggleTheme);
    });
  }

  function ensureWorkspaceHeader() {
    if (!document.body.classList.contains('sv-workspace-page')) return;
    const host = document.querySelector('.sv-workspace-main');
    if (!host) return;
    let head = host.querySelector('.sv-workspace-top');
    if (!head) {
      const ds = document.body.dataset || {};
      const kicker = ds.wsKicker || 'Employee workspace';
      const title = ds.wsTitle || (document.title || 'Workspace').split('—')[0].split('|')[0].trim();
      const desc = ds.wsDesc || '';
      head = document.createElement('div');
      head.className = 'sv-workspace-top';
      head.innerHTML = '<div class="sv-ws-title"><span class="sv-kicker"><i class="bi bi-person-workspace"></i>' + esc(kicker) + '</span><h1>' + esc(title) + '</h1>' +
        (desc ? '<p class="sv-workspace-sub">' + esc(desc) + '</p>' : '') + '</div>' +
        '<div class="sv-workspace-actions"><button type="button" class="admin-theme-toggle" id="adminThemeToggle" title="Switch light / dark" aria-label="Switch light / dark"><i class="bi bi-moon-stars-fill"></i></button></div>';
      host.insertBefore(head, host.firstChild);
    }
    const actions = head.querySelector('.sv-workspace-actions');
    if (!actions || actions.dataset.svActionsMoved) return;
    actions.dataset.svActionsMoved = '1';
    if (!actions.querySelector('.admin-theme-toggle')) {
      const t = document.createElement('button');
      t.type = 'button'; t.className = 'admin-theme-toggle'; t.id = 'adminThemeToggle';
      t.title = 'Switch light / dark'; t.setAttribute('aria-label', 'Switch light / dark');
      t.innerHTML = '<i class="bi bi-moon-stars-fill"></i>';
      actions.insertBefore(t, actions.firstChild);
    }
    const oldHead = document.querySelector('.sv-workspace-main > header, body > header, .sv-workspace-main > nav.sv-navbar, body > nav.sv-navbar');
    let movedLogout = false;
    if (oldHead) {
      const groups = oldHead.querySelectorAll(':scope > .container-fluid > div, :scope > div');
      const act = groups.length > 1 ? groups[groups.length - 1] : null;
      if (act && !act.querySelector('h1, h4, h5')) {
        while (act.firstChild) {
          const node = act.firstChild;
          if (node.nodeType === 1 && (node.matches('[onclick*="logout"], button[title*="Sign"], #backLink, #linkToAdmin'))) movedLogout = true;
          actions.appendChild(node);
        }
      }
    }
    if (!movedLogout) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn btn-sm btn-outline-danger';
      btn.title = 'Sign Out'; btn.innerHTML = '<i class="bi bi-box-arrow-right"></i>';
      btn.addEventListener('click', () => { if (typeof logout === 'function') logout(); else if (typeof logoutEngineer === 'function') logoutEngineer(); });
      actions.appendChild(btn);
    }
  }

  async function init() {
    if (IS_ADMIN) sidebar = document.querySelector('.admin-sidebar');
    else {
      const mount = document.querySelector('[data-admin-sidebar]') || document.querySelector('.admin-sidebar');
      if (mount) { mount.innerHTML = sidebarInnerHtml(); sidebar = mount; }
    }
    if (!sidebar) {
      paintTheme(document.documentElement.getAttribute('data-admin-theme') || storedTheme() || 'light');
      bindThemeOnly();
      ensureWorkspaceHeader();
      try {
        if ('BroadcastChannel' in window) {
          channel = new BroadcastChannel(THEME_CHANNEL);
          channel.onmessage = ev => { if (ev.data === 'dark' || ev.data === 'light') paintTheme(ev.data); };
        }
      } catch (_) { channel = null; }
      window.addEventListener('storage', ev => { if (ev.key === THEME_KEY && (ev.newValue === 'dark' || ev.newValue === 'light')) paintTheme(ev.newValue); });
      user = (typeof CU !== 'undefined' && CU) ? CU : null;
      if (!user && typeof loadCurrentUser === 'function') { try { user = await loadCurrentUser(); } catch (_) {} }
      await loadThemeFromDb();
      paintTheme(document.documentElement.getAttribute('data-admin-theme') || storedTheme() || 'light');
      return;
    }
    sidebar.classList.add('admin-sb');
    ensureMobileButton();
    ensureBackdrop();
    applyCollapsed();
    applyGroupState();
    paintTheme(document.documentElement.getAttribute('data-admin-theme') || storedTheme() || 'light');
    ensureWorkspaceHeader();
    bind();
    markActivePage();
    try {
      if ('BroadcastChannel' in window) {
        channel = new BroadcastChannel(THEME_CHANNEL);
        channel.onmessage = ev => { if (ev.data === 'dark' || ev.data === 'light') paintTheme(ev.data); };
      }
    } catch (_) { channel = null; }
    window.addEventListener('storage', ev => { if (ev.key === THEME_KEY && (ev.newValue === 'dark' || ev.newValue === 'light')) paintTheme(ev.newValue); });

    user = (typeof CU !== 'undefined' && CU) ? CU : null;
    if (!user && typeof loadCurrentUser === 'function') { try { user = await loadCurrentUser(); } catch (_) {} }
    if (!user && typeof api === 'function') { try { const d = await api('/api/auth/me'); user = d.user || null; if (user) window.CU = user; } catch (_) {} }
    fillUser();
    if (IS_ADMIN && typeof window.svHandleAdminHash === 'function') { try { window.svHandleAdminHash(); } catch (_) {} }
    await loadThemeFromDb();
    loadCounts();
  }

  window.svOpenAdminHelp = openHelp;
  window.svAdminSidebarGo = function (sec, el) {
    if (IS_ADMIN && typeof showSec === 'function') { showSec(sec, el); return false; }
    location.href = 'admin.html#sec-' + sec;
    return false;
  };
  window.svAdminSidebarGroups = SCRIPT.groups;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
