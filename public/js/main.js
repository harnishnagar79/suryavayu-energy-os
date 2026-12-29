// ============================================
// SHARED FRONTEND JS — public/js/main.js
// Included on EVERY page
// HOW TO ADD A NEW FUNCTION: Just add it here
// ============================================

function escapeHtml(value) {return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let csrfToken = null, csrfPromise = null;
async function getCsrfToken() {
  if(csrfToken)return csrfToken;
  if(!csrfPromise)csrfPromise=fetch('/api/auth/csrf',{credentials:'same-origin'}).then(async res=>{if(!res.ok)throw new Error('Unable to initialize a secure session');const data=await res.json();csrfToken=data.csrfToken;return csrfToken;}).finally(()=>{csrfPromise=null;});
  return csrfPromise;
}

// ── API HELPER ───────────────────────────────
// Use this to call any backend API endpoint
// Example: const data = await api('/api/bookings', 'POST', { service: 'Solar' });
async function api(url, method = 'GET', body = null) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    signal: controller.signal
  };
  if(!['GET','HEAD'].includes(method.toUpperCase()))options.headers['X-CSRF-Token']=await getCsrfToken();
  if (body) options.body = JSON.stringify(body);
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await res.json() : { error: await res.text() };
    if(payload.csrfToken)csrfToken=payload.csrfToken;
    if(payload.code==='CSRF_INVALID')csrfToken=null;
    if (!res.ok) throw new Error(payload.error || payload.message || `Request failed (${res.status})`);
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The request timed out. Please try again.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

// ── CURRENT USER ─────────────────────────────
let CU = null; // Stores logged-in user info

// Load user on every page load
async function loadCurrentUser() {
  try {
    const data = await api('/api/auth/me');
    CU = data.user || null;
    updateNavForUser();
  } catch (error) {
    CU = null;
    console.warn('[SuryaVayu] Could not load session:', error.message);
  }
  return CU;
}

// ── NAVBAR UPDATE ─────────────────────────────
function isSubpage() {
  return location.pathname.includes('/pages/');
}

function pageUrl(file) {
  return `${isSubpage() ? '../' : ''}${file}`;
}

