// ============================================
// IOT SOLAR TELEMETRY ENGINE — services/iotEngine.js
// Handles:
//   1. Realistic Diurnal (Sun-curve) Simulation Engine (Mode 1)
//   2. Real Hardware (ESP32/ESP8266) Ingestion & Validation (Mode 2)
//   3. Server-Sent Events (SSE) Real-Time Telemetry Broadcasting
//   4. Automated Diagnostics & Anomaly Detection (Alerts)
// ============================================
const db = require('../config/db');

// In-memory active SSE clients
const sseClients = new Map();

// Active simulation devices cache (for ultra-fast real-time streaming)
const simulationCache = new Map();

/**
 * Calculates realistic solar output based on the local time of day.
 * Diurnal Solar Curve Model:
 *   - 20:00 to 05:30 (Night): Solar = 0 kW. Grid import or battery discharge.
 *   - 05:30 to 09:30 (Morning): Solar rises smoothly (0.2 kW -> 2.5 kW).
 *   - 09:30 to 14:30 (Midday Peak): Solar peaks (3.8 kW -> 5.1 kW for 5kW plant). Battery charges to ~100%, surplus exports to grid.
 *   - 14:30 to 18:30 (Late Afternoon): Solar decreases smoothly (3.5 kW -> 0.4 kW).
 *   - 18:30 to 20:00 (Dusk): Solar reaches 0 kW.
 */
function calculateDiurnalTelemetry(capacityKw = 5.0, now = new Date()) {
  const hours = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;

  // Add realistic micro-variations (±1.5%) to simulate atmospheric fluctuations
  const jitter = (Math.sin(now.getSeconds() * 0.4) * 0.015) + (Math.cos(now.getSeconds() * 0.7) * 0.01);

  let sunIntensity = 0; // 0.0 to 1.0
  if (hours >= 6.0 && hours <= 18.5) {
    // Solar irradiance curve (Half-sine approximation peaking at 12:45 PM)
    const normalized = (hours - 6.0) / (18.5 - 6.0); // 0 to 1
    sunIntensity = Math.sin(normalized * Math.PI);
    sunIntensity = Math.max(0, sunIntensity);
  }

  // Solar PV generation
  const activeSunFactor = Math.max(0, sunIntensity + jitter);
  const powerKw = Number((capacityKw * activeSunFactor * 0.95).toFixed(3)); // 95% inverter efficiency

  // Grid Voltage (228V - 238V)
  const voltage = Number((231.5 + Math.sin(hours * 2) * 3.5 + (Math.random() * 1.2 - 0.6)).toFixed(1));

  // Current (Amps) = (Power * 1000) / Voltage (if power > 0)
  const currentAmps = powerKw > 0 ? Number(((powerKw * 1000) / voltage).toFixed(2)) : 0.0;

  // Typical household baseline load curve (high morning 7-9am, low midday, high evening 7-10pm)
  let homeLoadKw = 1.4;
  if ((hours >= 7 && hours <= 9) || (hours >= 18 && hours <= 22)) {
    homeLoadKw = 2.8 + Math.sin(now.getSeconds() * 0.2) * 0.4;
  } else if (hours >= 11 && hours <= 15) {
    homeLoadKw = 1.8 + Math.cos(now.getSeconds() * 0.2) * 0.3;
  } else {
    homeLoadKw = 0.8 + Math.sin(now.getSeconds() * 0.1) * 0.2;
  }
  homeLoadKw = Number(homeLoadKw.toFixed(2));

  // Power routing: Solar -> Home -> Battery -> Grid
  let gridExportKw = 0;
  let gridImportKw = 0;
  let batterySoc = 85.0;

  if (powerKw >= homeLoadKw) {
    // Surplus solar
    const surplus = powerKw - homeLoadKw;
    // Battery charges during daytime
    batterySoc = Math.min(100, 75 + (sunIntensity * 24));
    // When battery is well-charged (>85%), surplus exports to grid
    gridExportKw = Number((surplus * 0.85).toFixed(2));
    gridImportKw = 0.0;
  } else {
    // Deficit: Home needs more than solar generates
    const deficit = homeLoadKw - powerKw;
    batterySoc = Math.max(35, 75 - ((1 - sunIntensity) * 30));
    // Supply partly from battery, rest from grid import
    gridImportKw = Number((deficit * 0.6).toFixed(2));
    gridExportKw = 0.0;
  }

  // Energy generated today (accumulating day yield based on sun curve integral)
  // Daily baseline: 5 kW plant produces approx 20-23 kWh on a clear day
  let energyTodayKwh = 0;
  if (hours < 6.0) {
    energyTodayKwh = 0;
  } else {
    const fractionOfDay = Math.min(1, Math.max(0, (hours - 6.0) / 12.5));
    // Integral of sine from 0 to x
    const integralProgress = (1 - Math.cos(fractionOfDay * Math.PI)) / 2;
    energyTodayKwh = Number((capacityKw * 4.3 * integralProgress).toFixed(2));
  }

  // Temperatures: Panel temp rises with sunlight (up to 52°C), Inverter temp (up to 46°C)
  const ambientTemp = 28 + (sunIntensity * 6);
  const panelTemp = Number((ambientTemp + (sunIntensity * 18) + (Math.random() * 0.8)).toFixed(1));
  const inverterTemp = Number((34 + (powerKw / capacityKw * 14) + (Math.random() * 0.5)).toFixed(1));

  // Total Lifetime Cumulative Energy (MWh)
  const energyTotalKwh = 12450.0 + energyTodayKwh;

  return {
    power_kw: powerKw,
    voltage,
    current_amps: currentAmps,
    energy_today_kwh: energyTodayKwh,
    energy_total_kwh: Number(energyTotalKwh.toFixed(1)),
    home_consumption_kw: homeLoadKw,
    grid_import_kw: gridImportKw,
    grid_export_kw: gridExportKw,
    battery_soc: Number(batterySoc.toFixed(1)),
    panel_temp: panelTemp,
    inverter_temp: inverterTemp,
    health: 'optimal',
    status: 'online',
    is_daylight: hours >= 6.0 && hours <= 18.5,
    timestamp: now.toISOString()
  };
}

