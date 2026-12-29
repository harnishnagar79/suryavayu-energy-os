// ============================================
// IOT SOLAR TELEMETRY ROUTES — routes/iot.js
// Base URL: /api/iot
// Dual-Mode Architecture:
//   Mode 1: Demo / Simulation Engine (diurnal sun model)
//   Mode 2: Real Hardware (ESP32/ESP8266 HTTP Ingestion)
// ============================================
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireLogin, requireStaff, requireBoss } = require('../middleware/auth');
const {
  calculateDiurnalTelemetry,
  validateHardwarePayload,
  evaluateAlertRules,
  registerSseClient,
  broadcastTelemetry
} = require('../services/iotEngine');

const crypto=require('crypto');
const {canAccessCustomer,customer}=require('../services/access');
const {validateSolarPayload,computeIntervalEnergyWh,getOfflineTimeoutSeconds,formatUtcDbTimestamp,parseUtcDbTimestamp,computeConnectionState,hashDeviceToken,validDeviceToken,extractDeviceToken}=require('../services/iotSolar');
function httpError(status,message,extra){const error=new Error(message);error.status=status;if(extra)error.extra=extra;return error;}
function safeDeviceView(row){return {id:row.id,device_id:row.device_id,device_name:row.device_name||row.label||row.device_id,customer_id:row.customer_id??null,customer_name:row.customer_name??null,mode:row.mode,capacity_kw:row.capacity_kw!=null?Number(row.capacity_kw):null,created_at:row.created_at||null,last_seen:row.last_seen||null};}
async function latestSolarReading(deviceId,connection=db){const [rows]=await connection.query('SELECT voltage,current,power,energy_wh,reading_timestamp FROM solar_readings WHERE device_id=? AND reading_timestamp IS NOT NULL ORDER BY reading_timestamp DESC LIMIT 1',[deviceId]);return rows[0]||null;}
async function totalSolarEnergy(deviceId,connection=db){const [[row]]=await connection.query('SELECT COALESCE(SUM(energy_wh),0) total FROM solar_readings WHERE device_id=?',[deviceId]);return Number(row?.total||0);}
function readingView(row,totalWh,isLive){const ts=parseUtcDbTimestamp(row.reading_timestamp),total=Number(totalWh||0);return {voltage:Number(row.voltage),current:Number(row.current),power:Number(row.power),power_w:Number(row.power)/1000,energy_wh:Number(row.energy_wh),total_energy_wh:Number(total.toFixed(6)),total_energy_kwh:Number((total/1000).toFixed(9)),reading_timestamp:ts!==null?new Date(ts).toISOString():null,is_live:!!isLive,data_source:'hardware'};}
async function solarStatusFor(device,now=Date.now()){
  const demo=device.mode==='simulation';const timeout=getOfflineTimeoutSeconds();
  let latest=null,totalWh=0;
  if(!demo){latest=await latestSolarReading(device.device_id);totalWh=await totalSolarEnergy(device.device_id);}
  const state=demo?{connection_state:'disconnected',connected:false,is_live:false,last_data_at:null,age_seconds:null,offline_timeout_seconds:timeout}:computeConnectionState(latest,now,timeout);
  const base={...safeDeviceView(device),data_source:demo?'simulation':'hardware',demo,is_live:state.is_live,connected:state.connected,connection_state:demo?'demo':state.connection_state,last_data_at:state.last_data_at,age_seconds:state.age_seconds,offline_timeout_seconds:timeout,label:demo?'Demo mode (simulated data, not a real solar reading)':'Real sensor readings'};
  let reading=null;
  if(demo){const sim=calculateDiurnalTelemetry(Number(device.capacity_kw)||5,new Date(now));base.demo_telemetry={voltage:Number(sim.voltage),current:Number((sim.current_amps*1000).toFixed(2)),power:Number((sim.power_kw*1000000).toFixed(3)),power_w:Number((sim.power_kw*1000).toFixed(3)),energy_today_kwh:sim.energy_today_kwh,energy_total_kwh:sim.energy_total_kwh,status:sim.status,reading_timestamp:new Date(now).toISOString(),is_live:false,data_source:'simulation',demo:true,label:'Demo mode (simulated data, not a real solar reading)'};}
  else if(latest){reading=readingView(latest,totalWh,state.is_live);}
  return {device:base,reading};
}
async function syncConnectionStatus(device,built){if(device.mode==='simulation')return;const target=built.connected?'connected':'disconnected';if((device.connection_status||'disconnected')!==target){try{await db.query('UPDATE iot_devices SET connection_status=?, status=? WHERE id=?',[target,built.connected?'online':'offline',device.id]);}catch(error){require('../services/logger').safeError('iot_connection_sync',error);}}}
async function solarDeviceAccess(req,res,next){try{
  let device;const selected=req.params.deviceId||req.query.device_id;
  if(selected){const [rows]=await db.query('SELECT * FROM iot_devices WHERE device_id=? LIMIT 1',[String(selected).trim().toUpperCase()]);device=rows[0];}
  else{const user=req.session.user;let query='SELECT d.* FROM iot_devices d';const params=[];if(user.role==='customer'){query+=' WHERE d.customer_id=?';params.push(user.id);}else if(user.role==='employee'){query+=" JOIN customer_engineer_assignments a ON a.customer_id=d.customer_id AND a.status='active' JOIN employees e ON e.id=a.employee_id WHERE e.user_id=?";params.push(user.id);}query+=' ORDER BY d.id';const [devices]=await db.query(query,params);for(const candidate of devices){if(await canAccessCustomer(user,candidate.customer_id)){device=candidate;break;}}}
  if(!device||!await canAccessCustomer(req.session.user,device.customer_id))return res.status(404).json({error:'Device not found'});
  req.iotDevice=device;next();
}catch(error){require('../services/logger').safeError('solar_device_access',error);res.status(500).json({error:'Unable to authorize device'});}}
async function deviceAccess(req,res,next){
  try{
    let device;
    const selected=req.params.deviceId||req.query.device_id||req.body.device_id;
    if(selected){[[device]]=await db.query('SELECT * FROM iot_devices WHERE device_id=? LIMIT 1',[selected]);}
    else{const [devices]=await db.query('SELECT * FROM iot_devices ORDER BY id');for(const candidate of devices){if(await canAccessCustomer(req.session.user,candidate.customer_id)){device=candidate;break;}}}
    if(!device||!await canAccessCustomer(req.session.user,device.customer_id))return res.status(404).json({error:'Device not found'});
    if(device.mode==='simulation'&&process.env.ALLOW_SIMULATION!=='true')return res.status(409).json({error:'Simulation is disabled for this installation'});
    req.iotDevice=device;next();
  }catch(error){require('../services/logger').safeError('device_access',error);res.status(500).json({error:'Unable to authorize device'});}
}
router.get('/demo',(req,res)=>res.json({success:true,mode:'simulation',label:'Public demonstration; not a company reading',telemetry:calculateDiurnalTelemetry(5)}));