function updateNavForUser() {
  const loginBtn  = document.getElementById('loginBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const adminBtn  = document.getElementById('adminBtn');
  const dashBtn   = document.getElementById('dashBtn');
  const base = isSubpage() ? '' : 'pages/';

  if (!CU) {
    if (loginBtn) { loginBtn.textContent = LANG[curLang].login; loginBtn.href = base + 'login.html'; loginBtn.classList.remove('d-none'); }
    if (logoutBtn) logoutBtn.classList.add('d-none');
    if (adminBtn) adminBtn.style.display = 'none';
    if (dashBtn) dashBtn.style.display = 'none';
    return;
  }

  const isStaff = CU.role === 'boss' || CU.role === 'employee';
  if (loginBtn) {
    loginBtn.textContent = (CU.name || 'Account').split(' ')[0];
    loginBtn.href = pageUrl(isStaff ? 'pages/admin.html' : 'pages/dashboard.html');
  }
  if (logoutBtn) logoutBtn.classList.remove('d-none');
  if (adminBtn) adminBtn.style.display = isStaff ? 'block' : 'none';
  if (dashBtn) dashBtn.style.display = (CU.role === 'customer') ? 'block' : 'none';
}

// ── SHARED NAVBAR ──────────────────────────────
// One navbar component reused across all public/marketing pages
// (Dashboard and Admin keep their own dedicated app-shell top bars).
const NAV_LINKS = [
  { key: 'home',       label: 'Home',       file: 'index.html' },
  { key: 'calculator', label: 'Calculator', file: 'pages/calculator.html' },
  { key: 'subsidy',    label: 'Subsidy',    file: 'pages/subsidy.html' },
  { key: 'booking',    label: 'Book Visit', file: 'pages/booking.html' },
  { key: 'emi',        label: 'EMI/Pay',    file: 'pages/emi.html' },
  { key: 'service',    label: 'Service',    file: 'pages/service.html' },
  { key: 'support',    label: 'Support',    file: 'pages/support.html' }
];

const SV_LOGO_SVG = (size = 34) => `<span class="sv-logo-badge" style="width:${size}px;height:${size}px"><svg viewBox="0 0 24 24" width="${Math.round(size*0.62)}" height="${Math.round(size*0.62)}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="#fff" stroke="none"/><path d="M12 2.2v2.3M12 19.5v2.3M2.2 12h2.3M19.5 12h2.3M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6"/></svg></span>`;
function languageOptions() {
  const langs = (window.PLATFORM_LANGS && window.PLATFORM_LANGS.length) ? window.PLATFORM_LANGS : [{ code: 'en', name: 'English' }, { code: 'hi', name: 'Hindi' }, { code: 'gu', name: 'Gujarati' }];
  return langs.filter(l => l.enabled !== false).map(l => `<option value="${escapeHtml(l.code)}">${escapeHtml(l.name)}</option>`).join('');
}
async function loadPlatformLanguages() {
  try {
    const data = await api('/api/platform/languages');
    if (data && Array.isArray(data.languages) && data.languages.length) {
      window.PLATFORM_LANGS = data.languages;
      window.PLATFORM_TRANSLATIONS = data.translations || {};
      for (const l of data.languages) {
        if (!LANG[l.code]) LANG[l.code] = {};
        if (l.words) Object.assign(LANG[l.code], l.words);
      }
      if (!data.languages.some(l => l.code === curLang)) curLang = 'en';
      const sel = document.getElementById('langSel');
      if (sel) { sel.innerHTML = languageOptions(); sel.value = curLang; }
      for (const sel2 of document.querySelectorAll('.sv-lang-select')) { sel2.innerHTML = languageOptions(); sel2.value = curLang; }
    }
  } catch (_) { /* offline fallback: built-in English/Hindi/Gujarati */ }
  applyFooterLanguages();
}
function applyFooterLanguages() {
  const langs = (window.PLATFORM_LANGS && window.PLATFORM_LANGS.length) ? window.PLATFORM_LANGS.filter(l => l.enabled !== false) : [{ code: 'en', name: 'English' }, { code: 'hi', name: 'Hindi' }, { code: 'gu', name: 'Gujarati' }];
  document.querySelectorAll('.sv-lang').forEach(el => {
    el.innerHTML = '<span>Language:</span>' + langs.map(l => `<button type="button" class="sv-lang-btn${l.code === curLang ? ' active' : ''}" data-lang-code="${escapeHtml(l.code)}" onclick="changeLang('${escapeHtml(l.code)}')">${escapeHtml(l.name)}</button>`).join('');
  });
}
function renderPublicFooter() {
  const mount = document.getElementById('footerMount');
  if (!mount) return;
  const base = isSubpage() ? '../' : '';
  mount.innerHTML = `<footer class="sv3-footer"><div class="container"><div class="d-flex flex-wrap justify-content-between gap-3 pb-3" style="border-bottom:1px solid rgba(255,255,255,.12)"><div><a href="${base}index.html" class="sv3-brand text-white">${SV_LOGO_SVG(30)}<span>SURYAVAYU</span></a><p class="small mb-0 mt-2" style="max-width:560px;color:#9fb7aa">Rooftop solar for Gujarat homes. Illustrative stock imagery does not show completed SuryaVayu work or verified hardware. Service area and warranty terms require confirmation.</p></div><div class="d-flex flex-wrap gap-3 small"><a href="${base}index.html">Home</a><a href="${base}pages/calculator.html">Calculator</a><a href="${base}pages/subsidy.html">Subsidy</a><a href="${base}pages/booking.html">Book Visit</a><a href="${base}pages/emi.html">EMI/Pay</a><a href="${base}pages/service.html">Service</a><a href="${base}pages/support.html">Support</a></div></div><div class="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-3 small" style="color:#8fa69a"><span>&copy; 2026 SuryaVayu &middot; All Rights Reserved.</span><span>Ahmedabad &middot; Gujarat &middot; India</span><div class="sv-lang" aria-label="Language"></div></div></div></footer>`;
  applyFooterLanguages();
}
function renderNavbar() {
  const mount = document.getElementById('navbarMount');
  if (!mount) return;
  const subpage = isSubpage();
  const base = subpage ? '../' : '';
  const currentFile = (location.pathname.split('/').pop() || 'index.html');
  const linksHtml = NAV_LINKS.map(l => {
    const fileOnly = l.file.split('/').pop();
    const active = fileOnly === currentFile ? ' active' : '';
    return `<a class="sv3-link${active}" href="${base}${l.file}" data-lang="${l.key}">${LANG[curLang][l.key] || l.label}</a>`;
  }).join('');
  mount.innerHTML = `
    <div class="sv3-top"><div class="container d-flex flex-wrap justify-content-between align-items-center gap-2">
      <div class="d-flex flex-wrap align-items-center gap-3"><a href="tel:+919484855042"><i class="bi bi-telephone-fill"></i>+91 94848 55042</a><a href="mailto:office@suryavayu.com"><i class="bi bi-envelope-fill"></i>office@suryavayu.com</a></div>
      <div class="d-flex flex-wrap align-items-center gap-3"><span><i class="bi bi-geo-alt-fill"></i>Ahmedabad, Gujarat</span><span><i class="bi bi-clock-fill"></i>Mon to Sat 9 AM to 7 PM</span></div>
    </div></div>
    <header class="sv3-header"><nav class="container sv3-nav" aria-label="Main navigation">
      <a class="sv3-brand" href="${base}index.html" aria-label="SuryaVayu home">${SV_LOGO_SVG(38)}<span>SURYAVAYU</span></a>
      <button class="sv3-toggle d-lg-none" type="button" aria-label="Open menu" onclick="document.getElementById('sv3Menu').classList.toggle('open')"><i class="bi bi-list"></i></button>
      <div class="sv3-menu" id="sv3Menu">
        <div class="sv3-links">${linksHtml}
          <a class="sv3-link d-none" id="adminBtn" href="${base}pages/admin.html">Admin</a>
          <a class="sv3-link d-none" id="dashBtn" href="${base}pages/dashboard.html">Dashboard</a>
        </div>
        <div class="sv3-actions">
          <select class="form-select form-select-sm sv-lang-select" id="langSel" aria-label="Language" onchange="changeLang(this.value)">${languageOptions()}</select>
          <a class="sv3-signin" id="loginBtn" href="${base}pages/login.html" data-lang="login">Sign in</a>
          <button class="sv3-signin d-none" id="logoutBtn" onclick="logout()" data-lang="logout">Logout</button>
          <a class="sv3-cta" href="${base}pages/booking.html"><i class="bi bi-calendar2-check"></i>Book site visit</a>
        </div>
      </div>
    </nav></header>`;
  const langSel = document.getElementById('langSel');
  if (langSel) langSel.value = curLang;
  setLang(curLang);
  applyFooterLanguages();
  if (CU) updateNavForUser();
}

// ── LOGOUT ────────────────────────────────────
async function logout() {
  try {
    await api('/api/auth/logout', 'POST');
  } catch (error) {
    console.warn('[SuryaVayu] Logout request failed:', error.message);
  } finally {
    CU = null;
    window.location.href = pageUrl('pages/login.html');
  }
}

// ── TOAST NOTIFICATION ────────────────────────
// Usage: showToast('Booking saved!', 'success')
// Types: success | danger | warning | info
function showToast(message, type = 'success') {
  let toast = document.getElementById('liveToast');
  let body = document.getElementById('toastBody');
  if (!toast || !body) {
    const host = document.createElement('div');
    host.className = 'toast-container position-fixed top-0 end-0 p-3';
    host.innerHTML = '<div id="liveToast" class="toast align-items-center shadow-lg border-0" role="status" aria-live="polite"><div class="d-flex"><div id="toastBody" class="toast-body d-flex align-items-center"></div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button></div></div>';
    document.body.appendChild(host);
    toast = host.querySelector('#liveToast');
    body = host.querySelector('#toastBody');
  }
  const icons = {
    success: '<i class="bi bi-check-circle-fill text-white fs-5 me-2"></i>',
    danger: '<i class="bi bi-exclamation-octagon-fill text-white fs-5 me-2"></i>',
    warning: '<i class="bi bi-exclamation-triangle-fill text-dark fs-5 me-2"></i>',
    info: '<i class="bi bi-info-circle-fill text-white fs-5 me-2"></i>'
  };
  type=['success','danger','warning','info'].includes(type)?type:'info';
  body.innerHTML = `${icons[type] || ''}<span></span>`;
  body.querySelector('span').textContent=String(message ?? '');
  toast.className = `toast align-items-center text-bg-${type} border-0 shadow-lg`;
  const bsToast = new bootstrap.Toast(toast, { delay: 3500 });
  bsToast.show();
}

window.addEventListener('unhandledrejection', event => {
  const message = event.reason?.message || 'Something went wrong. Please try again.';
  showToast(message, 'danger');
  console.error('[SuryaVayu] Unhandled promise rejection:', event.reason);
});

window.addEventListener('error', event => {
  console.error('[SuryaVayu] Frontend error:', event.error || event.message);
});

// ── LANGUAGE SYSTEM ───────────────────────────
const LANG = {
  en: {
    home:'Home', calculator:'Calculator', packages:'Packages', monitoring:'Monitoring', process:'Process', subsidy:'Subsidy', booking:'Book Visit', emi:'EMI/Pay', service:'Service', support:'Support',
    login:'Login', logout:'Logout', admin:'Admin', dashboard:'Dashboard', freeQuote:'Free Quote',
    getFreeAudit:'Get Free Audit', fullName:'Full Name', mobileNumber:'Mobile Number', email:'Email', state:'State',
    submit:'Submit', bookVisit:'Book a Free Visit', bookService:'Book Service', requestType:'Request Type',
    describeIssue:'Describe the Issue', address:'Address', preferredDate:'Preferred Date', preferredTime:'Preferred Time',
    myServiceRequests:'My Service Requests & History', noRequestsYet:'No service requests yet',
    calcMonthlyBill:'Monthly Electricity Bill', calcState:'Select State', calcButton:'Calculate My Savings',
    required:'Required', enterValidPhone:'Enter a valid 10-digit mobile number', enterValidEmail:'Enter a valid email address'
  },
  hi: {
    home:'होम', calculator:'कैलकुलेटर', packages:'पैकेज', monitoring:'मॉनिटरिंग', process:'प्रक्रिया', subsidy:'सब्सिडी', booking:'बुकिंग', emi:'EMI', service:'सर्विस', support:'सपोर्ट',
    login:'लॉगिन', logout:'लॉगआउट', admin:'एडमिन', dashboard:'डैशबोर्ड', freeQuote:'मुफ्त कोटेशन',
    getFreeAudit:'मुफ्त ऑडिट पाएं', fullName:'पूरा नाम', mobileNumber:'मोबाइल नंबर', email:'ईमेल', state:'राज्य',
    submit:'सबमिट करें', bookVisit:'मुफ्त विज़िट बुक करें', bookService:'सर्विस बुक करें', requestType:'अनुरोध प्रकार',
    describeIssue:'समस्या बताएं', address:'पता', preferredDate:'पसंदीदा तारीख', preferredTime:'पसंदीदा समय',
    myServiceRequests:'मेरे सर्विस अनुरोध और इतिहास', noRequestsYet:'अभी तक कोई सर्विस अनुरोध नहीं',
    calcMonthlyBill:'मासिक बिजली बिल', calcState:'राज्य चुनें', calcButton:'मेरी बचत की गणना करें',
    required:'आवश्यक', enterValidPhone:'एक वैध 10-अंकीय मोबाइल नंबर दर्ज करें', enterValidEmail:'एक वैध ईमेल पता दर्ज करें'
  },
  gu: {
    home:'હોમ', calculator:'કેલ્ક્યુ.', packages:'પેકેજ', monitoring:'મોનિટરિંગ', process:'પ્રક્રિયા', subsidy:'સબસિડી', booking:'બુકિંગ', emi:'EMI', service:'સર્વિસ', support:'સપોર્ટ',
    login:'લૉગિન', logout:'સાઇન આઉટ', admin:'એડ્મિન', dashboard:'ડેશબોર્ડ', freeQuote:'મફત ભાવ',
    getFreeAudit:'મફત ઓડિટ મેળવો', fullName:'પૂરું નામ', mobileNumber:'મોબાઇલ નંબર', email:'ઇમેઇલ', state:'રાજ્ય',
    submit:'સબમિટ કરો', bookVisit:'મફત મુલાકાત બુક કરો', bookService:'સર્વિસ બુક કરો', requestType:'વિનંતી પ્રકાર',
    describeIssue:'સમસ્યાનું વર્ણન કરો', address:'સરનામું', preferredDate:'પસંદગીની તારીખ', preferredTime:'પસંદગીનો સમય',
    myServiceRequests:'મારી સર્વિસ વિનંતીઓ અને ઇતિહાસ', noRequestsYet:'હજુ સુધી કોઈ સર્વિસ વિનંતી નથી',
    calcMonthlyBill:'માસિક વીજળી બિલ', calcState:'રાજ્ય પસંદ કરો', calcButton:'મારી બચતની ગણતરી કરો',
    required:'જરૂરી', enterValidPhone:'માન્ય 10-અંકનો મોબાઇલ નંબર દાખલ કરો', enterValidEmail:'માન્ય ઇમેઇલ સરનામું દાખલ કરો'
  }
};

let curLang = localStorage.getItem('sv_lang') || 'en';

function changeLang(lang) {
  setLang(lang);
  showToast(lang === 'en' ? 'English' : lang === 'hi' ? 'हिंदी' : 'ગુજરાતી', 'info');
}

function setLang(lang) {
  curLang = lang;
  localStorage.setItem('sv_lang', lang);
  // Re-translate every tagged element on the page (navbar links, form labels, buttons, etc.)
  document.querySelectorAll('[data-lang]').forEach(el => {
    const key = el.getAttribute('data-lang');
    if (LANG[lang] && LANG[lang][key]) {
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.setAttribute('placeholder', LANG[lang][key]);
      else el.textContent = LANG[lang][key];
    }
  });
  const langSel = document.getElementById('langSel');
  if (langSel) langSel.value = lang;
  if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('sv:langchange', { detail: { lang } }));
  }
}

