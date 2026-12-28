// ============================================
// IOT SOLAR MONITORING HELPERS — services/iotSolar.js
// Units used by the low-voltage DC sensor payload:
//   voltage  = volts (V)
//   current  = milliamps (mA)
//   power    = milliwatts (mW)  ->  V x mA
//   energy_wh = watt-hours (Wh), integrated by the server between readings
// The API accepts device timestamps as ISO 8601 strings. They are stored as
// UTC wall-clock strings ("YYYY-MM-DD HH:MM:SS") so MySQL and Postgres agree.
// ============================================
const crypto = require('crypto');

const RANGES = {
  voltage: [0, 32],        // INA219 bus voltage limit, low-voltage DC only
  current: [0, 5000],      // mA (INA219 breakout max 5 A)
  power: [0, 160000],      // mW (32 V x 5000 mA)
  energy_wh: [0, 1000000000]
};
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
const DEFAULT_OFFLINE_TIMEOUT_SECONDS = 60;
const DEFAULT_MAX_ENERGY_GAP_SECONDS = 60;

function envInt(name, fallback, min, max) {
  const raw = Number.parseInt(process.env[name], 10);
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, raw));
}
function getOfflineTimeoutSeconds() {
  return envInt('IOT_OFFLINE_TIMEOUT_SECONDS', DEFAULT_OFFLINE_TIMEOUT_SECONDS, 1, 86400);
}
function getMaxEnergyGapSeconds() {
  return envInt('IOT_MAX_ENERGY_GAP_SECONDS', DEFAULT_MAX_ENERGY_GAP_SECONDS, 1, 3600);
}

function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseTimestamp(value) {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/i.test(s)) return null;
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

function validateSolarPayload(payload, now = Date.now()) {
  const errors = [];
  const body = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  const deviceId = typeof body.device_id === 'string' ? body.device_id.trim().toUpperCase() : '';
  if (!/^[A-Z0-9_-]{1,50}$/.test(deviceId)) errors.push('Invalid device_id');
  const values = {};
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    const n = parseNumber(body[key]);
    if (n === null) errors.push('Missing or invalid ' + key);
    else if (n < min || n > max) errors.push(key + ' out of range (' + min + ' to ' + max + ')');
    else values[key] = n;
  }
  let powerW = null;
  if (values.voltage !== undefined && values.current !== undefined) {
    const expectedMw = values.voltage * values.current; // V x mA = mW
    if (values.power !== undefined) {
      const tolerance = Math.max(1, expectedMw * 0.1);
      if (Math.abs(values.power - expectedMw) > tolerance) errors.push('power must equal voltage x current in mW');
      powerW = values.power / 1000;
    }
  }
  const timestampMs = parseTimestamp(body.timestamp);
  if (timestampMs === null) errors.push('Invalid timestamp');
  else if (timestampMs > now + FUTURE_TOLERANCE_MS) errors.push('timestamp is too far in the future');
  return {
    valid: errors.length === 0,
    errors,
    value: {
      device_id: deviceId,
      voltage: values.voltage,
      current: values.current,
      power: values.power,
      energy_wh: values.energy_wh,
      power_w: powerW,
      timestampMs,
      timestamp_iso: timestampMs !== null ? new Date(timestampMs).toISOString() : null
    }
  };
}

function formatUtcDbTimestamp(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}
function parseUtcDbTimestamp(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(s)) {
    const ms = Date.parse(s.replace(' ', 'T') + 'Z');
    return Number.isFinite(ms) ? ms : null;
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Energy for the interval between two successive readings, using the
 * trapezoid rule. Duplicate or out-of-order timestamps add zero energy, and
 * long gaps are not counted because power during the gap is unknown.
 */
function computeIntervalEnergyWh(previous, next, maxGapSeconds = getMaxEnergyGapSeconds()) {
  if (!previous || previous.timestampMs == null || previous.power == null) return 0;
  if (!next || next.timestampMs == null || next.power == null) return 0;
  const dtSeconds = (next.timestampMs - previous.timestampMs) / 1000;
  if (!(dtSeconds > 0) || dtSeconds > maxGapSeconds) return 0;
  const avgPowerW = ((Number(previous.power) + Number(next.power)) / 2) / 1000;
  return Number((avgPowerW * (dtSeconds / 3600)).toFixed(6));
}

/**
 * Connected only when the latest real reading timestamp is within the timeout.
 * Old readings stay visible as history, but are never marked live.
 */
function computeConnectionState(latestReading, now = Date.now(), timeoutSeconds = getOfflineTimeoutSeconds()) {
  const ts = latestReading
    ? (latestReading.timestampMs != null ? latestReading.timestampMs : parseUtcDbTimestamp(latestReading.reading_timestamp))
    : null;
  if (ts === null) {
    return { connection_state: 'disconnected', connected: false, is_live: false, age_seconds: null, last_data_at: null, offline_timeout_seconds: timeoutSeconds };
  }
  const ageSeconds = (now - ts) / 1000;
  const live = ageSeconds <= timeoutSeconds && ageSeconds >= -300;
  return {
    connection_state: live ? 'connected' : 'disconnected',
    connected: live,
    is_live: live,
    age_seconds: Number(ageSeconds.toFixed(1)),
    last_data_at: new Date(ts).toISOString(),
    offline_timeout_seconds: timeoutSeconds
  };
}

function hashDeviceToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}
function validDeviceToken(token) {
  return typeof token === 'string' && token.length >= 32 && token.length <= 200;
}
function extractDeviceToken(req) {
  const headers = req.headers || {};
  let token = headers['x-device-key'] || headers['x-device-token'];
  if (!token && typeof headers.authorization === 'string' && /^Bearer\s+/i.test(headers.authorization)) {
    token = headers.authorization.replace(/^Bearer\s+/i, '');
  }
  if (!token && req.body && typeof req.body === 'object') {
    token = req.body.device_token || req.body.token;
  }
  return typeof token === 'string' ? token.trim() : null;
}

module.exports = {
  RANGES,
  getOfflineTimeoutSeconds,
  getMaxEnergyGapSeconds,
  validateSolarPayload,
  formatUtcDbTimestamp,
  parseUtcDbTimestamp,
  computeIntervalEnergyWh,
  computeConnectionState,
  hashDeviceToken,
  validDeviceToken,
  extractDeviceToken
};