// ── GET /api/iot/devices ──────────────────────
// List IoT devices. Boss = all, Customer = own, Employee = assigned
router.get('/devices', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    let query = `
      SELECT d.*, u.name AS customer_name, u.phone AS customer_phone
      FROM iot_devices d
      LEFT JOIN users u ON u.id = d.customer_id
    `;
    const params = [];

    if (user.role === 'customer') {
      query += ` WHERE d.customer_id = ?`;
      params.push(user.id);
    } else if (user.role === 'employee') {
      query += `
        JOIN customer_engineer_assignments a ON a.customer_id = d.customer_id AND a.status='active'
        JOIN employees e ON e.id = a.employee_id
        WHERE e.user_id = ?
      `;
      params.push(user.id);
    }

    query += ` ORDER BY d.id ASC`;
    const [rows] = await db.query(query, params);
    res.json({ success: true, devices: rows.map(({device_key,device_key_hash,...safe})=>safe) });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to retrieve IoT devices' });
  }
});

// ── POST /api/iot/devices ─────────────────────
// Boss registers a new IoT device
// Body: { device_id, device_key, customer_id, label, mode, capacity_kw }
router.post('/devices', requireBoss, async (req, res) => {
  const { device_id, device_key, customer_id, label, mode, capacity_kw, device_name } = req.body;
  if (!device_id || (device_key && (typeof device_key!=='string' || device_key.length<32 || device_key.length>200))) {
    return res.status(400).json({ error: 'Valid device_id and a device key of at least 32 characters are required' });
  }

  try {
    if(customer_id&&!await customer(customer_id))return res.status(400).json({error:'Valid customer required'});
    if(mode!=='hardware' && process.env.ALLOW_SIMULATION!=='true')return res.status(400).json({error:'Simulation is disabled'});
    const newKey=device_key||crypto.randomBytes(32).toString('hex');
    const normalizedId=device_id.trim().toUpperCase();
    const displayName=(typeof device_name==='string'&&device_name.trim()?device_name.trim():label||'Solar Rooftop Array');
    const [result] = await db.query(
      `INSERT INTO iot_devices (device_id, device_name, device_key, device_key_hash, customer_id, label, mode, capacity_kw, status, health, connection_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'offline', 'offline', 'disconnected')`,
      [
        normalizedId,
        displayName,
        'REDACTED',
        crypto.createHash('sha256').update(newKey).digest('hex'),
        customer_id || null,
        displayName,
        mode === 'hardware' ? 'hardware' : 'simulation',
        parseFloat(capacity_kw) || 5.00
      ]
    );
    res.json({success:true,id:result.insertId,device_id:normalizedId,deviceKey:newKey,device_token:newKey,message:'Device registered. Copy this token now; it is shown only once and only a hash is stored.'});
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'A device with this Device ID already exists' });
    }
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to register device' });
  }
});