// ── EMI CALCULATOR ────────────────────────────
function calcEMI() {
  const el=id=>document.getElementById(id),P=Number(el('loanAmt')?.value??300000),n=Number(el('tenure')?.value??36),rate=Number(el('annualRate')?.value??7.5);
  if(!Number.isFinite(P)||P<0||!Number.isInteger(n)||n<1||!Number.isFinite(rate)||rate<0||rate>100){if(el('emiResult'))el('emiResult').textContent='Check inputs';return;}
  const r=rate/1200,emi=r===0?P/n:P*r/(1-Math.pow(1+r,-n)),total=emi*n;
  if(el('emiResult'))el('emiResult').textContent='₹'+Math.round(emi).toLocaleString('en-IN');
  if(el('totalPay'))el('totalPay').textContent='₹'+Math.round(total).toLocaleString('en-IN');
  if(el('totalInterest'))el('totalInterest').textContent='₹'+Math.round(total-P).toLocaleString('en-IN');
}

// ── SOLAR CALCULATOR ─────────────────────────
const TARIFFS = [5.50, 7.50, 6.00, 6.50, 4.50];
function calcSolar() {
  const bill = parseFloat(document.getElementById('monthlyBill')?.value) || 0;
  if (!bill) return;
  const si   = document.getElementById('stateSelect')?.selectedIndex || 0;
  const tar  = TARIFFS[si];
  const units = bill / tar;
  const kw   = Math.max(1, Math.ceil(units / (5.5 * 30 * 0.78)));
  const cost = kw * 55000;
  const sub  = Math.min(kw,2)*30000+Math.min(Math.max(kw-2,0),1)*18000;
  const net  = cost - sub;
  const save = Math.min(units, kw * 5.5 * 30 * 0.78) * tar;
  const roi  = save > 0 ? (net / (save * 12)).toFixed(1) : '--';
  const set = (id, v) => { const e = document.getElementById(id); if(e) e.textContent = v; };
  set('resSize',  kw + ' kW');
  set('resSave',  '₹' + Math.round(save).toLocaleString('en-IN'));
  set('resROI',   roi + ' yrs');
  set('resCost',  '₹' + (net/100000).toFixed(1) + 'L');
  set('resSub',   '₹' + sub.toLocaleString('en-IN'));
  set('res25', 'Site forecast required');
  document.getElementById('calcResults')?.classList.remove('d-none');
}

