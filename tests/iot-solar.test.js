const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
const solar=require('../services/iotSolar');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('IoT solar payload validation accepts the example and refuses bad fields and ranges',()=>{
  const now=Date.parse('2026-12-16T12:00:00Z');
  const good={device_id:'SV_SOLAR_001',voltage:5.2,current:120,power:624,energy_wh:0.015,timestamp:'2026-12-16T12:00:00Z'};
  const ok=solar.validateSolarPayload(good,now);
  assert.equal(ok.valid,true,JSON.stringify(ok.errors));
  assert.equal(ok.value.device_id,'SV_SOLAR_001');
  assert.equal(ok.value.power_w,0.624);
  assert.equal(ok.value.timestamp_iso,'2026-12-16T12:00:00.000Z');
  assert.equal(solar.validateSolarPayload({...good,voltage:'5.2',current:'120',power:'624'},now).valid,true,'numeric strings are accepted');
  const badCases=[
    {...good,voltage:33},
    {...good,voltage:-1},
    {...good,current:5001},
    {...good,power:160001},
    {...good,power:100},
    {...good,energy_wh:-0.1},
    {...good,energy_wh:'abc'},
    {...good,timestamp:'2026-12-16'},
    {...good,timestamp:new Date(now+10*60*1000).toISOString()},
    {...good,device_id:'bad id!'},
    {...good,voltage:undefined},
    {device_id:'SV_SOLAR_001',voltage:0,current:0,power:0,timestamp:'2026-12-16T12:00:00Z'}
  ];
  for(const bad of badCases) assert.equal(solar.validateSolarPayload(bad,now).valid,false,'should refuse '+JSON.stringify(bad));
  const zero=solar.validateSolarPayload({device_id:'SV_SOLAR_001',voltage:0,current:0,power:0,energy_wh:0,timestamp:'2026-12-16T12:00:00Z'},now);
  assert.equal(zero.valid,true,'real zero values are valid measurements');
});

test('IoT solar energy integration uses the trapezoid rule and never double counts',()=>{
  const t0=Date.parse('2026-12-16T12:00:00Z');
  assert.equal(solar.computeIntervalEnergyWh(null,{power:624,timestampMs:t0},60),0,'first reading adds no energy');
  const second=solar.computeIntervalEnergyWh({power:624,timestampMs:t0},{power:624,timestampMs:t0+10000},60);
  assert.equal(second,0.001733,'0.624 W for 10 seconds');
  const third=solar.computeIntervalEnergyWh({power:624,timestampMs:t0+10000},{power:1040,timestampMs:t0+20000},60);
  assert.equal(third,0.002311,'average of 624 mW and 1040 mW over 10 seconds');
  assert.equal(solar.computeIntervalEnergyWh({power:624,timestampMs:t0},{power:624,timestampMs:t0},60),0,'duplicate timestamp adds zero');
  assert.equal(solar.computeIntervalEnergyWh({power:624,timestampMs:t0},{power:624,timestampMs:t0-10000},60),0,'out-of-order timestamp adds zero');
  assert.equal(solar.computeIntervalEnergyWh({power:624,timestampMs:t0},{power:624,timestampMs:t0+120000},60),0,'long offline gap is not counted');
  assert.ok(Math.abs((second+third)-0.004044)<1e-9,'intervals add up once');
});

test('IoT connection state marks old readings disconnected and never live',()=>{
  const now=Date.parse('2026-12-16T12:00:00Z');
  const recent=solar.computeConnectionState({reading_timestamp:solar.formatUtcDbTimestamp(now-20000)},now,60);
  assert.equal(recent.connection_state,'connected');
  assert.equal(recent.connected,true);
  assert.equal(recent.is_live,true);
  assert.equal(recent.last_data_at,'2026-12-16T11:59:40.000Z');
  const old=solar.computeConnectionState({reading_timestamp:solar.formatUtcDbTimestamp(now-120000)},now,60);
  assert.equal(old.connection_state,'disconnected');
  assert.equal(old.connected,false);
  assert.equal(old.is_live,false);
  assert.equal(old.last_data_at,'2026-12-16T11:58:00.000Z','last reading time is still shown');
  const configurable=solar.computeConnectionState({reading_timestamp:solar.formatUtcDbTimestamp(now-120000)},now,300);
  assert.equal(configurable.connection_state,'connected','timeout is configurable');
  const none=solar.computeConnectionState(null,now,60);
  assert.equal(none.connection_state,'disconnected');
  assert.equal(none.last_data_at,null);
  assert.equal(solar.parseUtcDbTimestamp('2026-12-16 12:00:00'),Date.parse('2026-12-16T12:00:00Z'));
});