// ── DELETE /api/iot/devices/:id ───────────────
// Boss only — remove a device and its readings. The customer account stays.
router.delete('/devices/:id', requireBoss, async (req, res) => {
  const raw = String(req.params.id || '').trim();
  if (!raw) return res.status(400).json({ error: 'Device id is required' });
  try {
    const removed = await db.transaction(async (connection) => {
      const [[device]] = await connection.query(
        'SELECT * FROM iot_devices WHERE id = ? OR device_id = ? LIMIT 1',
        [Number(raw) || 0, raw.toUpperCase()]
      );
      if (!device) return null;
      await connection.query('DELETE FROM solar_readings WHERE device_id = ?', [device.device_id]);
      try { await connection.query('DELETE FROM iot_telemetry_logs WHERE device_id = ?', [device.device_id]); } catch (_) {}
      await connection.query('DELETE FROM iot_devices WHERE id = ?', [device.id]);
      return device;
    });
    if (!removed) return res.status(404).json({ error: 'Device not found' });
    res.json({
      success: true,
      message: 'Device and its readings removed. The customer account stays.',
      device_id: removed.device_id,
      customer_id: removed.customer_id ?? null
    });
  } catch (err) {
    require('../services/logger').safeError('iot_device_delete', err);
    res.status(500).json({ error: 'Failed to remove device' });
  }
});

