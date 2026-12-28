const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const db=require('../config/db'),bcrypt=require('bcryptjs'),{createApp}=require('../app'),nativeFetch=global.fetch;
class Client{constructor(){this.cookie='';this.token='';}async call(path,method='GET',data){const h={Cookie:this.cookie};if(method!=='GET')h['X-CSRF-Token']=this.token;if(data&&!(data instanceof FormData)){h['Content-Type']='application/json';data=JSON.stringify(data);}const r=await nativeFetch(this.base+path,{method,headers:h,body:data});if(r.headers.get('set-cookie'))this.cookie=r.headers.get('set-cookie').split(';')[0];const j=r.headers.get('content-type')?.includes('application/json')?await r.json():Buffer.from(await r.arrayBuffer());if(j.csrfToken)this.token=j.csrfToken;return {status:r.status,data:j};}async init(base){this.base=base;await this.call('/api/auth/csrf');return this;}}

test('Fix Pass 1 HTTP: Field Ops summary works on Postgres, staff directory is safe, staff approval waits for boss, booking transitions are enforced and the 12-character password rule agrees',async()=>{
  if(!process.env.DB_NAME?.endsWith('_test'))throw Error('Dedicated disposable test database required');
  const prior={...process.env};
  const app=createApp();await app.locals.sessionStore.onReady();
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));}),base='http://127.0.0.1:'+server.address().port;
  try{
    const prefix=String(crypto.randomInt(10000000,99999999));
    const phones={boss:'81'+prefix,emp:'82'+prefix,wait:'83'+prefix,reject:'84'+prefix,customer:'85'+prefix};
    const bossPass=crypto.randomBytes(24).toString('hex'),hash=await bcrypt.hash(bossPass,12);
    await db.query("INSERT INTO users(name,phone,email,role,password,auth_version) VALUES('Synthetic fix boss',?,'boss@example.invalid','boss',?,0)",[phones.boss,hash]);
    const boss=await new Client().init(base);
    assert.equal((await boss.call('/api/auth/password-login','POST',{phone:phones.boss,password:bossPass})).status,200);
    await db.query('DELETE FROM request_limits');

    // Password rule: boss admin password endpoint uses 12 chars.
    let r=await boss.call('/api/users/admin-password','PUT',{newPassword:'short-pass'});
    assert.equal(r.status,400);
    assert.match(r.data.error,/12 characters/);

    // Password rule: existing boss create-employee path still works and rejects short passwords.
    r=await boss.call('/api/employees','POST',{name:'Synthetic short',phone:'86'+prefix,password:'short'});
    assert.equal(r.status,400);
    assert.match(r.data.error,/12 characters/);
    r=await boss.call('/api/employees','POST',{name:'Synthetic fix employee',phone:phones.emp,designation:'Field Engineer',city:'Surat',password:'Employee-Pass-2026'});
    assert.equal(r.status,200);
    const empId=r.data.empId;
    assert.ok(empId);

    // Field Ops summary must load on Postgres (was MySQL-only boolean SUM).
    r=await boss.call('/api/field/admin/visits');
    assert.equal(r.status,200);
    assert.ok(r.data.summary&&Object.prototype.hasOwnProperty.call(r.data.summary,'delayed_visits'));
    r=await boss.call('/api/field/expenses');
    assert.equal(r.status,200);
    assert.equal(r.data.success,true);

    // Staff login and changes.
    const employee=await new Client().init(base);
    r=await employee.call('/api/auth/password-login','POST',{phone:phones.emp,password:'Employee-Pass-2026'});
    assert.equal(r.status,200);
    assert.equal(r.data.mustChangePassword,true);
    r=await employee.call('/api/auth/change-password','POST',{newPassword:'short'});
    assert.equal(r.status,400);
    assert.match(r.data.error,/12 characters/);
    r=await employee.call('/api/auth/change-password','POST',{newPassword:'Employee-Pass-2027'});
    assert.equal(r.status,200);

    // Boss-only employee list stays boss-only. Staff get the safe directory only.
    assert.equal((await employee.call('/api/employees')).status,403);
    assert.equal((await employee.call('/api/employees/requests')).status,403);
    assert.equal((await employee.call('/api/employees/requests/1/approve','PUT',{role:'employee'})).status,403);
    r=await employee.call('/api/employees/directory');
    assert.equal(r.status,200);
    const listed=r.data.employees.find(e=>Number(e.id)===Number(empId));
    assert.ok(listed);
    for(const item of r.data.employees)assert.deepEqual(Object.keys(item).sort(),['active','city','department','designation','id','name']);
    assert.equal(JSON.stringify(r.data).includes(phones.emp),false,'directory must not leak phone numbers');
    assert.equal(/salary|sal_paid|email|password/.test(JSON.stringify(r.data)),false,'directory must not leak salary, email or passwords');
    r=await boss.call('/api/employees');
    assert.equal(r.status,200);
    assert.ok(r.data.employees.some(e=>e.phone===phones.emp&&Object.prototype.hasOwnProperty.call(e,'salary')));

    // Staff signup: stored as pending request, no users row, no session, login blocked.
    r=await boss.call('/api/auth/staff-signup','POST',{name:'Synthetic Pending',phone:phones.wait,password:'short',designation:'Surveyor'});
    assert.equal(r.status,400);
    assert.match(r.data.error,/12 characters/);
    const waiting=await new Client().init(base);
    r=await waiting.call('/api/auth/staff-signup','POST',{name:'Synthetic Pending',phone:phones.wait,email:'pending@example.invalid',city:'Surat',designation:'Surveyor',password:'Staff-Waiting-2026'});
    assert.equal(r.status,200);
    assert.equal(r.data.pending,true);
    let [[userRow]]=await db.query('SELECT COUNT(*) n FROM users WHERE phone=?',[phones.wait]);
    assert.equal(Number(userRow.n),0,'no user row before approval');
    r=await waiting.call('/api/auth/password-login','POST',{phone:phones.wait,password:'Staff-Waiting-2026'});
    assert.equal(r.status,403);
    assert.equal(r.data.code,'PENDING_APPROVAL');
    assert.match(r.data.error,/waiting for the boss/);
    assert.equal((await waiting.call('/api/auth/me')).data.user,null,'pending staff has no session');
    assert.equal((await waiting.call('/api/employees/directory')).status,401);
    assert.equal((await waiting.call('/api/field/admin/visits')).status,401);
    r=await waiting.call('/api/auth/staff-signup','POST',{name:'Synthetic Pending',phone:phones.wait,password:'Staff-Waiting-2026'});
    assert.equal(r.status,409,'duplicate pending request is rejected');
    r=await waiting.call('/api/auth/staff-signup','POST',{name:'Synthetic Existing',phone:phones.emp,password:'Staff-Waiting-2026'});
    assert.equal(r.status,409,'existing account cannot sign up as staff');

    // Boss sees the waiting request with count, picks the role and approves.
    r=await boss.call('/api/employees/requests');
    assert.equal(r.status,200);
    assert.ok(r.data.pendingCount>=1);
    const waitingRequest=r.data.requests.find(x=>x.phone===phones.wait);
    assert.ok(waitingRequest);
    assert.equal(waitingRequest.status,'pending');
    assert.equal((await boss.call('/api/employees/requests/'+waitingRequest.id+'/approve','PUT',{role:'manager'})).status,400);
    r=await boss.call('/api/employees/requests/'+waitingRequest.id+'/approve','PUT',{role:'employee',designation:'Field Surveyor',department:'Solar PV',city:'Surat',salary:32000});
    assert.equal(r.status,200);
    assert.equal((await boss.call('/api/employees/requests/'+waitingRequest.id+'/approve','PUT',{role:'employee'})).status,409,'cannot approve twice');

    // Approved staff can now sign in with the password chosen at signup and read the safe directory.
    const approved=await new Client().init(base);
    r=await approved.call('/api/auth/password-login','POST',{phone:phones.wait,password:'Staff-Waiting-2026'});
    assert.equal(r.status,200);
    assert.equal(r.data.user.role,'employee');
    assert.equal(r.data.mustChangePassword,false);
    assert.equal((await approved.call('/api/employees')).status,403);
    r=await approved.call('/api/employees/directory');
    assert.equal(r.status,200);
    const [[employeeRow]]=await db.query('SELECT designation,department,city,salary,active,must_change_password FROM employees WHERE phone=?',[phones.wait]);
    assert.equal(employeeRow.designation,'Field Surveyor');
    assert.equal(employeeRow.department,'Solar PV');
    assert.equal(employeeRow.city,'Surat');
    assert.equal(Number(employeeRow.salary),32000);
    assert.equal(Number(employeeRow.active),1);
    assert.equal(Number(employeeRow.must_change_password),0);
    const [[decided]]=await db.query('SELECT status,decided_role,designation,reviewed_by,reviewed_at FROM staff_access_requests WHERE id=?',[waitingRequest.id]);
    assert.equal(decided.status,'approved');
    assert.equal(decided.decided_role,'employee');
    assert.equal(decided.designation,'Field Surveyor');
    assert.ok(decided.reviewed_by);
    assert.ok(decided.reviewed_at);

    // Reject path: rejected staff cannot log in, can request again, and boss role approval still works.
    const rejected=await new Client().init(base);
    r=await rejected.call('/api/auth/staff-signup','POST',{name:'Synthetic Rejected',phone:phones.reject,password:'Staff-Reject-2026'});
    assert.equal(r.status,200);
    r=await rejected.call('/api/auth/password-login','POST',{phone:phones.reject,password:'Staff-Reject-2026'});
    assert.equal(r.data.code,'PENDING_APPROVAL');
    r=await boss.call('/api/employees/requests');
    const rejectRequest=r.data.requests.find(x=>x.phone===phones.reject);
    assert.ok(rejectRequest);
    r=await boss.call('/api/employees/requests/'+rejectRequest.id+'/reject','PUT',{review_notes:'Not a staff member'});
    assert.equal(r.status,200);
    r=await rejected.call('/api/auth/password-login','POST',{phone:phones.reject,password:'Staff-Reject-2026'});
    assert.equal(r.status,403);
    assert.equal(r.data.code,'STAFF_REJECTED');
    r=await rejected.call('/api/auth/staff-signup','POST',{name:'Synthetic Rejected',phone:phones.reject,password:'Staff-Retry-2026',designation:'Office Staff'});
    assert.equal(r.status,200,'rejected applicant can request again');
    r=await rejected.call('/api/auth/password-login','POST',{phone:phones.reject,password:'Staff-Reject-2026'});
    assert.equal(r.status,401,'old rejected password no longer matches');
    r=await rejected.call('/api/auth/password-login','POST',{phone:phones.reject,password:'Staff-Retry-2026'});
    assert.equal(r.data.code,'PENDING_APPROVAL');
    r=await boss.call('/api/employees/requests');
    const retryRequest=r.data.requests.find(x=>x.phone===phones.reject);
    r=await boss.call('/api/employees/requests/'+retryRequest.id+'/approve','PUT',{role:'boss',designation:'Operations Lead'});
    assert.equal(r.status,200);
    const promoted=await new Client().init(base);
    r=await promoted.call('/api/auth/password-login','POST',{phone:phones.reject,password:'Staff-Retry-2026'});
    assert.equal(r.status,200);
    assert.equal(r.data.user.role,'boss');
    assert.equal((await promoted.call('/api/employees')).status,200,'approved boss can read full employee list');

    // Booking status transitions: assigned -> approved is rejected (was a 200 bug), reject and reopen still work.
    const [insUser]=await db.query("INSERT INTO users(name,phone,role) VALUES('Synthetic booking customer',?,'customer')",[phones.customer]);
    const [ins]=await db.query("INSERT INTO bookings(user_id,user_name,user_phone,service,visit_date,visit_time,address,status) VALUES(?,?,?,?,?,?,?,'approved')",[insUser.insertId,'Synthetic booking customer',phones.customer,'Solar Site Survey','2027-03-15','10:00 AM','Synthetic fix pass site']);
    const bookingId=ins.insertId;
    r=await boss.call('/api/bookings/'+bookingId+'/assign','PUT',{emp_id:empId});
    assert.equal(r.status,200);
    r=await boss.call('/api/bookings/'+bookingId+'/status','PUT',{status:'approved'});
    assert.equal(r.status,409,'assigned booking cannot move back to approved');
    assert.match(r.data.error,/cannot be changed/);
    let [[bookingRow]]=await db.query('SELECT status FROM bookings WHERE id=?',[bookingId]);
    assert.equal(bookingRow.status,'assigned');
    assert.equal((await boss.call('/api/bookings/'+bookingId+'/status','PUT',{status:'pending'})).status,409);
    assert.equal((await boss.call('/api/bookings/'+bookingId+'/status','PUT',{status:'completed'})).status,409);
    assert.equal((await boss.call('/api/bookings/'+bookingId+'/status','PUT',{status:'rejected'})).status,200);
    r=await boss.call('/api/bookings/'+bookingId+'/status','PUT',{status:'pending'});
    assert.equal(r.status,200,'rejected booking can be reopened');
    [[bookingRow]]=await db.query('SELECT status FROM bookings WHERE id=?',[bookingId]);
    assert.equal(bookingRow.status,'pending');

    // Password rule: employee reset-password rejects short values and generates 12+ character temporary passwords.
    r=await boss.call('/api/employees/'+empId+'/reset-password','PUT',{password:'short'});
    assert.equal(r.status,400);
    assert.match(r.data.error,/12 characters/);
    r=await boss.call('/api/employees/'+empId+'/reset-password','PUT',{});
    assert.equal(r.status,200);
    assert.ok(typeof r.data.newPassword==='string'&&r.data.newPassword.length>=12);
  }finally{
    for(const key of Object.keys(process.env))if(!(key in prior))delete process.env[key];
    Object.assign(process.env,prior);
    require('../services/iotEngine').closeStreams();
    await new Promise(resolve=>server.close(resolve));
    await app.locals.sessionStore.close();
    await db.end();
  }
});