test('IoT migration extends iot_devices and solar_readings on MySQL and Postgres',()=>{
  const mysql=read('database/migrations/007_iot_solar_monitoring.sql');
  const pg=read('supabase/migrations/20261217000001_iot_solar_monitoring.sql');
  for(const [name,sql] of [['mysql',mysql],['postgres',pg]]){
    assert.match(sql,/iot_devices/,'iot_devices migration: '+name);
    assert.match(sql,/device_name/,'device_name column: '+name);
    assert.match(sql,/connection_status/,'connection_status column: '+name);
    assert.match(sql,/solar_readings/,'solar_readings migration: '+name);
    for(const col of ['device_id','voltage','current','power','energy_wh','reading_timestamp']) assert.match(sql,new RegExp('ADD COLUMN( IF NOT EXISTS)? '+col),col+' column: '+name);
    assert.match(sql,/UNIQUE (KEY|INDEX)[^\n]*\(device_id, reading_timestamp\)/,'duplicate guard index: '+name);
  }
  assert.match(mysql,/MODIFY COLUMN solar_system_id INT NULL/);
  assert.match(mysql,/MODIFY COLUMN reading_date DATE NULL/);
  assert.match(pg,/ALTER COLUMN solar_system_id DROP NOT NULL/);
  assert.match(pg,/ALTER COLUMN reading_date DROP NOT NULL/);
});