// ── PUT /api/iot/devices/:id/mode ─────────────
// Boss toggles between 'simulation' and 'hardware' mode
router.put('/devices/:id/mode', requireBoss, async (req, res) => {
  const { mode } = req.body;
  if (mode !== 'simulation' && mode !== 'hardware') {
    return res.status(400).json({ error: 'Mode must be simulation or hardware' });
  }

  if(mode==='simulation'&&process.env.ALLOW_SIMULATION!=='true')return res.status(400).json({error:'Simulation is disabled'});
  try {
    await db.query(`UPDATE iot_devices SET mode = ? WHERE id = ?`, [mode, req.params.id]);
    res.json({ success: true, message: `Device switched to ${mode} mode` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update device mode' });
  }
});

// ── GET /api/iot/live/:deviceId? ──────────────
// Returns instantaneous live telemetry for customer dashboard or admin inspector
router.get('/live/:deviceId?', requireLogin, deviceAccess, async (req, res) => {
  try {
    const device=req.iotDevice,deviceId=device.device_id;

    if (device.mode === 'simulation') {
      const cap = device ? parseFloat(device.capacity_kw) : 5.0;
      const simData = calculateDiurnalTelemetry(cap);

      // Check if test alert was triggered in simulation
      let health = simData.health;
      let status = simData.status;
      if (device && device.health !== 'optimal') {
        health = device.health;
        status = device.status;
      }

      return res.json({
        success: true,
        mode: 'simulation',
        label: 'Demo IoT Simulation (Diurnal Sun Model)',
        device_id: deviceId,
        telemetry: {
          ...simData,
          health,
          status,
          capacity_kw: cap
        }
      });
    }

    // Hardware Mode: return latest hardware state recorded in DB
    const [[latestLog]] = await db.query(
      `SELECT * FROM iot_telemetry_logs WHERE device_id = ? ORDER BY created_at DESC LIMIT 1`,
      [deviceId]
    );

    if(!latestLog)return res.json({success:true,mode:'hardware',device_id:deviceId,status:'awaiting_data',telemetry:null});
    const now = Date.now();
    const lastSeenTime = device.last_seen ? new Date(String(device.last_seen).replace(' ','T')+'+05:30').getTime() : 0;
    const isOnline = (now - lastSeenTime) < (5 * 60 * 1000); // 5 min timeout

    res.json({
      success: true,
      mode: 'hardware',
      label: 'Recorded hardware telemetry',
      data_source:'hardware',
      device_id: deviceId,
      telemetry: {
        power_kw: device.power_kw != null ? parseFloat(device.power_kw) : null,
        voltage: device.voltage != null ? parseFloat(device.voltage) : null,
        current_amps: device.current_amps != null ? parseFloat(device.current_amps) : null,
        energy_today_kwh: device.energy_today_kwh != null ? parseFloat(device.energy_today_kwh) : null,
        energy_total_kwh: device.energy_total_kwh != null ? parseFloat(device.energy_total_kwh) : null,
        home_consumption_kw: null,
        grid_import_kw: device.grid_import_kw != null ? parseFloat(device.grid_import_kw) : null,
        grid_export_kw: device.grid_export_kw != null ? parseFloat(device.grid_export_kw) : null,
        battery_soc: device.battery_soc != null ? parseFloat(device.battery_soc) : null,
        panel_temp: device.panel_temp != null ? parseFloat(device.panel_temp) : null,
        inverter_temp: device.inverter_temp != null ? parseFloat(device.inverter_temp) : null,
        health: isOnline ? (device.health || 'optimal') : 'offline',
        status: isOnline ? (device.status || 'online') : 'offline',
        last_seen: device.last_seen,
        capacity_kw: parseFloat(device.capacity_kw)
      }
    });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to retrieve live telemetry' });
  }
});

// ── GET /api/iot/history/:deviceId? ───────────
// Historical telemetry for charting: today, 7d, 30d, year
router.get('/history/:deviceId?', requireLogin, deviceAccess, async (req, res) => {
  const range = (req.query.range || '7d').toLowerCase();
  const deviceId = req.iotDevice.device_id;

  try {
    const device=req.iotDevice;
    if(!['today','7d','30d','year'].includes(range))return res.status(400).json({error:'Invalid range'});
    if(device.mode==='hardware'){
      const days=range==='today'?1:range==='7d'?7:range==='30d'?30:366;
      const hourly=range==='today';
      const postgres=db.dialect==='postgres';
      const format=postgres?(hourly?'HH24:00':'YYYY-MM-DD'):(hourly?'%H:00':'%Y-%m-%d');
      const [records]=await db.query(`SELECT ${postgres?'to_char':'DATE_FORMAT'}(created_at,?) label, ${hourly?'AVG(power_kw)':'MAX(energy_today_kwh)'} generation,COUNT(*) samples FROM iot_telemetry_logs WHERE device_id=? AND created_at >= ${hourly?(postgres?'CURRENT_DATE':'CURRENT_DATE()'):(postgres?"(NOW() - ? * INTERVAL '1 day')":'(NOW() - INTERVAL ? DAY)')} GROUP BY label ORDER BY label`,hourly?[format,deviceId]:[format,deviceId,days]);
      const points=records.map(r=>({label:r.label,generation:r.generation==null?null:Number(r.generation),consumption:null,samples:Number(r.samples)}));
      return res.json({success:true,deviceId,range,mode:'hardware',data_source:'recorded_telemetry',aggregation:hourly?'mean_recorded_power':'maximum_recorded_daily_counter',unit:hourly?'kW':'kWh',points,summary:{sample_count:points.reduce((n,r)=>n+r.samples,0),consumption:'not measured',efficiency:'not measured'}});

    }
    const cap = device ? parseFloat(device.capacity_kw) : 5.0;

    let points = [];
    let summary = {};

    if (range === 'today') {
      // 24 hours of hourly generation vs consumption
      const nowHour = new Date().getHours();
      for (let h = 0; h < 24; h++) {
        const timeLabel = `${String(h).padStart(2,'0')}:00`;
        let gen = 0;
        if (h >= 6 && h <= 18) {
          const norm = (h - 6) / 12;
          gen = Number((cap * Math.sin(norm * Math.PI) * 0.95).toFixed(2));
        }
        let cons = Number((1.2 + Math.sin(h * 0.3) * 0.8 + (h >= 18 && h <= 22 ? 1.5 : 0)).toFixed(2));
        // Don't show future hours if today
        if (h > nowHour) {
          points.push({ label: timeLabel, generation: null, consumption: null, export_units: null, import_units: null });
        } else {
          points.push({
            label: timeLabel,
            generation: gen,
            consumption: cons,
            export_units: gen > cons ? Number((gen - cons).toFixed(2)) : 0,
            import_units: cons > gen ? Number((cons - gen).toFixed(2)) : 0
          });
        }
      }
      summary = {
        peak_power: `${(cap * 0.94).toFixed(1)} kW`,
        best_time: '12:30 PM',
        avg_generation: `${(cap * 3.8 / 12).toFixed(1)} kW`,
        efficiency: '97.2%'
      };
    } else if (range === '7d') {
      // Last 7 days
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const todayIdx = new Date().getDay();
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
        const gen = Number((cap * 4.2 + (Math.sin(i) * 2.5)).toFixed(1));
        const cons = Number((16.5 + (Math.cos(i) * 2.0)).toFixed(1));
        points.push({
          label: dayName,
          date: d.toISOString().slice(0, 10),
          generation: gen,
          consumption: cons,
          savings: Math.round(gen * 7.1)
        });
      }
      summary = {
        peak_generation: `${(cap * 4.6).toFixed(1)} kWh`,
        best_day: 'Wednesday',
        avg_daily: `${(cap * 4.1).toFixed(1)} kWh`,
        efficiency: '96.8%'
      };
    } else if (range === '30d') {
      // Last 30 days
      for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const label = `${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'short' })}`;
        const gen = Number((cap * 4.15 + (Math.sin(i * 0.4) * 2.8)).toFixed(1));
        const cons = Number((17.0 + (Math.cos(i * 0.3) * 2.2)).toFixed(1));
        points.push({
          label,
          generation: gen,
          consumption: cons,
          savings: Math.round(gen * 7.1)
        });
      }
      summary = {
        peak_generation: `${(cap * 4.8).toFixed(1)} kWh`,
        best_day: '14th Sep',
        avg_daily: `${(cap * 4.1).toFixed(1)} kWh`,
        efficiency: '95.9%'
      };
    } else {
      // This Year (Monthly)
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      const curMonth = new Date().getMonth();
      for (let m = 0; m <= curMonth; m++) {
        const gen = Number((cap * 125 + (Math.sin(m * 0.5) * 60)).toFixed(0));
        const cons = Number((480 + (Math.cos(m * 0.5) * 50)).toFixed(0));
        points.push({
          label: months[m],
          generation: gen,
          consumption: cons,
          savings: Math.round(gen * 7.1)
        });
      }
      summary = {
        peak_generation: `${(cap * 138).toFixed(0)} kWh`,
        best_month: 'May',
        avg_monthly: `${(cap * 122).toFixed(0)} kWh`,
        efficiency: '96.4%'
      };
    }

    res.json({
      success: true,
      deviceId,
      range,
      mode:'simulation',
      data_source:'simulation',
      points,
      summary
    });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Failed to retrieve telemetry history' });
  }
});

