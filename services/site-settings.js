// Public website content settings stored in site_settings and edited by the boss only.
const db = require('../config/db');
const docs = require('./documents');

const DEFAULTS = {
  // Site text
  company_name: 'SuryaVayu',
  tagline: 'Rooftop solar for Gujarat homes',
  hero_heading: 'Power your home with clean solar energy',
  hero_subline: 'From roof check to installation, net meter and live panel monitoring. We handle your solar journey in one place and help you claim the PM Surya Ghar subsidy.',
  hero_cta: 'Get my free solar plan',
  phone: '+91 94848 55042',
  email: 'office@suryavayu.com',
  address: 'Ahmedabad, Gujarat',
  office_hours: 'Mon to Sat 9 AM to 7 PM',
  footer_text: 'Rooftop solar for Gujarat homes. Illustrative stock imagery does not show completed SuryaVayu work or verified hardware. Service area and warranty terms require confirmation.',
  page_home_description: 'SuryaVayu helps Gujarat homes and businesses plan, install and monitor rooftop solar with PM Surya Ghar subsidy help, clear package prices and live panel monitoring.',
  page_calculator_description: 'Move the units or bill amount. See your saving, system size and PM Surya Ghar subsidy in one place.',
  page_subsidy_description: 'We check your papers, apply on the national portal, coordinate the DISCOM inspection and help you track the subsidy credit.',
  page_service_description: 'Cleaning, inverter checks and yearly AMC plans by trained technicians. Visit charges are confirmed before we start.',
  page_booking_description: 'Your company reviews and assigns the visit; specialist qualifications and inspection scope must be confirmed separately — subject to the installer’s confirmed terms and fees.',
  page_support_description: 'Need help with your solar system, PM Surya Ghar subsidy, site visit booking, or billing? Submit a ticket below or track an existing request with your mobile number.',
  page_emi_description: 'Book a free site visit and our team will confirm your system size, subsidy and finance options.',
  // Prices
  package_1_name: 'Starter Residence',
  package_2_name: 'Family Saver Plus',
  package_3_name: 'Commercial Enterprise',
  package_1_price: '65000',
  package_2_price: '141000',
  package_3_price: '225000',
  per_kw_price: '62000',
  emi_interest_rate_12: '9.5',
  emi_interest_rate_36: '8.55',
  emi_interest_rate_60: '9.7',
  emi_default_down_pct: '10',
  service_visit_charge: '0',
  service_cleaning_price: '499',
  service_inverter_price: '699',
  service_amc_basic_price: '2999',
  service_amc_plus_price: '4999',
  service_amc_pro_price: '7999',
  audit_price: '0',
  // Website switches
  show_packages: '1',
  show_monitoring: '1',
  show_audit_form: '1',
  show_language_selector: '1',
  admin_theme: 'light',
  // Photos
  hero_image: 'img/home-hero.jpg',
  installation_photo_1: 'img/home-hero.jpg',
  installation_photo_2: 'img/home-worker.jpg',
  installation_photo_3: 'img/home-rooftop.jpg',
  installation_photo_4: 'img/home-evening.jpg',
  installation_photo_5: 'img/home-panels.jpg'
};