test('IoT firmware, dashboard and docs stay free, low-voltage and secret-free',()=>{
  const sketch=read('firmware/esp32_ina219_solar/esp32_ina219_solar.ino');
  const guide=read('firmware/README.md');
  const html=read('public/pages/iot.html');
  const routes=read('routes/iot.js');
  assert.match(sketch,/#include <Adafruit_INA219\.h>/);
  assert.match(sketch,/SEND_INTERVAL_MS = 10000UL/);
  assert.match(sketch,/X-Device-Key/);
  assert.match(sketch,/DEVICE_TOKEN\s*=\s*"PASTE_DEVICE_TOKEN_FROM_IOT_PAGE"/);
  assert.match(sketch,/WIFI_PASSWORD\s*=\s*"YOUR_WIFI_PASSWORD"/);
  assert.doesNotMatch(sketch,/WIFI_PASSWORD\s*=\s*"(?!YOUR_WIFI_PASSWORD")[^"]{4,}"/,'no real Wi-Fi password in repo');
  assert.doesNotMatch(sketch,/DEVICE_TOKEN\s*=\s*"(?!PASTE_DEVICE_TOKEN_FROM_IOT_PAGE")[A-Za-z0-9]{32,}"/,'no real device token in repo');
  assert.match(sketch,/retry|queue/i);
  assert.match(guide,/low-voltage DC only/i);
  assert.match(guide,/Never connect household AC mains/i);
  assert.match(html,/Demo mode/);
  assert.match(html,/Connected/);
  assert.match(html,/Disconnected/);
  assert.match(html,/Register device/);
  assert.doesNotMatch(html,/localStorage[^;]*(token|device_token)/i,'token must not be stored in the browser');
  assert.match(routes,/safeDeviceView/);
  assert.match(routes,/router\.get\('\/solar\/devices', requireLogin/);
  assert.match(routes,/router\.get\('\/solar\/history\/:deviceId\?'/);
  assert.match(routes,/router\.get\('\/solar\/live\/:deviceId\?'/);
  assert.match(routes,/router\.get\('\/solar\/status\/:deviceId\?'/);
});

test('IoT dashboard DOM shows connected, disconnected (last reading not live) and demo mode correctly',async()=>{
  const html=read('public/pages/iot.html');
  const nowIso=new Date().toISOString(),oldIso=new Date(Date.now()-600000).toISOString();
  const deviceBase={id:1,device_id:'SV_SOLAR_001',device_name:'Terrace panel 1',mode:'hardware',capacity_kw:1};
  const fixtures={
    '/api/auth/me':{user:{id:1,name:'Boss User',role:'boss'}},
    '/api/iot/solar/devices':{success:true,offline_timeout_seconds:60,devices:[{...deviceBase,demo:false,connection_state:'connected',connected:true,last_data_at:nowIso}]},
    '/api/iot/solar/live/SV_SOLAR_001':{success:true,demo:false,data_source:'hardware',is_live:true,connection_state:'connected',offline_timeout_seconds:60,device:{...deviceBase,demo:false,connection_state:'connected',connected:true,is_live:true,last_data_at:nowIso,offline_timeout_seconds:60},reading:{voltage:5.2,current:120,power:624,power_w:0.624,energy_wh:0.001733,total_energy_wh:0.004044,total_energy_kwh:0.000004044,reading_timestamp:nowIso,is_live:true,data_source:'hardware'}},
    '/api/iot/solar/history/SV_SOLAR_001':{success:true,mode:'hardware',data_source:'hardware',demo:false,points:[{timestamp:nowIso,voltage:5.2,current:120,power:624,power_w:0.624,energy_wh:0.001733}],daily:[{date:nowIso.slice(0,10),energy_wh:0.004044}]}
  };
  const dom=new JSDOM(html,{url:'http://localhost:3000/pages/iot.html',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window;
  w.console={log(){},warn(){},error(){}};
  w.fetch=async(url,opts={})=>{
    const key=String(url).split('?')[0];
    if(key==='/api/auth/csrf')return new Response(JSON.stringify({csrfToken:'fixture-csrf'}),{status:200,headers:{'Content-Type':'application/json'}});
    const payload=fixtures[key]||{success:true};
    return new Response(JSON.stringify(payload),{status:200,headers:{'Content-Type':'application/json'}});
  };
  w.AbortController=AbortController;w.setInterval=()=>1;w.scrollTo=()=>{};
  w.confirm=()=>true;w.matchMedia=()=>({matches:false,addListener(){},addEventListener(){}});
  w.bootstrap={Toast:class{show(){}},Modal:class{show(){}hide(){}static getInstance(){return {hide(){}};}}};
  w.eval(read('public/js/main.js'));
  for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(m[1].trim()&&!/^<script[^>]*\bsrc=/i.test(m[0]))w.eval(m[1]);
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  try{
    await wait(80);
    assert.match(w.document.getElementById('deviceList').textContent,/Terrace panel 1/);
    assert.match(w.document.getElementById('deviceList').textContent,/Connected/);
    assert.equal(w.document.getElementById('mVoltage').textContent,'5.20 V');
    assert.equal(w.document.getElementById('mCurrent').textContent,'120.0 mA');
    assert.equal(w.document.getElementById('mPower').textContent,'0.624 W');
    assert.match(w.document.getElementById('mEnergy').textContent,/0\.0040 Wh/);
    assert.match(w.document.getElementById('mEnergy').textContent,/kWh/);
    assert.equal(w.document.getElementById('mState').textContent,'Connected');
    assert.match(w.document.getElementById('connectionBanner').textContent,/Connected — receiving real sensor readings/);
    assert.equal(w.document.getElementById('chartModeTag').classList.contains('d-none'),true,'real data is not tagged demo');

    // Data stops: last reading stays visible, state is Disconnected and banner says it is not live.
    fixtures['/api/iot/solar/live/SV_SOLAR_001']={success:true,demo:false,data_source:'hardware',is_live:false,connection_state:'disconnected',offline_timeout_seconds:60,device:{...deviceBase,demo:false,connection_state:'disconnected',connected:false,is_live:false,last_data_at:oldIso,offline_timeout_seconds:60},reading:{voltage:5.2,current:120,power:624,power_w:0.624,energy_wh:0.001733,total_energy_wh:0.004044,total_energy_kwh:0.000004044,reading_timestamp:oldIso,is_live:false,data_source:'hardware'}};
    await w.loadDeviceDetail();
    assert.equal(w.document.getElementById('mState').textContent,'Disconnected');
    assert.equal(w.document.getElementById('mVoltage').textContent,'5.20 V','last saved reading is still shown');
    assert.match(w.document.getElementById('connectionBanner').textContent,/Disconnected/);
    assert.match(w.document.getElementById('connectionBanner').textContent,/not live data/i);

    // Demo simulation is labelled Demo mode and never mixed with real readings.
    fixtures['/api/iot/solar/live/SV_SOLAR_001']={success:true,demo:true,data_source:'simulation',is_live:false,connection_state:'demo',offline_timeout_seconds:60,device:{...deviceBase,mode:'simulation',demo:true,connection_state:'demo',connected:false,is_live:false,last_data_at:null},reading:{voltage:230,current:1000,power_w:230,energy_total_kwh:12450,is_live:false,data_source:'simulation',demo:true,reading_timestamp:nowIso}};
    fixtures['/api/iot/solar/history/SV_SOLAR_001']={success:true,mode:'simulation',data_source:'simulation',demo:true,points:[{timestamp:nowIso,voltage:230,current:1000,power_w:230,energy_wh:null,demo:true}],daily:[]};
    await w.loadDeviceDetail();
    assert.match(w.document.getElementById('connectionBanner').textContent,/Demo mode/);
    assert.equal(w.document.getElementById('mState').textContent,'Demo mode');
    assert.match(w.document.getElementById('mPower').textContent,/\(Demo\)/);
    assert.equal(w.document.getElementById('chartModeTag').classList.contains('d-none'),false);
    assert.match(w.document.getElementById('chartModeTag').textContent,/Demo mode/);
  }finally{dom.window.close();}
});