// ── IoT SOLAR MONITORING (real ESP32/INA219 readings) ─────────────
// GET /api/iot/solar/devices
router.get('/solar/devices', requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    let query = `SELECT d.*, u.name AS customer_name FROM iot_devices d LEFT JOIN users u ON u.id = d.customer_id`;
    const params = [];
    if (user.role === 'customer') { query += ' WHERE d.customer_id = ?'; params.push(user.id); }
    else if (user.role === 'employee') { query += " JOIN customer_engineer_assignments a ON a.customer_id = d.customer_id AND a.status='active' JOIN employees e ON e.id = a.employee_id WHERE e.user_id = ?"; params.push(user.id); }
    query += ' ORDER BY d.id ASC';
    const [rows] = await db.query(query, params);
    const now = Date.now(), devices = [];
    for (const row of rows) {
      const built = await solarStatusFor(row, now);
      await syncConnectionStatus(row, built.device);
      devices.push({ ...built.device, latest: built.reading });
    }
    res.json({ success: true, generated_at: new Date(now).toISOString(), offline_timeout_seconds: getOfflineTimeoutSeconds(), devices });
  } catch (err) {
    require('../services/logger').safeError('iot_solar_devices', err);
    res.status(500).json({ error: 'Failed to retrieve solar devices' });
  }
});

async function solarLiveHandler(req, res) {
  try {
    const built = await solarStatusFor(req.iotDevice);
    await syncConnectionStatus(req.iotDevice, built.device);
    const reading = built.device.demo ? built.device.demo_telemetry : built.reading;
    res.json({
      success: true,
      device: built.device,
      reading,
      latest: built.reading,
      is_live: built.device.is_live,
      connection_state: built.device.connection_state,
      data_source: built.device.data_source,
      demo: built.device.demo,
      offline_timeout_seconds: built.device.offline_timeout_seconds
    });
  } catch (err) {
    require('../services/logger').safeError('iot_solar_live', err);
    res.status(500).json({ error: 'Failed to retrieve solar device status' });
  }
}
router.get('/solar/live/:deviceId?', requireLogin, solarDeviceAccess, solarLiveHandler);
router.get('/solar/status/:deviceId?', requireLogin, solarDeviceAccess, solarLiveHandler);