// ── TIME-OF-DAY GREETING & ATMOSPHERIC ENGINE ────────────────
function initTimeOfDayGreeting() {
  const hour = new Date().getHours();
  let greeting = '';
  let subtitle = '';
  let timeIcon = '';

  if (hour >= 5 && hour < 12) {
    greeting = 'Good morning ☀️';
    subtitle = 'Start your day with clean energy.';
    timeIcon = 'bi-brightness-alt-high-fill text-warning';
  } else if (hour >= 12 && hour < 17) {
    greeting = 'Good afternoon ☀️';
    subtitle = 'See how much solar energy your system can generate.';
    timeIcon = 'bi-sun-fill text-warning';
  } else if (hour >= 17 && hour < 21) {
    greeting = 'Good evening 🌅';
    subtitle = "See today's energy generated and savings.";
    timeIcon = 'bi-sunset-fill text-warning-emphasis';
  } else {
    greeting = 'Good evening 🌙';
    subtitle = "Explore tomorrow's clean-energy potential.";
    timeIcon = 'bi-moon-stars-fill text-info';
  }

  const greetEl = document.getElementById('dayGreeting');
  if (greetEl) greetEl.innerHTML = `<span class="${timeIcon} me-2"></span>${greeting}`;

  const subEl = document.getElementById('daySubtitle');
  if (subEl) subEl.textContent = subtitle;

  const badgeEl = document.getElementById('dayBadge');
  if (badgeEl) {
    badgeEl.innerHTML = `<i class="bi ${timeIcon} me-1"></i><span>${greeting.split(' ')[1] || 'Daylight'} Mode &bull; ${subtitle}</span>`;
  }
}

