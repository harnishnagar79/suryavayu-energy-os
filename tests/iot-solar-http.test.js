const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const db=require('../config/db'),bcrypt=require('bcryptjs'),{createApp}=require('../app'),nativeFetch=global.fetch;
class Client{constructor(){this.cookie='';this.token='';}async call(path,method='GET',data){const h={Cookie:this.cookie};if(method!=='GET')h['X-CSRF-Token']=this.token;if(data&&!(data instanceof FormData)){h['Content-Type']='application/json';data=JSON.stringify(data);}const r=await nativeFetch(this.base+path,{method,headers:h,body:data});if(r.headers.get('set-cookie'))this.cookie=r.headers.get('set-cookie').split(';')[0];const j=r.headers.get('content-type')?.includes('application/json')?await r.json():Buffer.from(await r.arrayBuffer());if(j.csrfToken)this.token=j.csrfToken;return {status:r.status,data:j};}async init(base){this.base=base;await this.call('/api/auth/csrf');return this;}}

test('IoT solar HTTP: token auth, validation, duplicates, energy, offline state, history and role scope',async()=>{
  if(!process.env.DB_NAME?.endsWith('_test'))throw Error('Dedicated disposable test database required');
  const prior={...process.env};
  const app=createApp();await app.locals.sessionStore.onReady();
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const base='http://127.0.0.1:'+server.address().port;
  const reading=async(payload,token)=>{const headers={'Content-Type':'application/json'};if(token)headers['X-Device-Key']=token;const r=await nativeFetch(base+'/api/iot/readings',{method:'POST',headers,body:JSON.stringify(payload)});const ct=r.headers.get('content-type')||'';return {status:r.status,data:ct.includes('application/json')?await r.json():await r.text()};};
  const approx=(actual,expected,msg)=>assert.ok(Math.abs(Number(actual)-expected)<1e-6,msg+' expected '+expected+' got '+actual);
  try{
    const prefix=String(crypto.randomInt(10000000,99999999));
    const bossPhone='71'+prefix,empPhone='72'+prefix,custPhone='73'+prefix;
    const bossPass=crypto.randomBytes(24).toString('hex'),hash=await bcrypt.hash(bossPass,12);
    await db.query("INSERT INTO users(name,phone,email,role,password,auth_version) VALUES('Synthetic IoT boss',?,'iotboss@example.invalid','boss',?,0)",[bossPhone,hash]);
    const boss=await new Client().init(base);
    assert.equal((await boss.call('/api/auth/password-login','POST',{phone:bossPhone,password:bossPass})).status,200);
    await db.query('DELETE FROM request_limits');
    const [custIns]=await db.query("INSERT INTO users(name,phone,role) VALUES('Synthetic IoT customer',?,'customer')",[custPhone]);
    const customerId=custIns.insertId;

    // Boss registers a device: the token is returned once and only its hash is stored.
    let r=await boss.call('/api/iot/devices','POST',{device_id:'SV_SOLAR_001',device_name:'Terrace panel 1',customer_id:customerId,mode:'hardware',capacity_kw:1});
    assert.equal(r.status,200);
    const token=r.data.device_token;
    assert.ok(typeof token==='string'&&token.length>=32);
    assert.equal(r.data.deviceKey,token);
    const [[stored]]=await db.query('SELECT device_key,device_key_hash,device_name,mode,connection_status FROM iot_devices WHERE device_id=?',['SV_SOLAR_001']);
    assert.equal(stored.device_key,'REDACTED');
    assert.equal(stored.device_key_hash,crypto.createHash('sha256').update(token).digest('hex'));
    assert.notEqual(stored.device_key_hash,token);
    assert.equal(stored.device_name,'Terrace panel 1');
    assert.equal(stored.mode,'hardware');
    assert.equal((await boss.call('/api/iot/devices','POST',{device_id:'SV_SOLAR_001',device_name:'Duplicate',mode:'hardware'})).status,409);

    // Lists never expose the token or hash. A new device is disconnected.
    r=await boss.call('/api/iot/solar/devices');assert.equal(r.status,200);
    const listed=r.data.devices.find(d=>d.device_id==='SV_SOLAR_001');
    assert.ok(listed);
    assert.equal(listed.connection_state,'disconnected');
    assert.equal(listed.connected,false);
    assert.equal(listed.latest,null);
    const rawList=JSON.stringify(r.data);
    assert.equal(/device_key|device_key_hash|device_token/.test(rawList),false,'solar device list must not expose secrets');
    assert.equal(rawList.includes(token),false,'solar device list must not contain the token');
    r=await boss.call('/api/iot/devices');
    assert.equal(r.status,200);
    assert.equal(/device_key_hash|"device_key"/.test(JSON.stringify(r.data)),false,'legacy device list must not expose secrets');

    const oldReg=await boss.call('/api/iot/devices','POST',{device_id:'SV_SOLAR_OLD',device_name:'Old panel',mode:'hardware'});
    assert.equal(oldReg.status,200);const oldToken=oldReg.data.device_token;
    const otherReg=await boss.call('/api/iot/devices','POST',{device_id:'SV_SOLAR_OTHER',device_name:'Other panel',mode:'hardware'});
    assert.equal(otherReg.status,200);const otherToken=otherReg.data.device_token;

    const t0=Math.floor((Date.now()-20000)/1000)*1000,t1=t0+10000,t2=t1+10000;
    const p1={device_id:'SV_SOLAR_001',voltage:5.2,current:120,power:624,energy_wh:0.015,timestamp:new Date(t0).toISOString()};
    const p2={...p1,timestamp:new Date(t1).toISOString()};
    const p3={device_id:'SV_SOLAR_001',voltage:5.2,current:200,power:1040,energy_wh:0.015,timestamp:new Date(t2).toISOString()};

    // Missing or wrong tokens and bad ranges are refused before anything is stored.
    assert.equal((await reading(p1)).status,401,'missing token');
    assert.equal((await reading(p1,'short-token')).status,401,'short token');
    assert.equal((await reading(p1,'wrong'+'0'.repeat(59))).status,403,'wrong token');
    assert.equal((await reading(p1,oldToken)).status,403,'token of another device');
    const badPayloads=[
      {...p1,voltage:99},
      {...p1,current:-5},
      {...p1,power:100},
      {...p1,energy_wh:-1},
      {...p1,timestamp:'not-a-date'},
      {...p1,timestamp:new Date(Date.now()+3600000).toISOString()},
      {device_id:'SV_SOLAR_001',voltage:5.2,current:120,power:624,energy_wh:0.015}
    ];
    for(const bad of badPayloads){const res=await reading(bad,token);assert.equal(res.status,400,'bad payload should be refused: '+JSON.stringify(bad));}
    let [[cnt]]=await db.query('SELECT COUNT(*) n FROM solar_readings WHERE device_id=?',['SV_SOLAR_001']);
    assert.equal(Number(cnt.n),0,'refused readings are not stored');

    // Valid reading saves. First reading has no previous interval, so interval energy is 0.
    r=await reading(p1,token);assert.equal(r.status,200);assert.equal(r.data.success,true);assert.equal(r.data.saved.duplicate,undefined);
    assert.equal(r.data.saved.voltage,5.2);assert.equal(r.data.saved.current,120);assert.equal(r.data.saved.power,624);assert.equal(r.data.saved.power_w,0.624);
    assert.equal(r.data.saved.energy_wh,0);
    assert.equal(r.data.saved.reading_timestamp,new Date(t0).toISOString());
    [[cnt]]=await db.query('SELECT COUNT(*) n FROM solar_readings WHERE device_id=?',['SV_SOLAR_001']);assert.equal(Number(cnt.n),1);
    const [[savedRow]]=await db.query('SELECT voltage,current,power,energy_wh,source,reading_timestamp FROM solar_readings WHERE device_id=? ORDER BY reading_timestamp DESC LIMIT 1',['SV_SOLAR_001']);
    assert.equal(Number(savedRow.voltage),5.2);assert.equal(Number(savedRow.current),120);assert.equal(Number(savedRow.power),624);assert.equal(savedRow.source,'iot');
    assert.match(String(savedRow.reading_timestamp),/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,'UTC timestamp stored in the database');

    // Duplicate is refused and adds no energy or row.
    r=await reading(p1,token);assert.equal(r.status,409);assert.equal(r.data.duplicate,true);
    [[cnt]]=await db.query('SELECT COUNT(*) n FROM solar_readings WHERE device_id=?',['SV_SOLAR_001']);assert.equal(Number(cnt.n),1);

    // Second reading: 624 mW for 10 seconds = 0.001733 Wh. Repeating it does not double count.
    r=await reading(p2,token);assert.equal(r.status,200);approx(r.data.saved.energy_wh,0.001733,'second interval');approx(r.data.saved.total_energy_wh,0.001733,'total after second');
    r=await reading(p2,token);assert.equal(r.status,409);
    // Third reading: average of 624 mW and 1040 mW over 10 seconds = 0.002311 Wh.
    r=await reading(p3,token);assert.equal(r.status,200);approx(r.data.saved.energy_wh,0.002311,'third interval');approx(r.data.saved.total_energy_wh,0.004044,'total after third');
    [[cnt]]=await db.query('SELECT COUNT(*) n FROM solar_readings WHERE device_id=?',['SV_SOLAR_001']);assert.equal(Number(cnt.n),3);
    r=await reading({...p2,timestamp:new Date(t1-5000).toISOString()},token);assert.equal(r.status,409);assert.equal(r.data.stale,true,'out-of-order timestamp refused');

    // Live and status show connected real data and server-integrated total energy.
    r=await boss.call('/api/iot/solar/live/SV_SOLAR_001');assert.equal(r.status,200);
    assert.equal(r.data.connection_state,'connected');assert.equal(r.data.is_live,true);assert.equal(r.data.demo,false);assert.equal(r.data.data_source,'hardware');
    assert.equal(r.data.reading.voltage,5.2);assert.equal(r.data.reading.current,200);approx(r.data.reading.power_w,1.04,'power W');approx(r.data.reading.total_energy_wh,0.004044,'total energy');
    assert.equal(r.data.reading.is_live,true);
    r=await boss.call('/api/iot/solar/status/SV_SOLAR_001');assert.equal(r.status,200);assert.equal(r.data.connection_state,'connected');

    // History returns stored points, daily energy and total energy without demo data mixed in.
    r=await boss.call('/api/iot/solar/history/SV_SOLAR_001?range=all');assert.equal(r.status,200);
    assert.equal(r.data.data_source,'hardware');assert.equal(r.data.demo,false);
    assert.equal(r.data.points.length,3);
    approx(r.data.points[0].power_w,0.624,'first point power');approx(r.data.points[2].power_w,1.04,'third point power');
    approx(r.data.total_energy_wh,0.004044,'history total');
    const dailySum=r.data.daily.reduce((n,d)=>n+Number(d.energy_wh),0);approx(dailySum,0.004044,'daily energy sum');
    assert.equal((await boss.call('/api/iot/solar/history/SV_SOLAR_001?range=bad')).status,400);

    // Old reading is saved in history, but live/status never show it as live.
    r=await reading({device_id:'SV_SOLAR_OLD',voltage:4.8,current:100,power:480,energy_wh:0,timestamp:new Date(Date.now()-600000).toISOString()},oldToken);
    assert.equal(r.status,200);
    r=await boss.call('/api/iot/solar/live/SV_SOLAR_OLD');assert.equal(r.status,200);
    assert.equal(r.data.is_live,false);assert.equal(r.data.connection_state,'disconnected');assert.equal(r.data.device.connected,false);
    assert.equal(r.data.reading.voltage,4.8);assert.equal(r.data.reading.is_live,false);
    r=await boss.call('/api/iot/solar/status/SV_SOLAR_OLD');assert.equal(r.status,200);assert.equal(r.data.connection_state,'disconnected');assert.equal(r.data.is_live,false);
    r=await boss.call('/api/iot/solar/history/SV_SOLAR_OLD?range=all');assert.equal(r.data.points.length,1,'old reading stays in history');
    const [[storedOld]]=await db.query('SELECT connection_status FROM iot_devices WHERE device_id=?',['SV_SOLAR_OLD']);assert.equal(storedOld.connection_status,'disconnected');

    // Offline timeout is configurable: a 30 second old reading is connected at 60 s, disconnected at 5 s.
    r=await reading({device_id:'SV_SOLAR_OTHER',voltage:3.5,current:80,power:280,energy_wh:0,timestamp:new Date(Date.now()-30000).toISOString()},otherToken);
    assert.equal(r.status,200);
    r=await boss.call('/api/iot/solar/live/SV_SOLAR_OTHER');assert.equal(r.data.connection_state,'connected');
    process.env.IOT_OFFLINE_TIMEOUT_SECONDS='5';
    r=await boss.call('/api/iot/solar/live/SV_SOLAR_OTHER');assert.equal(r.data.connection_state,'disconnected');assert.equal(r.data.is_live,false);
    if(prior.IOT_OFFLINE_TIMEOUT_SECONDS===undefined)delete process.env.IOT_OFFLINE_TIMEOUT_SECONDS;else process.env.IOT_OFFLINE_TIMEOUT_SECONDS=prior.IOT_OFFLINE_TIMEOUT_SECONDS;

    // Staff only see devices of assigned customers; unassigned devices and live reads are hidden.
    r=await boss.call('/api/employees','POST',{name:'Synthetic IoT Engineer',phone:empPhone,designation:'Field Engineer',city:'Surat'});
    assert.equal(r.status,200);
    const empId=r.data.empId,initialPassword=r.data.initialPassword;
    const employee=await new Client().init(base);
    r=await employee.call('/api/auth/password-login','POST',{phone:empPhone,password:initialPassword});
    assert.equal(r.status,200);
    assert.equal((await employee.call('/api/auth/change-password','POST',{newPassword:'Employee-IoT-Pass-2026'})).status,200);
    r=await employee.call('/api/iot/solar/devices');assert.equal(r.status,200);assert.equal(r.data.devices.length,0);
    assert.equal((await employee.call('/api/iot/solar/live/SV_SOLAR_001')).status,404);
    r=await boss.call('/api/solar/assignments','POST',{customer_id:customerId,employee_id:empId});assert.equal(r.status,200);
    r=await employee.call('/api/iot/solar/devices');assert.equal(r.status,200);
    assert.deepEqual(r.data.devices.map(d=>d.device_id),['SV_SOLAR_001']);
    assert.equal((await employee.call('/api/iot/solar/live/SV_SOLAR_001')).status,200);
    assert.equal((await employee.call('/api/iot/solar/live/SV_SOLAR_OTHER')).status,404);
    assert.equal((await employee.call('/api/iot/devices')).status,200,'existing device list still works');

    // Solar customer detail follows the selected period and uses the stored bill rate.
    assert.equal((await boss.call('/api/solar/systems','POST',{customer_id:customerId,capacity_kw:3,expected_daily_kwh:12})).status,200);
    assert.equal((await boss.call('/api/solar/settings','PUT',{billRate:9})).status,200);
    const today=require('../middleware/validation').businessToday();
    assert.equal((await boss.call('/api/solar/readings','POST',{customer_id:customerId,reading_date:today,production_kwh:10,consumption_kwh:12})).status,200);
    r=await boss.call('/api/solar/customers/'+customerId+'?from='+today+'&to='+today);
    assert.equal(r.status,200);assert.equal(r.data.customer.name,'Synthetic IoT customer');
    assert.equal(r.data.readings.length,1);assert.equal(r.data.billRate,9);
    assert.equal(r.data.summary.periodProd,10);
    assert.equal(r.data.period.savingPeriod,90);assert.equal(r.data.period.profitPeriod,-18);assert.equal(r.data.period.unitsToGrid,-2);
    assert.equal((await boss.call('/api/solar/customers/'+customerId+'?from=bad&to='+today)).status,400);
    assert.equal((await employee.call('/api/solar/customers/'+customerId+'?from='+today+'&to='+today)).status,200);

    // Boss overview uses real stored rows and refuses non-boss staff.
    r=await boss.call('/api/users/overview?from='+today+'&to='+today);
    assert.equal(r.status,200);assert.equal(r.data.success,true);
    assert.equal(r.data.stats.totalBookings>=0,true);assert.equal(r.data.generation.totalUnits>=10,true);
    assert.equal(r.data.generation.billRate,9);assert.equal(r.data.profit.fieldExpenses>=0,true);
    assert.equal((await employee.call('/api/users/overview')).status,403);

    // Boss removes a device and its old readings, while the customer account stays.
    const [[removeTarget]]=await db.query('SELECT id FROM iot_devices WHERE device_id=?',['SV_SOLAR_OTHER']);
    assert.equal((await employee.call('/api/iot/devices/'+removeTarget.id,'DELETE')).status,403);
    r=await boss.call('/api/iot/devices/'+removeTarget.id,'DELETE');assert.equal(r.status,200);
    const [[removedDevice]]=await db.query('SELECT COUNT(*) n FROM iot_devices WHERE id=?',[removeTarget.id]);assert.equal(Number(removedDevice.n),0);
    const [[oldReadings]]=await db.query('SELECT COUNT(*) n FROM solar_readings WHERE device_id=?',['SV_SOLAR_OTHER']);assert.equal(Number(oldReadings.n),0,'old device readings removed');
    const [[keptCustomer]]=await db.query('SELECT COUNT(*) n FROM users WHERE id=?',[customerId]);assert.equal(Number(keptCustomer.n),1,'customer account stays');

    // Guests cannot read the new endpoints.
    const guest=await new Client().init(base);
    for(const url of ['/api/iot/solar/devices','/api/iot/solar/live/SV_SOLAR_001','/api/iot/solar/status/SV_SOLAR_001','/api/iot/solar/history/SV_SOLAR_001'])assert.equal((await guest.call(url)).status,401);
  }finally{
    for(const key of Object.keys(process.env))if(!(key in prior))delete process.env[key];
    Object.assign(process.env,prior);
    require('../services/iotEngine').closeStreams();
    await new Promise(resolve=>server.close(resolve));
    await app.locals.sessionStore.close();
    await db.end();
  }
});