// GET /api/iot/solar/history/:deviceId?range=today|7d|30d|all
router.get('/solar/history/:deviceId?', requireLogin, solarDeviceAccess, async (req, res) => {
  const device = req.iotDevice;
  const range = String(req.query.range || 'today').toLowerCase();
  try {
    if (!['today', '7d', '30d', 'all'].includes(range)) return res.status(400).json({ error: 'Invalid range' });
    const now = Date.now();
    if (device.mode === 'simulation') {
      const cap = Number(device.capacity_kw) || 5;
      const points = [];
      for (let i = 23; i >= 0; i--) {
        const t = new Date(now - i * 3600 * 1000);
        const sim = calculateDiurnalTelemetry(cap, t);
        points.push({ timestamp: t.toISOString(), voltage: Number(sim.voltage), current: Number((sim.current_amps * 1000).toFixed(2)), power: Number((sim.power_kw * 1000000).toFixed(3)), power_w: Number((sim.power_kw * 1000).toFixed(3)), energy_wh: null, demo: true });
      }
      return res.json({ success: true, device_id: device.device_id, mode: 'simulation', data_source: 'simulation', demo: true, label: 'Demo mode (simulated data, not a real solar reading)', range, points, daily: [], total_energy_wh: null, total_energy_kwh: null });
    }
    let since = null;
    if (range === 'today') since = now - 24 * 3600 * 1000;
    else if (range === '7d') since = now - 7 * 24 * 3600 * 1000;
    else if (range === '30d') since = now - 30 * 24 * 3600 * 1000;
    let sql = 'SELECT voltage,current,power,energy_wh,reading_timestamp FROM solar_readings WHERE device_id=? AND reading_timestamp IS NOT NULL';
    const params = [device.device_id];
    if (since !== null) { sql += ' AND reading_timestamp >= ?'; params.push(formatUtcDbTimestamp(since)); }
    sql += ' ORDER BY reading_timestamp ASC LIMIT 5000';
    const [rows] = await db.query(sql, params);
    const all = rows.map(r => {
      const ts = parseUtcDbTimestamp(r.reading_timestamp);
      return { timestamp: ts !== null ? new Date(ts).toISOString() : null, voltage: Number(r.voltage), current: Number(r.current), power: Number(r.power), power_w: Number(r.power) / 1000, energy_wh: Number(r.energy_wh) };
    });
    const dayMap = new Map();
    for (const p of all) {
      if (!p.timestamp) continue;
      const day = p.timestamp.slice(0, 10);
      const cur = dayMap.get(day) || { date: day, energy_wh: 0, samples: 0 };
      cur.energy_wh += p.energy_wh; cur.samples += 1; dayMap.set(day, cur);
    }
    const daily = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date)).map(d => ({ date: d.date, energy_wh: Number(d.energy_wh.toFixed(6)), energy_kwh: Number((d.energy_wh / 1000).toFixed(9)), samples: d.samples }));
    const totalWh = await totalSolarEnergy(device.device_id);
    const built = await solarStatusFor(device, now);
    res.json({
      success: true,
      device_id: device.device_id,
      mode: 'hardware',
      data_source: 'hardware',
      demo: false,
      range,
      range_start: since !== null ? new Date(since).toISOString() : null,
      points: all.slice(-300),
      daily,
      total_energy_wh: Number(totalWh.toFixed(6)),
      total_energy_kwh: Number((totalWh / 1000).toFixed(9)),
      connection_state: built.device.connection_state,
      is_live: built.device.is_live,
      offline_timeout_seconds: built.device.offline_timeout_seconds,
      consumption: 'not measured'
    });
  } catch (err) {
    require('../services/logger').safeError('iot_solar_history', err);
    res.status(500).json({ error: 'Failed to retrieve solar history' });
  }
});