// ── REAL-TIME IOT TELEMETRY STREAM & UPDATER ───────────────
let iotEventSource = null;
function initRealtimeIotStream(onUpdate) {
  if(!CU){startIotPolling(onUpdate);return;}
  if (window.EventSource) {
    try {
      iotEventSource = new EventSource('/api/iot/stream');
      iotEventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.telemetry) {
            updateIotDom(data.telemetry, data.mode);
            if (typeof onUpdate === 'function') onUpdate(data.telemetry, data.mode);
          }
        } catch (e) {}
      };
      iotEventSource.onerror = () => {
        // SSE disconnected, fallback to smart polling
        if (iotEventSource) {
          iotEventSource.close();
          iotEventSource = null;
        }
        startIotPolling(onUpdate);
      };
      return;
    } catch (e) {}
  }
  startIotPolling(onUpdate);
}

function startIotPolling(onUpdate) {
  if (window._svIotPoller) return;
  const poll = async () => {
    try {
      const data = await api(CU ? '/api/iot/live' : '/api/iot/demo');
      if(data && !data.telemetry)updateIotDom({},data.mode);
      if (data && data.telemetry) {
        updateIotDom(data.telemetry, data.mode);
        if (typeof onUpdate === 'function') onUpdate(data.telemetry, data.mode);
      }
    } catch (e) {}
  };
  poll();
  window._svIotPoller = setInterval(poll, 4000);
}

