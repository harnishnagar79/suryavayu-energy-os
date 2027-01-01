/* SuryaVayu Energy OS — approved designs for sign-in and small admin sub-pages (v6). */
(function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]); }); };
  var page = (location.pathname.split('/').pop() || '').toLowerCase();

  /* ---- Sign in page: three clear tabs (Staff sign in / Create staff account / Customer) ---- */
  if (page === 'login.html') {
    var card = document.querySelector('.screen.login-card') || document.querySelector('.login-card');
    if (card) {
      var bar = document.createElement('div');
      bar.className = 'v6-auth-tabs';
      bar.setAttribute('role', 'tablist');
      bar.setAttribute('aria-label', 'Sign in type');
      bar.innerHTML = '<button type="button" class="v6-auth-tab" onclick="showView(\'staffLogin\')"><i class="bi bi-person-badge"></i>Staff sign in</button>' +
        '<button type="button" class="v6-auth-tab" onclick="showView(\'staffSignup\')"><i class="bi bi-person-plus"></i>Create staff account</button>' +
        '<button type="button" class="v6-auth-tab" onclick="showView(\'customer\')"><i class="bi bi-person"></i>Customer</button>';
      var body = card.querySelector('.body') || card;
      body.insertBefore(bar, body.firstChild);
      var st = document.createElement('style');
      st.textContent = '.v6-auth-tabs{display:flex;gap:4px;background:var(--sv-card-2,#f1f5f3);border:1px solid var(--sv-border,#dfe9ec);border-radius:12px;padding:4px;margin-bottom:16px;flex-wrap:wrap}.v6-auth-tab{flex:1;border:0;background:transparent;color:var(--sv-muted,#6c7f79);font-size:.74rem;font-weight:800;padding:8px 10px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}.v6-auth-tab:hover{background:var(--sv-card,#fff);color:var(--sv-text,#14231e)}.v6-staff-note{background:var(--v6-gold-bg,#fff4dc);border:1px solid var(--v6-gold-line,#f0b429);color:var(--sv-text,#14231e);border-radius:12px;padding:10px 12px;font-size:.76rem;font-weight:700;margin:10px 0}';
      document.head.appendChild(st);
      var w = document.getElementById('staffWaitingPanel');
      if (w && !w.querySelector('.v6-pending-note')) {
        var note = document.createElement('div');
        note.className = 'v6-pending-note v6-staff-note';
        note.innerHTML = '<i class="bi bi-hourglass-split"></i> Your account stays PENDING. The boss opens Roles &amp; Access, picks your role and approves you. Then sign in with your mobile and password.';
        w.insertBefore(note, w.firstChild);
      }
    }
  }

  /* ---- Roles & Access: pending staff approvals on top with role picker ---- */
  if (page === 'access-roles.html') {
    var mainAr = document.querySelector('.app-main');
    if (mainAr) {
      var box = document.createElement('div');
      box.id = 'v6PendingApprovals';
      box.className = 'v6-card mb-3';
      box.style.borderLeft = '4px solid var(--v6-gold-line)';
      var topEl = mainAr.querySelector('.app-top');
      if (topEl && topEl.nextSibling) mainAr.insertBefore(box, topEl.nextSibling); else mainAr.prepend(box);
      var ROLE_OPTIONS = [['field_engineer', 'Field Engineer'], ['sales_executive', 'Sales Executive'], ['service_technician', 'Service Technician'], ['operations_manager', 'Operations Manager'], ['accountant', 'Accountant & Finance'], ['subsidy_officer', 'Subsidy Officer'], ['hr', 'HR'], ['solar_monitor', 'Solar Monitor'], ['general_employee', 'General Employee']];
      async function loadRequests() {
        box.innerHTML = '<div class="v6-muted">Loading pending approvals…</div>';
        try {
          var d = await api('/api/employees/requests');
          var list = (d && d.requests) || [];
          if (!list.length) { box.innerHTML = '<div class="v6-card-title"><h3>Pending approvals</h3><span class="v6-pill p-active">0 waiting</span></div><div class="v6-muted">No new staff requests wait for approval. New employee sign-ups show here.</div>'; return; }
          box.innerHTML = '<div class="v6-card-title"><div><h3>Pending approvals</h3><small>New staff cannot log in until you approve them and pick a role.</small></div><span class="v6-pill p-pending">' + list.length + ' waiting</span></div><div class="v6-rows">' + list.map(function (r) {
            return '<div class="v6-row st-pending"><div class="v6-row-main"><strong>' + esc(r.name) + '</strong><div class="v6-row-meta"><span>' + esc(r.phone) + '</span>' + (r.email ? '<span>' + esc(r.email) + '</span>' : '') + '<span>Requested: ' + esc(r.requested_designation || 'Staff') + '</span><span>Signed up ' + esc(r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : '') + '</span></div></div><div class="v6-row-side"><select class="form-select form-select-sm" id="v6ReqRole_' + Number(r.id) + '" style="width:auto;font-size:.7rem" aria-label="Role for ' + esc(r.name) + '">' + ROLE_OPTIONS.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select><button type="button" class="v6-btn v6-btn-green v6-btn-sm" onclick="v6ApproveReq(' + Number(r.id) + ')"><i class="bi bi-check2"></i>Approve</button><button type="button" class="v6-btn v6-btn-danger v6-btn-sm" onclick="v6RejectReq(' + Number(r.id) + ')">Reject</button></div></div>';
          }).join('') + '</div><div class="v6-muted mt-2">Boss approves and gives one of the 10 roles. Boss always keeps full access.</div>';
        } catch (e) { box.innerHTML = '<div class="v6-muted">Could not load pending approvals: ' + esc((e && e.message) || '') + '</div>'; }
      }
      window.v6ApproveReq = async function (id) {
        var sel = document.getElementById('v6ReqRole_' + id); var workRole = sel ? sel.value : 'field_engineer';
        try { var d = await api('/api/employees/requests/' + id + '/approve', 'PUT', { role: 'employee', work_role: workRole }); if (typeof showToast === 'function') showToast((d && d.message) || 'Staff approved', 'success'); loadRequests(); if (typeof loadRoles === 'function') loadRoles(); }
        catch (e) { if (typeof showToast === 'function') showToast((e && e.message) || 'Could not approve request', 'danger'); }
      };
      window.v6RejectReq = async function (id) {
        if (!confirm('Reject this staff request?')) return;
        try { var d = await api('/api/employees/requests/' + id + '/reject', 'PUT', { review_notes: 'Rejected by boss' }); if (typeof showToast === 'function') showToast((d && d.message) || 'Request rejected', 'success'); loadRequests(); if (typeof loadRoles === 'function') loadRoles(); }
        catch (e) { if (typeof showToast === 'function') showToast((e && e.message) || 'Could not reject request', 'danger'); }
      };
      loadRequests();
    }
  }

  /* ---- Languages: keep the free MyMemory auto-translate button ---- */
  if (page === 'languages.html') {
    var pick = document.getElementById('lgPick');
    var wordsHost = document.getElementById('lgWords');
    if (pick && wordsHost && !document.getElementById('v6AutoTranslate')) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.id = 'v6AutoTranslate'; btn.className = 'v6-btn v6-btn-soft v6-btn-sm w-100 mb-2';
      btn.innerHTML = '<i class="bi bi-translate"></i>Auto-translate empty words (MyMemory, free)';
      btn.onclick = async function () {
        var code = pick.value; if (!code || code === 'en') { if (typeof lgMsg === 'function') lgMsg('lgWordMsg', 'Pick a non-English language first', false); return; }
        var inputs = Array.from(wordsHost.querySelectorAll('input[data-key]')).filter(function (i) { return !i.value.trim(); });
        if (!inputs.length) { if (typeof lgMsg === 'function') lgMsg('lgWordMsg', 'All words already have a translation', true); return; }
        btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Translating ' + inputs.length + ' words...';
        var done = 0, failed = 0;
        for (var i = 0; i < inputs.length; i++) {
          try {
            var r = await api('/api/platform/admin/translate?q=' + encodeURIComponent(inputs[i].dataset.key) + '&to=' + encodeURIComponent(code));
            if (r && r.text) { inputs[i].value = r.text; done++; } else failed++;
          } catch (_) { failed++; }
          btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Translating ' + (i + 1) + ' of ' + inputs.length + '...';
        }
        btn.disabled = false; btn.innerHTML = '<i class="bi bi-translate"></i>Auto-translate empty words (MyMemory, free)';
        if (typeof lgMsg === 'function') lgMsg('lgWordMsg', 'Filled ' + done + ' words' + (failed ? ' · ' + failed + ' could not translate (add them by hand)' : '') + '. Review, then Save words.', done > 0);
      };
      var saveBtn = wordsHost.parentElement && wordsHost.parentElement.querySelector('button[onclick="saveWords()"]');
      if (saveBtn && saveBtn.parentElement) saveBtn.parentElement.insertBefore(btn, saveBtn); else wordsHost.parentElement.appendChild(btn);
    }
  }

  /* ---- Website Settings: Quick admin look switch on the right ---- */
  if (page === 'website-settings.html') {
    var mainWs = document.querySelector('.svw-main');
    if (mainWs) {
      var topWs = mainWs.querySelector('.svw-top');
      var current = function () { return document.documentElement.getAttribute('data-admin-theme') === 'dark' ? 'dark' : 'light'; };
      var rail = document.createElement('div');
      rail.className = 'v6-card mb-3';
      rail.innerHTML = '<div class="v6-card-title"><div><h3>Admin look</h3><small>Default theme for admin pages.</small></div></div><div class="d-flex gap-2"><button type="button" id="v6LookLight" class="v6-btn v6-btn-block' + (current() === 'light' ? ' v6-btn-green' : '') + '" onclick="v6SetLook(\'light\')"><i class="bi bi-sun"></i>Light</button><button type="button" id="v6LookDark" class="v6-btn v6-btn-block' + (current() === 'dark' ? ' v6-btn-green' : '') + '" onclick="v6SetLook(\'dark\')"><i class="bi bi-moon"></i>Dark</button></div><div class="v6-muted mt-2">Top bar sun/moon toggle changes it any time. Boss only.</div>';
      if (topWs && topWs.nextSibling) mainWs.insertBefore(rail, topWs.nextSibling); else mainWs.prepend(rail);
      window.v6SetLook = async function (mode) {
        document.documentElement.setAttribute('data-admin-theme', mode === 'dark' ? 'dark' : 'light');
        try { localStorage.setItem('svAdminTheme', mode); } catch (_) {}
        if (typeof window.svAdminRefreshThemeIcons === 'function') window.svAdminRefreshThemeIcons();
        var l = document.getElementById('v6LookLight'), d = document.getElementById('v6LookDark');
        if (l) l.classList.toggle('v6-btn-green', mode === 'light'); if (d) d.classList.toggle('v6-btn-green', mode === 'dark');
        try { await api('/api/site-settings/admin', 'PUT', { key: 'admin_theme', value: mode }); if (typeof showToast === 'function') showToast('Admin theme saved', 'success'); } catch (e) { if (typeof showToast === 'function') showToast((e && e.message) || 'Could not save theme', 'danger'); }
      };
    }
  }
})();
