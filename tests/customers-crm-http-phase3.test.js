const {failureTrigger,removeFailureTrigger}=require('./support/failure-trigger');
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const db=require('../config/db'),{createApp}=require('../app'),nativeFetch=global.fetch;
class Client{constructor(){this.cookie='';this.token='';}async call(path,method='GET',data){const h={Cookie:this.cookie};if(method!=='GET')h['X-CSRF-Token']=this.token;if(data){h['Content-Type']='application/json';data=JSON.stringify(data);}const r=await nativeFetch(this.base+path,{method,headers:h,body:data});if(r.headers.get('set-cookie'))this.cookie=r.headers.get('set-cookie').split(';')[0];const j=await r.json();if(j.csrfToken)this.token=j.csrfToken;return {status:r.status,data:j};}async init(base){this.base=base;await this.call('/api/auth/csrf');return this;}}
test('Phase3 GAP02/NEW-SEC02/NEW-DB01/NEW-UI01: own profile, property/customer360/CRM real SQL lifecycle',async()=>{
 if(!process.env.DB_NAME?.endsWith('_test'))throw new Error('Disposable test database required');
 const previousEnv={...process.env},codes=new Map();process.env.NOTIFICATION_MODE='live';process.env.TWILIO_ACCOUNT_SID='fixture';process.env.TWILIO_AUTH_TOKEN='fixture';process.env.TWILIO_FROM_NUMBER='+15005550006';
 global.fetch=async(url,options)=>{if(String(url).startsWith('https://api.twilio.com')){const body=new URLSearchParams(options.body);codes.set(body.get('To'),body.get('Body').match(/\b\d{6}\b/)[0]);return new Response('{}',{status:201});}return nativeFetch(url,options);};
 const app=createApp();await app.locals.sessionStore.onReady();const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));}),base='http://127.0.0.1:'+server.address().port;
 try{
  const prefix=String(crypto.randomInt(10000000,99999999)),phones=['91','92','93','94','95'].map(x=>x+prefix),pass=crypto.randomBytes(24).toString('hex'),hash=await require('bcryptjs').hash(pass,12);
  const [made]=await db.query("INSERT INTO users(name,phone,email,role,password) VALUES('Synthetic profile admin',?,'admin@example.invalid','boss',?)",[phones[0],hash]);
  const boss=await new Client().init(base);assert.equal((await boss.call('/api/auth/password-login','POST',{phone:phones[0],password:pass})).status,200);
  async function customer(phone){const c=await new Client().init(base);assert.equal((await c.call('/api/auth/send-otp','POST',{phone})).status,200);const verified=await c.call('/api/auth/verify-otp','POST',{phone,otp:codes.get('+91'+phone),name:'Synthetic profile customer'});assert.equal(verified.status,200);c.id=verified.data.user.id;return c;}
  const owner=await customer(phones[1]),other=await customer(phones[2]);
  async function employee(phone){const r=await boss.call('/api/employees','POST',{name:'Synthetic reviewer',phone});assert.equal(r.status,200);const c=await new Client().init(base);assert.equal((await c.call('/api/auth/password-login','POST',{phone,password:r.data.initialPassword})).status,200);assert.equal((await c.call('/api/auth/change-password','POST',{newPassword:crypto.randomBytes(24).toString('hex')})).status,200);c.employeeId=r.data.empId;return c;}
  const assigned=await employee(phones[3]),outsider=await employee(phones[4]);await db.query('DELETE FROM request_limits');
  const ownProfile=await owner.call('/api/users/me');assert.equal(ownProfile.status,200);assert.equal(ownProfile.data.user.id,owner.id);assert.equal('password' in ownProfile.data.user,false);assert.equal('auth_version' in ownProfile.data.user,false);
  const updated=await owner.call('/api/users/me','PUT',{name:'Updated synthetic owner',email:'owner@example.invalid',state:'Gujarat'});assert.equal(updated.status,200);assert.equal(updated.data.user.phone,phones[1]);assert.equal(updated.data.user.role,'customer');
  const refreshed=await owner.call('/api/users/me');assert.equal(refreshed.data.user.name,'Updated synthetic owner');assert.equal(refreshed.data.user.email,'owner@example.invalid');
  for(const data of [{role:'boss'},{phone:phones[2]},{id:other.id},{password:'Not-An-Allowed-Field'},{name:''},{name:'<b>unsafe</b>'},{email:'invalid-email'}])assert.equal((await owner.call('/api/users/me','PUT',data)).status,400);
  assert.equal((await other.call('/api/users/me')).data.user.email,null);
  assert.equal((await assigned.call('/api/users/me','PUT',{name:'Updated synthetic reviewer',email:'reviewer@example.invalid'})).status,200);
  const [[staffMetadata]]=await db.query('SELECT e.name employee_name,e.email employee_email,u.name user_name,u.email user_email FROM employees e JOIN users u ON u.id=e.user_id WHERE e.id=?',[assigned.employeeId]);assert.equal(staffMetadata.employee_name,staffMetadata.user_name);assert.equal(staffMetadata.employee_email,staffMetadata.user_email);assert.equal(staffMetadata.employee_email,'reviewer@example.invalid');
  assert.equal((await boss.call('/api/solar/assignments','POST',{customer_id:owner.id,employee_id:assigned.employeeId})).status,200);
  const body={property_name:'Rooftop <b>fixture</b>',property_type:'residential',address:'123 Synthetic Site Road',city:'Ahmedabad',state:'Gujarat',pincode:'382418',roof_area_sqft:0,monthly_bill:0};
  let r=await owner.call('/api/properties','POST',body);assert.equal(r.status,200);const pid=r.data.propertyId;
  const listed=await owner.call('/api/properties');assert.equal(listed.data.properties[0].id,pid);assert.equal(Number(listed.data.properties[0].roof_area_sqft),0);
  assert.equal((await other.call('/api/properties?user_id='+owner.id)).data.properties.length,0);
  assert.equal((await outsider.call('/api/properties?user_id='+owner.id)).status,404);
  for(const method of ['PUT','DELETE'])assert.equal((await outsider.call('/api/properties/'+pid,method,method==='PUT'?{city:'Surat'}:undefined)).status,404);
  assert.equal((await outsider.call('/api/properties','POST',{...body,user_id:owner.id})).status,404);
  assert.equal((await other.call('/api/properties/'+pid,'PUT',{city:'Surat'})).status,404);
  assert.equal((await assigned.call('/api/properties?user_id='+owner.id)).status,200);
  assert.equal((await assigned.call('/api/properties/'+pid,'PUT',{monthly_bill:0,roof_area_sqft:300})).status,200);
  const profile=await boss.call('/api/users/profile/'+owner.id);assert.equal(profile.status,200);assert.equal(profile.data.profile.customer.role,'customer');assert.ok(Object.hasOwn(profile.data.profile.customer,'email'));assert.equal(profile.data.profile.properties.length,1);
  assert.equal((await owner.call('/api/users/profile/'+other.id)).status,403);assert.equal((await assigned.call('/api/users/profile/'+owner.id)).status,403);
  assert.equal((await boss.call('/api/users/profile/'+owner.id+'/notes','POST',{note_text:'Synthetic internal note'})).status,200);
  assert.equal((await boss.call('/api/users/profile/999999999/notes','POST',{note_text:'Must not orphan'})).status,404);
  const deal=await boss.call('/api/crm/deals','POST',{title:'Synthetic solar opportunity',customer_id:owner.id,assigned_rep_id:assigned.employeeId,deal_value:50000,proposed_kw:3});assert.equal(deal.status,200);const did=deal.data.dealId;
  assert.equal((await assigned.call('/api/crm/deals/'+did)).status,200);assert.equal((await outsider.call('/api/crm/deals/'+did)).status,404);
  assert.equal((await outsider.call('/api/crm/deals')).data.deals.length,0);assert.equal((await outsider.call('/api/crm/pipeline')).data.summary.totalDeals,0);assert.equal((await owner.call('/api/crm/deals')).status,403);
  assert.equal((await outsider.call('/api/crm/deals','POST',{title:'Unassigned attempt',customer_id:owner.id})).status,404);
  assert.equal((await assigned.call('/api/crm/deals/'+did,'PUT',{assigned_rep_id:outsider.employeeId})).status,403);
  assert.equal((await assigned.call('/api/crm/deals/'+did+'/stage','PUT',{stage:'closed_won',expected_stage:'lead_captured'})).status,400);
  assert.equal((await assigned.call('/api/crm/deals/'+did+'/stage','PUT',{stage:'site_audit_scheduled',expected_stage:'stale'})).status,409);
  let previous='lead_captured';for(const stage of ['site_audit_scheduled','site_audit_completed','proposal_sent','negotiation','closed_won']){assert.equal((await assigned.call('/api/crm/deals/'+did+'/stage','PUT',{stage,expected_stage:previous})).status,200);previous=stage;}
  assert.equal((await assigned.call('/api/crm/pipeline')).data.summary.wonCount,1);
  assert.equal((await assigned.call('/api/crm/deals/'+did,'PUT',{deal_value:100})).status,409);
  assert.equal((await boss.call('/api/crm/deals/'+did,'DELETE')).status,200);assert.equal((await assigned.call('/api/crm/deals/'+did)).status,404);
  const [[retained]]=await db.query('SELECT archived_at FROM deals WHERE id=?',[did]);assert.ok(retained.archived_at);
  // Force audit insertion failure after the business INSERT, proving rollback across both writes.
  await failureTrigger(db,'phase3_customer_event_failure','INSERT','operational_events');
  try{
   assert.equal((await assigned.call('/api/users/me','PUT',{name:'Rollback staff metadata'})).status,500);
   const [[rolledBackStaff]]=await db.query('SELECT e.name employee_name,u.name user_name FROM employees e JOIN users u ON u.id=e.user_id WHERE e.id=?',[assigned.employeeId]);assert.equal(rolledBackStaff.employee_name,'Updated synthetic reviewer');assert.equal(rolledBackStaff.user_name,'Updated synthetic reviewer');
   assert.equal((await owner.call('/api/properties','POST',{...body,property_name:'Rollback property fixture'})).status,500);
   assert.equal((await boss.call('/api/users/profile/'+owner.id+'/notes','POST',{note_text:'Rollback note fixture'})).status,500);
   assert.equal((await boss.call('/api/crm/deals','POST',{title:'Rollback deal fixture',customer_id:owner.id})).status,500);
   for(const [table,column,value] of [['customer_properties','property_name','Rollback property fixture'],['customer_notes','note_text','Rollback note fixture'],['deals','title','Rollback deal fixture']]){const [[count]]=await db.query('SELECT COUNT(*) n FROM '+table+' WHERE '+column+'=?',[value]);assert.equal(count.n,0);}
  }finally{await removeFailureTrigger(db,'phase3_customer_event_failure','operational_events');}
  const [booking]=await db.query("INSERT INTO bookings(user_id,user_name,user_phone,service,visit_date,visit_time,address,property_id,status) VALUES(?,?,?,'Solar','2099-01-05','10:00 AM','Synthetic test address',?,'pending')",[owner.id,'Synthetic owner',phones[1],pid]);
  assert.equal((await owner.call('/api/properties/'+pid,'DELETE')).status,409);
  await db.query("UPDATE bookings SET status='rejected' WHERE id=?",[booking.insertId]);
  assert.equal((await owner.call('/api/properties/'+pid,'DELETE')).status,200);assert.equal((await owner.call('/api/properties')).data.properties.length,0);const [[property]]=await db.query('SELECT archived_at FROM customer_properties WHERE id=?',[pid]);assert.ok(property.archived_at);
  const [[events]]=await db.query("SELECT COUNT(*) n FROM operational_events WHERE entity_type='deal' AND entity_id=?",[did]);assert.equal(events.n,7);
 }finally{global.fetch=nativeFetch;await new Promise(resolve=>server.close(resolve));await app.locals.sessionStore.close();await db.end();for(const key of Object.keys(process.env))if(!(key in previousEnv))delete process.env[key];Object.assign(process.env,previousEnv);}
});