function updateIotDom(t, mode) {
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  const measurement=(value,unit)=>value===null||value===undefined||!Number.isFinite(Number(value))?'Not measured':`${value} ${unit}`;
  for(const [id,key,unit] of [['iotPower','power_kw','kW'],['iotEnergyToday','energy_today_kwh','kWh'],['iotConsumption','home_consumption_kw','kW'],['iotExport','grid_export_kw','kW'],['iotImport','grid_import_kw','kW'],['iotBattery','battery_soc','%'],['iotVoltage','voltage','V'],['iotCurrent','current_amps','A'],['iotPanelTemp','panel_temp','°C'],['iotInverterTemp','inverter_temp','°C']])set(id,measurement(t[key],unit));
  set('iotSavingsToday','Not calculated'); // Yield alone does not establish actual bill savings.

  const modeBadge = document.getElementById('iotModeBadge');
  if (modeBadge) {
    if (mode === 'hardware') {
      modeBadge.className = 'badge bg-success bg-opacity-25 text-success border border-success';
      modeBadge.innerHTML = '<i class="bi bi-cpu-fill me-1"></i>Recorded hardware telemetry';
    } else {
      modeBadge.className = 'badge bg-warning bg-opacity-25 text-warning border border-warning';
      modeBadge.innerHTML = '<i class="bi bi-activity me-1"></i>Demo IoT Simulation (Diurnal Sun Curve)';
    }
  }
}