async function handleSolarReading(req, res) {
  const token = extractDeviceToken(req);
  if (!validDeviceToken(token)) return res.status(401).json({ error: 'Authentication failed: Missing or invalid device token' });
  const validation = validateSolarPayload(req.body || {});
  if (!validation.valid) return res.status(400).json({ error: 'Invalid solar reading payload', details: validation.errors });
  const v = validation.value;
  const hash = hashDeviceToken(token);
  try {
    const outcome = await db.transaction(async c => {
      const [[device]] = await c.query("SELECT * FROM iot_devices WHERE device_id=? AND device_key_hash=? AND mode='hardware' LIMIT 1", [v.device_id, hash]);
      if (!device) throw httpError(403, 'Unauthorized: invalid device token');
      const [[prev]] = await c.query('SELECT power, reading_timestamp FROM solar_readings WHERE device_id=? AND reading_timestamp IS NOT NULL ORDER BY reading_timestamp DESC LIMIT 1', [device.device_id]);
      const prevMs = prev ? parseUtcDbTimestamp(prev.reading_timestamp) : null;
      if (prev) {
        if (prevMs === v.timestampMs) throw httpError(409, 'Duplicate reading ignored', { duplicate: true });
        if (prevMs !== null && v.timestampMs < prevMs) throw httpError(409, 'Reading timestamp is older than the latest stored reading', { stale: true });
      }
      const energyWh = computeIntervalEnergyWh(prev ? { power: Number(prev.power), timestampMs: prevMs } : null, { power: v.power, timestampMs: v.timestampMs });
      await c.query("INSERT INTO solar_readings (device_id, voltage, current, power, energy_wh, reading_timestamp, source) VALUES (?, ?, ?, ?, ?, ?, 'iot')", [device.device_id, v.voltage, v.current, v.power, energyWh, formatUtcDbTimestamp(v.timestampMs)]);
      const [[sumRow]] = await c.query('SELECT COALESCE(SUM(energy_wh),0) total FROM solar_readings WHERE device_id=?', [device.device_id]);
      const totalWh = Number(sumRow.total || 0);
      await c.query("UPDATE iot_devices SET device_name=COALESCE(device_name, label), connection_status='connected', status='online', health='optimal', voltage=?, current_amps=?, power_kw=?, energy_today_kwh=?, energy_total_kwh=?, last_seen=NOW() WHERE id=?", [v.voltage, v.current / 1000, v.power / 1000000, totalWh / 1000, totalWh / 1000, device.id]);
      await c.query('INSERT INTO iot_telemetry_logs (device_id, voltage, current_amps, power_kw, energy_today_kwh) VALUES (?, ?, ?, ?, ?)', [device.device_id, v.voltage, v.current / 1000, v.power / 1000000, totalWh / 1000]);
      return { device_id: device.device_id, energyWh, totalWh };
    });
    const saved = {
      device_id: outcome.device_id,
      voltage: v.voltage,
      current: v.current,
      power: v.power,
      power_w: v.power / 1000,
      energy_wh: outcome.energyWh,
      reading_timestamp: new Date(v.timestampMs).toISOString(),
      total_energy_wh: Number(outcome.totalWh.toFixed(6)),
      total_energy_kwh: Number((outcome.totalWh / 1000).toFixed(9))
    };
    broadcastTelemetry({
      type: 'solar_reading',
      deviceId: v.device_id,
      mode: 'hardware',
      data_source: 'hardware',
      telemetry: { voltage: v.voltage, current: v.current, current_amps: v.current / 1000, power: v.power, power_w: v.power_w, power_kw: v.power / 1000000, energy_wh: outcome.energyWh, energy_total_kwh: outcome.totalWh / 1000, status: 'online', last_seen: saved.reading_timestamp, timestamp: saved.reading_timestamp }
    });
    res.json({ success: true, message: 'Reading recorded', duplicate: false, saved, connection_state: 'connected', is_live: true });
  } catch (error) {
    if (error.status) {
      const body = { error: error.message };
      if (error.extra) Object.assign(body, error.extra);
      return res.status(error.status).json(body);
    }
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Duplicate reading ignored', duplicate: true });
    require('../services/logger').safeError('solar_reading_save', error);
    res.status(500).json({ error: 'Server error saving IoT reading' });
  }
}