const META = {
  company_name: { label: 'Company name', group: 'Site text', max: 80 },
  tagline: { label: 'Tagline', group: 'Site text', max: 160 },
  hero_heading: { label: 'Home hero heading', group: 'Site text', max: 160 },
  hero_subline: { label: 'Home hero sub-line', group: 'Site text', max: 500 },
  hero_cta: { label: 'Hero button text', group: 'Site text', max: 60 },
  phone: { label: 'Phone number', group: 'Site text', format: 'phone', max: 30 },
  email: { label: 'Email', group: 'Site text', format: 'email', max: 120 },
  address: { label: 'Address', group: 'Site text', max: 160 },
  office_hours: { label: 'Office hours', group: 'Site text', max: 100 },
  footer_text: { label: 'Footer text', group: 'Site text', max: 500 },
  page_home_description: { label: 'Home page description', group: 'Site text', max: 300 },
  page_calculator_description: { label: 'Calculator page description', group: 'Site text', max: 300 },
  page_subsidy_description: { label: 'Subsidy page description', group: 'Site text', max: 300 },
  page_service_description: { label: 'Service page description', group: 'Site text', max: 300 },
  page_booking_description: { label: 'Booking page description', group: 'Site text', max: 300 },
  page_support_description: { label: 'Support page description', group: 'Site text', max: 300 },
  page_emi_description: { label: 'EMI page description', group: 'Site text', max: 300 },
  package_1_name: { label: '1 kW package name', group: 'Prices', max: 80 },
  package_2_name: { label: '3 kW package name', group: 'Prices', max: 80 },
  package_3_name: { label: '5 kW package name', group: 'Prices', max: 80 },
  package_1_price: { label: '1 kW package price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 10000000 },
  package_2_price: { label: '3 kW package price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 10000000 },
  package_3_price: { label: '5 kW package price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 10000000 },
  per_kw_price: { label: 'Price per kW', group: 'Prices', unit: '₹/kW', type: 'number', min: 1, max: 1000000 },
  emi_interest_rate_12: { label: 'EMI interest, 12 months', group: 'Prices', unit: '%', type: 'number', min: 0, max: 50 },
  emi_interest_rate_36: { label: 'EMI interest, 36 months', group: 'Prices', unit: '%', type: 'number', min: 0, max: 50 },
  emi_interest_rate_60: { label: 'EMI interest, 60 months', group: 'Prices', unit: '%', type: 'number', min: 0, max: 50 },
  emi_default_down_pct: { label: 'EMI default down payment', group: 'Prices', unit: '%', type: 'number', min: 0, max: 100 },
  service_visit_charge: { label: 'Service visit charge', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 1000000 },
  service_cleaning_price: { label: 'Panel cleaning price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 1000000 },
  service_inverter_price: { label: 'Inverter check price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 1000000 },
  service_amc_basic_price: { label: 'AMC Basic yearly price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 1000000 },
  service_amc_plus_price: { label: 'AMC Plus yearly price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 1000000 },
  service_amc_pro_price: { label: 'AMC Pro yearly price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 1000000 },
  audit_price: { label: 'Solar audit price', group: 'Prices', unit: '₹', type: 'number', min: 0, max: 1000000 },
  show_packages: { label: 'Packages section', group: 'Website switches', type: 'boolean' },
  show_monitoring: { label: 'Monitoring section', group: 'Website switches', type: 'boolean' },
  show_audit_form: { label: 'Audit form on home', group: 'Website switches', type: 'boolean' },
  show_language_selector: { label: 'Language selector', group: 'Website switches', type: 'boolean' },
  admin_theme: { label: 'Admin panel default theme', group: 'Website switches', type: 'select', options: ['light', 'dark'] },
  hero_image: { label: 'Hero image', group: 'Photos', type: 'image' },
  installation_photo_1: { label: 'Installation photo 1 (gallery main)', group: 'Photos', type: 'image' },
  installation_photo_2: { label: 'Installation photo 2 (team at work)', group: 'Photos', type: 'image' },
  installation_photo_3: { label: 'Installation photo 3 (full rooftop)', group: 'Photos', type: 'image' },
  installation_photo_4: { label: 'Installation photo 4 (evening output)', group: 'Photos', type: 'image' },
  installation_photo_5: { label: 'Installation photo 5 (panel close-up)', group: 'Photos', type: 'image' }
};
const KEYS = Object.keys(DEFAULTS);
const IMAGE_URL = /^\/api\/site-settings\/photo\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/;
const groups = ['Site text', 'Prices', 'Website switches', 'Photos'];

function bad(message, status = 400) { const e = new Error(message); e.status = status; return e; }

function validateValue(key, raw) {
  const m = META[key];
  if (!m) throw bad('Unknown setting');
  if (m.type === 'boolean') return raw === true || raw === 1 || raw === '1' || raw === 'true' || raw === 'on' ? '1' : '0';
  if (m.type === 'select') {
    const value = String(raw == null ? '' : raw).trim();
    if (!m.options.includes(value)) throw bad(m.label + ' must be one of: ' + m.options.join(', '));
    return value;
  }
  if (raw === undefined || raw === null || typeof raw === 'object') throw bad('Enter a valid value for ' + m.label);
  const value = String(raw).trim();
  if (!value) throw bad(m.label + ' is required');
  if (value.length > (m.max || 500) || /[<>\u0000-\u001f\u007f]/.test(value)) throw bad('Enter a valid ' + m.label);
  if (m.type === 'number') {
    const n = Number(value);
    if (!Number.isFinite(n) || n < m.min || n > m.max) throw bad(m.label + ' must be between ' + m.min + ' and ' + m.max);
    return String(n);
  }
  if (m.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw bad('Enter a valid email address');
  if (m.format === 'phone' && !/^\+?[0-9][0-9\s-]{6,19}$/.test(value)) throw bad('Enter a valid phone number');
  if (m.type === 'image') {
    if (value !== DEFAULTS[key] && !IMAGE_URL.test(value)) throw bad('Upload a JPG, PNG or WebP image first');
    return value;
  }
  return value;
}

function rowsFrom(settings) {
  return KEYS.map(key => ({
    key, label: META[key].label, group: META[key].group, type: META[key].type || 'text',
    unit: META[key].unit || '', min: META[key].min, max: META[key].max,
    options: META[key].options || undefined,
    value: settings[key], default: DEFAULTS[key]
  }));
}

async function getSiteSettings() {
  const out = { ...DEFAULTS };
  try {
    const [rows] = await db.query("SELECT setting_key,setting_value FROM site_settings WHERE setting_key LIKE 'site_%'");
    for (const row of rows) {
      const key = String(row.setting_key).slice(5);
      if (Object.prototype.hasOwnProperty.call(DEFAULTS, key)) out[key] = String(row.setting_value);
    }
  } catch (_) { /* table may not exist before migration: public pages keep defaults */ }
  return out;
}

async function saveRaw(c, key, value, old, user) {
  const dbKey = 'site_' + key;
  const existed = (await c.query('SELECT setting_key FROM site_settings WHERE setting_key=?', [dbKey]))[0].length > 0;
  if (existed) await c.query('UPDATE site_settings SET setting_value=?,updated_at=CURRENT_TIMESTAMP WHERE setting_key=?', [value, dbKey]);
  else await c.query('INSERT INTO site_settings(setting_key,setting_value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP)', [dbKey, value]);
  await c.query('INSERT INTO settings_changes(setting_key,old_value,new_value,changed_by,changed_by_name) VALUES(?,?,?,?,?)',
    [dbKey, old === undefined ? null : String(old), String(value), user?.id || null, user?.name || null]);
}

async function saveSiteSettings(changes, user) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw bad('Enter settings to save');
  const entries = Object.entries(changes);
  if (!entries.length) throw bad('No changes to save');
  if (entries.length > KEYS.length) throw bad('Too many settings');
  const validated = entries.map(([key, raw]) => [key, validateValue(key, raw)]);
  const current = await getSiteSettings();
  await db.transaction(async c => {
    for (const [key, value] of validated) {
      if (String(current[key]) === value) continue;
      await saveRaw(c, key, value, current[key], user);
    }
  });
  return getSiteSettings();
}

async function resetSiteSetting(key, user) {
  if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) throw bad('Unknown setting');
  const current = await getSiteSettings();
  const value = DEFAULTS[key];
  if (String(current[key]) !== value) {
    await db.transaction(c => saveRaw(c, key, value, current[key], user));
  }
  return getSiteSettings();
}

function imageType(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { mime: 'image/png', ext: 'png' };
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

async function uploadSitePhoto(key, buffer, user) {
  if (!Object.prototype.hasOwnProperty.call(META, key) || META[key].type !== 'image') throw bad('Choose a website photo field');
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw bad('Choose a JPG, PNG or WebP image');
  if (buffer.length > 5 * 1024 * 1024) throw bad('Image must be 5 MB or smaller');
  const kind = imageType(buffer);
  if (!kind) throw bad('Only JPG, PNG or WebP images are accepted');
  const stored = await docs.storeDocument(buffer);
  const url = '/api/site-settings/photo/' + stored.replace(/\.enc$/, '') + '.' + kind.ext;
  const current = await getSiteSettings();
  await db.transaction(c => saveRaw(c, key, url, current[key], user));
  return { url, settings: await getSiteSettings() };
}

async function readSitePhoto(file) {
  const match = /^([a-f0-9-]{36})\.(jpg|png|webp)$/.exec(String(file || ''));
  if (!match) return null;
  const bytes = await docs.readDocument(match[1] + '.enc');
  const kind = imageType(bytes);
  if (!kind) return null;
  return { bytes, mime: kind.mime };
}

async function lastChanges(limit = 10) {
  const [rows] = await db.query("SELECT setting_key,old_value,new_value,changed_by_name,changed_at FROM settings_changes WHERE setting_key LIKE 'site_%' ORDER BY id DESC LIMIT ?", [Number(limit)]);
  return rows.map(r => {
    const key = String(r.setting_key).slice(5);
    return { key, label: META[key]?.label || key, oldValue: r.old_value, newValue: r.new_value, changedBy: r.changed_by_name || '', changedAt: r.changed_at };
  });
}

module.exports = { DEFAULTS, META, KEYS, groups, validateValue, rowsFrom, getSiteSettings, saveSiteSettings, resetSiteSetting, uploadSitePhoto, readSitePhoto, imageType, lastChanges };