// ── SOLAR SYSTEM RECOMMENDER QUIZ ──────────────────────────
function evaluateSolarQuiz(answers) {
  const { property, bill, powerCuts, backup, roof } = answers;

  let title = '';
  let badge = '';
  let reason = '';
  let capacityEst = '3 kW to 5 kW';
  let subsidyEligible = true;

  if (property === 'farm' || powerCuts === 'high' && backup === 'yes') {
    title = 'SuryaVayu Hybrid / Off-Grid Energy Storage';
    badge = 'HYBRID OR OFF-GRID SYSTEM';
    reason = 'Your requirement demands uninterrupted power backup during grid outages. A hybrid setup combines solar modules with high-density LiFePO4 battery storage, maintaining critical lighting, refrigeration, and pump loads even when the DISCOM grid goes dark.';
    capacityEst = '5 kW to 10 kW + 10 kWh Battery';
  } else if (property === 'factory' || bill > 25000) {
    title = 'SuryaVayu Commercial High-Yield Solar Array';
    badge = 'COMMERCIAL ON-GRID PV';
    reason = 'With high monthly electricity tariffs, commercial on-grid solar delivers the fastest payback (2.8 to 3.5 years). High-efficiency bifacial panels generate daytime power directly displacing expensive commercial tariff slabs.';
    capacityEst = '15 kW to 50 kW Industrial Setup';
    subsidyEligible = false;
  } else if (roof === 'large' && (property === 'farm' || property === 'office')) {
    title = 'Surya + Vayu Hybrid Clean Energy System';
    badge = 'SOLAR + WIND HYBRID';
    reason = 'Open space alone cannot establish wind feasibility. A specialist must measure the local wind resource and assess turbine, structure and permissions. SuryaVayu currently provides solar planning and does not verify wind output or round-the-clock supply.';
    capacityEst = '5 kW Solar + 2 kW Micro Wind';
  } else {
    // Default Residential / Office On-Grid
    title = 'SuryaVayu High-Efficiency On-Grid Rooftop Solar';
    badge = 'ON-GRID ROOFTOP SOLAR';
    reason = 'Best economic return with zero battery maintenance overhead. Directly connects to your local DISCOM with bidirectional net-metering. Exports excess daytime solar units to slash your bill by up to 90%, backed by the PM Surya Ghar ₹78,000 direct subsidy.';
    capacityEst = '3 kW to 5 kW Residential Array';
  }

  return { title, badge, reason, capacityEst, subsidyEligible };
}

// ── LEAD SUBMISSION HELPER ──────────────────────────────────
async function submitLead(event) {
  if (event) event.preventDefault();
  const name = document.getElementById('leadName')?.value;
  const phone = document.getElementById('leadPhone')?.value;
  const email = document.getElementById('leadEmail')?.value;
  const state = document.getElementById('leadState')?.value || 'Gujarat';

  if (!name || !phone) {
    showToast('Please enter your full name and 10-digit mobile number', 'warning');
    return;
  }

  try {
    const res = await api('/api/leads', 'POST', { name, phone, email, state });
    showToast(res.message || 'Audit request received! Our solar engineers will call you within 24 hours.', 'success');
    const form = document.getElementById('leadForm');
    if (form) form.reset();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

// ── INIT ON EVERY PAGE ────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  document.documentElement.classList.add('js-ready');
  renderNavbar();
  renderPublicFooter();
  loadPlatformLanguages().then(() => { renderNavbar(); renderPublicFooter(); });
  loadCurrentUser().then(()=>{
    if(document.getElementById('iotPower')||document.getElementById('flowSolarVal'))initRealtimeIotStream();
  });
  initTimeOfDayGreeting();

  // If telemetry elements exist on current page, start live telemetry sync


  if (new URLSearchParams(window.location.search).get('welcome') === '1') {
    window.setTimeout(() => showToast('Welcome to SuryaVayu — explore plans, pricing, and savings before booking.', 'success'), 350);
    window.history.replaceState({}, document.title, window.location.pathname);
  }
  document.querySelectorAll('form[data-validate]').forEach(form => {
    form.addEventListener('submit', event => {
      if (!form.checkValidity()) {
        event.preventDefault();
        event.stopPropagation();
      }
      form.classList.add('was-validated');
    });
  });
});


// Small DOM helpers used by operational views; values are always inert text.
function svNode(tag,className='',text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined&&text!==null)node.textContent=String(text);return node;}
function svButton(label,action){const button=svNode('button','btn btn-sm btn-outline-primary',label);button.type='button';button.addEventListener('click',event=>{event.preventDefault();Promise.resolve().then(action).catch(error=>showToast(error.message||'Operation failed','danger'));});return button;}
function svTableRow(host,values){const row=svNode('tr');for(const value of values){const cell=svNode('td');if(value instanceof Node)cell.append(value);else cell.textContent=value==null?'':String(value);row.append(cell);}host.append(row);return row;}
function svRecordCard(host,title,lines){const card=svNode('article','p-3 rounded-3 border bg-light mb-2');card.append(svNode('strong','d-block',title));for(const line of lines)if(line!==undefined&&line!==null&&line!=='')card.append(svNode('p','small text-muted mb-1',line));host.append(card);return card;}