/**
 * Validates incoming hardware telemetry from ESP32 / ESP8266 or smart energy meters.
 * Checks for physical realism and sensor anomalies.
 */
function validateHardwarePayload(payload){
 const errors=[];
 if(typeof payload.device_id!=='string'||!/^[A-Z0-9_-]{1,50}$/.test(payload.device_id))errors.push('Invalid device_id');
 const fields={voltage:[0,320],current:[0,100],power:[0,150],energy_today:[0,500],energy_total:[0,99999999],grid_import:[0,150],grid_export:[0,150],battery_soc:[0,100],panel_temp:[-50,150],inverter_temp:[-50,150]};
 for(const [key,[min,max]] of Object.entries(fields)){const val=payload[key];if(val==null){if(['voltage','current','power','energy_today'].includes(key))errors.push('Missing '+key);continue;}if((typeof val!=='number'&&typeof val!=='string')||val===''||!Number.isFinite(Number(val))||Number(val)<min||Number(val)>max)errors.push('Invalid '+key);}
 return {isValid:!errors.length,errors};
}

/**
 * Checks automated rules on any reading and flags anomalies.
 */
function evaluateAlertRules(telemetry) {
  const alerts = [];
  const hours = Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const isMidday = hours >= 11 && hours <= 14;

  // Rule 1: Unexpected zero generation during peak solar irradiance
  if (isMidday && Number.isFinite(telemetry.power_kw) && telemetry.power_kw < 0.1 && telemetry.status !== 'offline') {
    alerts.push({
      type: 'low_generation',
      severity: 'warning',
      message: 'Low measured solar output during midday. Review local weather and arrange inspection if needed.'
    });
  }

  // Rule 2: Inverter thermal warning
  if (Number.isFinite(telemetry.inverter_temp) && telemetry.inverter_temp > 68.0) {
    alerts.push({
      type: 'high_temperature',
      severity: 'critical',
      message: `Inverter operating temperature is abnormally high (${telemetry.inverter_temp}°C). Cooling inspection required.`
    });
  }

  // Rule 3: Abnormal grid voltage
  if (telemetry.voltage < 190.0 || telemetry.voltage > 265.0) {
    alerts.push({
      type: 'abnormal_voltage',
      severity: 'warning',
      message: `Voltage outside configured screening range: ${telemetry.voltage} V.`
    });
  }

  // Rule 4: Critical Battery State of Charge
  if (Number.isFinite(telemetry.battery_soc) && telemetry.battery_soc < 15.0) {
    alerts.push({
      type: 'battery_low',
      severity: 'warning',
      message: `Battery reserve critically low (${telemetry.battery_soc}%). Check the battery manufacturer guidance; this application does not control battery protection.`
    });
  }

  return alerts;
}

/**
 * Broadcasts an event to all connected SSE browser clients.
 */
async function authorized(client){
 const [[session]]=await db.query('SELECT session_id FROM sessions WHERE session_id=? AND expires>?',[client.sessionId,Math.floor(Date.now()/1000)]);
 const [[user]]=await db.query('SELECT u.id,u.role,u.auth_version,e.active FROM users u LEFT JOIN employees e ON e.user_id=u.id WHERE u.id=?',[client.userId]);
 const [[device]]=await db.query('SELECT id,device_id,customer_id,mode FROM iot_devices WHERE id=?',[client.device.id]);
 if(!device)return false;
 client.device={...client.device,...device};
 return !!session&&!!user&&user.auth_version===client.authVersion&&(user.role!=='employee'||user.active)&&await require('./access').canAccessCustomer(user,device.customer_id);
}
async function broadcastTelemetry(data){
 for(const [res,client] of sseClients){
  if(client.device.device_id!==data.deviceId)continue;
  try{if(!await authorized(client)){res.end();sseClients.delete(res);continue;}res.write(`data: ${JSON.stringify(data)}\n\n`);}catch(error){res.end();sseClients.delete(res);}
 }
}
function registerSseClient(res,req){
 sseClients.set(res,{sessionId:req.sessionID,userId:req.session.user.id,authVersion:req.session.authVersion,device:req.iotDevice});
 res.on('close',()=>sseClients.delete(res));
}
let ticking=false;
const ticker=setInterval(async()=>{
 if(ticking||!sseClients.size)return;ticking=true;
 try{for(const [res,client] of sseClients){if(!await authorized(client)){res.end();sseClients.delete(res);continue;}const [[device]]=await db.query('SELECT * FROM iot_devices WHERE id=?',[client.device.id]);if(!device){res.end();continue;}client.device=device;if(device.mode==='simulation'&&process.env.ALLOW_SIMULATION==='true'){res.write(`data: ${JSON.stringify({type:'telemetry_tick',deviceId:device.device_id,mode:'simulation',telemetry:calculateDiurnalTelemetry(Number(device.capacity_kw))})}\n\n`);}else res.write(': heartbeat\n\n');}}
 catch(error){require('./logger').safeError('telemetry_tick',error);}finally{ticking=false;}
},4000);ticker.unref();
function closeStreams(){clearInterval(ticker);for(const res of sseClients.keys())res.end();sseClients.clear();}
module.exports={calculateDiurnalTelemetry,validateHardwarePayload,evaluateAlertRules,registerSseClient,broadcastTelemetry,simulationCache,closeStreams};