// ── POST /api/iot/readings ────────────────────
// Real hardware ingestion endpoint for ESP32 / ESP8266 or smart inverters.
// Authenticates device using Device Key in header or payload.
router.post('/readings', async (req, res) => {
  const payload = req.body && typeof req.body === 'object' ? req.body : {};
  const isSolarPayload = Object.prototype.hasOwnProperty.call(payload, 'energy_wh') || Object.prototype.hasOwnProperty.call(payload, 'timestamp') || !Object.prototype.hasOwnProperty.call(payload, 'energy_today');
  if (isSolarPayload) return handleSolarReading(req, res);
  const deviceKey = extractDeviceToken(req);
  if (!validDeviceToken(deviceKey)) {
    return res.status(401).json({ error: 'Authentication failed: Missing or invalid device token' });
  }

  const validation = validateHardwarePayload(payload);
  if (!validation.isValid) {
    return res.status(400).json({ error: 'Invalid telemetry payload', details: validation.errors });
  }

  try {
    // Authenticate device against database
    const [[device]] = await db.query(
      `SELECT * FROM iot_devices WHERE device_id = ? AND device_key_hash = ? AND mode='hardware' LIMIT 1`,
      [String(payload.device_id || '').trim().toUpperCase(), crypto.createHash('sha256').update(deviceKey).digest('hex')]
    );

    if (!device) {
      return res.status(403).json({ error: 'Unauthorized: Invalid device ID or key' });
    }

    const voltage=Number(payload.voltage),current=Number(payload.current),power=Number(payload.power),energyToday=Number(payload.energy_today);
    const energyTotal=payload.energy_total==null?null:Number(payload.energy_total);
    const gridImport=payload.grid_import==null?null:Number(payload.grid_import);
    const gridExport=payload.grid_export==null?null:Number(payload.grid_export);
    const batterySoc=payload.battery_soc==null?null:Number(payload.battery_soc);
    const panelTemp=payload.panel_temp==null?null:Number(payload.panel_temp);
    const inverterTemp=payload.inverter_temp==null?null:Number(payload.inverter_temp);

    // Check automated alerts
    const alerts = evaluateAlertRules({
      power_kw: power,
      voltage,
      inverter_temp: inverterTemp,
      battery_soc: batterySoc,
      status: 'online'
    });

    let health = 'optimal';
    if (alerts.some(a => a.severity === 'critical')) health = 'fault';
    else if (alerts.length > 0) health = 'warning';

    await db.transaction(async connection=>{
    // Update current state in iot_devices
    await connection.query(
      `UPDATE iot_devices SET
        voltage = ?,
        current_amps = ?,
        power_kw = ?,
        energy_today_kwh = ?,
        energy_total_kwh = ?,
        grid_import_kw = ?,
        grid_export_kw = ?,
        battery_soc = ?,
        panel_temp = ?,
        inverter_temp = ?,
        connection_status = 'connected',
        status = 'online',
        health = ?,
        last_seen = NOW()
       WHERE id = ?`,
      [voltage, current, power, energyToday, energyTotal, gridImport, gridExport, batterySoc, panelTemp, inverterTemp, health, device.id]
    );

    // Insert log row
    await connection.query(
      `INSERT INTO iot_telemetry_logs
        (device_id, voltage, current_amps, power_kw, energy_today_kwh, grid_import_kw, grid_export_kw, battery_soc, panel_temp, inverter_temp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [device.device_id, voltage, current, power, energyToday, gridImport, gridExport, batterySoc, panelTemp, inverterTemp]
    );

    });

    // Broadcast live update to any active browser dashboard via SSE
    broadcastTelemetry({
      type: 'hardware_reading',
      deviceId: device.device_id,
      mode: 'hardware',
      telemetry: {
        power_kw: power,
        voltage,
        current_amps: current,
        energy_today_kwh: energyToday,
        energy_total_kwh: energyTotal,
        grid_import_kw: gridImport,
        grid_export_kw: gridExport,
        battery_soc: batterySoc,
        panel_temp: panelTemp,
        inverter_temp: inverterTemp,
        health,
        status: 'online',
        timestamp: new Date().toISOString()
      },
      alerts
    });

    res.json({
      success: true,
      message: 'Reading recorded',
      health,
      alerts_count: alerts.length
    });
  } catch (err) {
    require('../services/logger').safeError('operation_failed', err);
    res.status(500).json({ error: 'Server error saving IoT reading' });
  }
});

// ── GET /api/iot/stream ───────────────────────
// Real-Time Server-Sent Events (SSE) telemetry connection
router.get('/stream', requireLogin, deviceAccess, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  // Send initial handshake
  res.write(`data: ${JSON.stringify({ type: 'connected', time: new Date().toISOString() })}\n\n`);

  registerSseClient(res,req);
});

// ── POST /api/iot/simulate-alert ──────────────
// Demonstration / Viva helper tool to trigger live alert scenarios
router.post('/simulate-alert', requireBoss, deviceAccess, async (req, res) => {
  const { scenario, device_id } = req.body;
  const devId=req.iotDevice.device_id;
  if(req.iotDevice.mode!=='simulation'||process.env.ALLOW_SIMULATION!=='true')return res.status(403).json({error:'Simulation helper is disabled for hardware'});

  try {
    let health = 'warning';
    let status = 'warning';
    let message = '';

    if (scenario === 'high_temp') {
      health = 'warning';
      message = 'Inverter operating at 74.2°C (Warning Threshold Exceeded). Cooling fan inspection recommended.';
    } else if (scenario === 'low_gen') {
      health = 'warning';
      message = 'Unexpected low generation (0.42 kW) during peak irradiance. Potential string fuse open.';
    } else if (scenario === 'grid_down') {
      health = 'fault';
      status = 'warning';
      message = 'DISCOM grid blackout detected. Islanding mode active. Operating on battery reserve.';
    } else {
      health = 'optimal';
      status = 'online';
      message = 'All system parameters restored to optimal operating limits.';
    }

    await db.query(`UPDATE iot_devices SET health = ?, status = ? WHERE device_id = ?`, [health, status, devId]);

    // Broadcast test alert to active UI
    broadcastTelemetry({
      type: 'simulated_alert',
      deviceId: devId,
      scenario,
      health,
      status,
      message
    });

    res.json({ success: true, scenario, health, message });
  } catch (err) {
    res.status(500).json({ error: 'Failed to simulate alert' });
  }
});

module.exports = router;
