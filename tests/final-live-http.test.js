const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const db=require('../config/db'),{createApp}=require('../app');
const bootstrap=require('../services/hostedBootstrap');
const nativeFetch=global.fetch;
const brevo=[];
class Client{
  constructor(){this.cookie='';this.token='';}
  async request(path,method='GET',body=null,extra={}){
    const headers={...extra.headers};if(this.cookie)headers.Cookie=this.cookie;
    if(!['GET','HEAD'].includes(method)&&extra.csrf!==false)headers['X-CSRF-Token']=this.token;
    if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
    const res=await nativeFetch(this.base+path,{method,headers,body});
    const cookie=res.headers.get('set-cookie');if(cookie)this.cookie=cookie.split(';')[0];
    const data=res.headers.get('content-type')?.includes('application/json')?await res.json():await res.text();
    if(data&&data.csrfToken)this.token=data.csrfToken;
    return {status:res.status,data,headers:res.headers};
  }
  async init(){await this.request('/api/auth/csrf');return this;}
  async login(identifier,password){return this.request('/api/auth/customer-login','POST',{identifier,password});}
  async staffLogin(phone,password){return this.request('/api/auth/password-login','POST',{phone,password});}
}

test('Final live HTTP flow: starter accounts, customer signup/OTP/login/reset, staff controls and saved work entries',async()=>{
  if(!process.env.DB_NAME?.endsWith('_test'))throw new Error('Dedicated disposable test database required');
  const priorEnv={...process.env};
  process.env.NOTIFICATION_MODE='disabled';
  process.env.EMAIL_PROVIDER='brevo';
  process.env.BREVO_API_KEY='brevo-test-fixture';
  process.env.NOTIFICATION_FROM_EMAIL='owner@gmail.com';
  delete process.env.RESEND_API_KEY;
  global.fetch=async(url,options)=>{
    const text=String(url);
    if(text.startsWith('https://api.brevo.com')){
      const payload=JSON.parse(options.body);
      brevo.push({to:payload.to[0].email,subject:payload.subject,text:payload.textContent,html:payload.htmlContent});
      return new Response('{}',{status:201});
    }
    return nativeFetch(url,options);
  };
  const app=createApp();await app.locals.sessionStore.onReady();
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const base='http://127.0.0.1:'+server.address().port;
  const client=async()=>{const c=new Client();c.base=base;await c.init();return c;};
  const clearLimits=()=>db.query('DELETE FROM request_limits');
  try{
    const [[count]]=await db.query('SELECT COUNT(*) n FROM users');assert.equal(Number(count.n),0,'Fresh migration must not seed demo rows');

    // Protected page shells redirect guests to login before static HTML is served.
    for(const page of ['admin','dashboard','field','technician','sales','accounting','operations','service','support','subsidy-manage','iot','booking']){
      const r=await nativeFetch(base+'/pages/'+page+'.html',{redirect:'manual'});
      assert.equal(r.status,302,'guest must redirect: '+page);
      assert.equal(r.headers.get('location'),'/pages/login.html');
    }
    assert.equal((await nativeFetch(base+'/pages/login.html',{redirect:'manual'})).status,200,'login page stays public');
    assert.equal((await nativeFetch(base+'/pages/index.html',{redirect:'manual'})).status,200,'home page stays public');

    // Starter accounts: idempotent, real password logins, exactly the requested roles and customers.
    process.env.BOOTSTRAP_ACCOUNTS='true';
    process.env.BOOTSTRAP_STAFF_PASSWORD='Staff-Pass-2026';
    process.env.BOOTSTRAP_CUSTOMER_PASSWORD='Customer-Pass-2026';
    const first=await bootstrap.bootstrapAccountsFromEnv();
    assert.equal(first.staffCreated,7);assert.equal(first.customersCreated,3);
    const second=await bootstrap.bootstrapAccountsFromEnv();
    assert.equal(second.staffCreated,0);assert.equal(second.customersCreated,0);
    const [[staffCount]]=await db.query("SELECT COUNT(*) n FROM users WHERE role='employee'");assert.equal(Number(staffCount.n),7);
    const [[custCount]]=await db.query("SELECT COUNT(*) n FROM users WHERE role='customer'");assert.equal(Number(custCount.n),3);
    const seededCustomer=await client();
    assert.equal((await seededCustomer.login('8800000101','Customer-Pass-2026')).status,200);
    const byEmail=await client();
    assert.equal((await byEmail.login('PRIYA.SHAH@EXAMPLE.COM','Customer-Pass-2026')).status,200);
    const siteEngineer=await client();
    const staffLogin=await siteEngineer.staffLogin('8800000001','Staff-Pass-2026');
    assert.equal(staffLogin.status,200);assert.equal(staffLogin.data.user.role,'employee');
    await clearLimits();

    // Customers cannot open staff shells; signed-in users can open shared customer pages.
    for(const page of ['admin','field','technician','sales','accounting','operations']){
      const r=await nativeFetch(base+'/pages/'+page+'.html',{headers:{Cookie:seededCustomer.cookie},redirect:'manual'});
      assert.equal(r.status,302,'customer must be blocked from '+page);
      assert.equal(r.headers.get('location'),'/pages/dashboard.html');
    }
    for(const page of ['dashboard','service','support','subsidy-manage','iot','booking']){
      const r=await nativeFetch(base+'/pages/'+page+'.html',{headers:{Cookie:seededCustomer.cookie},redirect:'manual'});
      assert.equal(r.status,200,'signed-in customer can open '+page);
    }
    assert.equal((await nativeFetch(base+'/pages/admin.html',{headers:{Cookie:siteEngineer.cookie},redirect:'manual'})).status,200,'staff can open admin shell');
    assert.equal((await nativeFetch(base+'/pages/booking.html',{headers:{Cookie:siteEngineer.cookie},redirect:'manual'})).status,200,'staff can open booking page after sign-in');

    // Boss account from env.
    process.env.BOOTSTRAP_ADMIN_NAME='Live Owner';
    process.env.BOOTSTRAP_ADMIN_PHONE='9111111111';
    process.env.BOOTSTRAP_ADMIN_PASSWORD='Owner-Pass-2026';
    const adminResult=await bootstrap.bootstrapAdminFromEnv();assert.equal(adminResult.created,true);
    const boss=await client();assert.equal((await boss.staffLogin('9111111111','Owner-Pass-2026')).status,200);
    await clearLimits();
    assert.equal((await nativeFetch(base+'/pages/admin.html',{headers:{Cookie:boss.cookie},redirect:'manual'})).status,200,'boss can open admin shell');

    // Free audit validation, saved lead, and in-app notification for boss + Sales staff.
    const salesStaff=await client();assert.equal((await salesStaff.staffLogin('8800000004','Staff-Pass-2026')).status,200);
    const publicLead=await client();
    const badLeads=[
      [{name:'N'.repeat(61),phone:'9876511111',email:'',state:'Gujarat'},'name'],
      [{name:'Phone Long',phone:'+91 9876511112 9',email:'',state:'Gujarat'},'phone'],
      [{name:'Email Long',phone:'9876511113',email:'a'.repeat(145)+'@example.invalid',state:'Gujarat'},'email']
    ];
    for(const [payload,field] of badLeads){
      const r=await publicLead.request('/api/leads','POST',payload);
      assert.equal(r.status,400,'invalid lead must fail: '+field);
      assert.equal(r.data.error,'Please fix the highlighted fields');
      assert.ok(r.data.fields[field],'field error missing: '+field);
    }
    const savedLead=await publicLead.request('/api/leads','POST',{name:'  Phone Lead  ',phone:'+91 98765 43210',email:'lead@example.invalid',state:'Gujarat'});
    assert.equal(savedLead.status,200,JSON.stringify(savedLead.data));
    for(const account of [boss,salesStaff]){
      const list=await account.request('/api/notifications');
      assert.equal(list.status,200);
      assert.ok(list.data.notifications.some(n=>n.message==='New free audit request: Phone Lead, 9876543210'),'audit notification missing');
      const unread=await account.request('/api/notifications/unread-count');
      assert.ok(Number(unread.data.count)>=1,'unread audit notification missing');
    }
    const engineerNotifs=await siteEngineer.request('/api/notifications');
    assert.equal(engineerNotifs.data.notifications.some(n=>String(n.message).includes('Phone Lead')),false,'non-sales staff should not receive audit notification');
    await clearLimits();

    // Customer signup with email OTP and password, then login with phone and email.
    const signupEmail='friend.customer@example.invalid';
    const signupPayload={name:'Friend Customer',phone:'9876500001',email:signupEmail,password:'Friend-Pass-2026'};
    const signup=await client();
    const started=await signup.request('/api/auth/customer-signup','POST',signupPayload);
    assert.equal(started.status,200);assert.match(started.data.signupToken,/^[a-f0-9]{48}$/);
    assert.equal(brevo.length,1);assert.equal(brevo[0].to,signupEmail);assert.match(brevo[0].subject,/verification/i);
    assert.match(brevo[0].text,/valid for 1 minute 30 seconds/i);
    const [[signupChallenge]]=await db.query("SELECT expires_at FROM otp_challenges WHERE phone=? AND purpose='signup_email'",[signupEmail]);
    const signupTtl=Number(signupChallenge.expires_at)-Date.now();
    assert.ok(signupTtl>80*1000 && signupTtl<=90*1000,'signup email OTP must expire in 90 seconds, got '+signupTtl);
    const signupCode=brevo[0].text.match(/\b\d{6}\b/)[0];
    assert.equal((await signup.request('/api/auth/customer-signup/verify','POST',{token:started.data.signupToken,otp:signupCode==='000000'?'000001':'000000'})).status,400);
    await db.query("UPDATE otp_challenges SET expires_at=? WHERE phone=? AND purpose='signup_email'",[Date.now()-1000,signupEmail]);
    assert.equal((await signup.request('/api/auth/customer-signup/verify','POST',{token:started.data.signupToken,otp:signupCode})).status,400,'expired signup code must be rejected after 90 seconds');
    const resent=await signup.request('/api/auth/customer-signup','POST',signupPayload);
    assert.equal(resent.status,200);assert.match(resent.data.signupToken,/^[a-f0-9]{48}$/);
    assert.equal(brevo.length,2);assert.equal(brevo[1].to,signupEmail);assert.match(brevo[1].subject,/verification/i);
    assert.match(brevo[1].text,/valid for 1 minute 30 seconds/i);
    const resentCode=brevo[1].text.match(/\b\d{6}\b/)[0];
    const [[resentChallenge]]=await db.query("SELECT expires_at FROM otp_challenges WHERE phone=? AND purpose='signup_email'",[signupEmail]);
    const resentTtl=Number(resentChallenge.expires_at)-Date.now();
    assert.ok(resentTtl>80*1000 && resentTtl<=90*1000,'resent signup code must also expire in 90 seconds, got '+resentTtl);
    const verified=await signup.request('/api/auth/customer-signup/verify','POST',{token:resent.data.signupToken,otp:resentCode});
    assert.equal(verified.status,200);assert.equal(verified.data.user.role,'customer');assert.equal(verified.data.user.email,signupEmail);
    assert.equal((await signup.request('/api/auth/customer-signup','POST',{name:'Duplicate',phone:'9876500001',email:signupEmail,password:'Friend-Pass-2026'})).status,409);
    const loginPhone=await client();
    const lp=await loginPhone.login('9876500001','Friend-Pass-2026');assert.equal(lp.status,200);assert.equal(lp.data.user.role,'customer');
    const loginEmail=await client();
    const le=await loginEmail.login('FRIEND.CUSTOMER@EXAMPLE.INVALID','Friend-Pass-2026');assert.equal(le.status,200);
    assert.equal((await (await client()).login('9876500001','Wrong-Pass-2026')).status,401);
    await clearLimits();

    // Forgot-password by email OTP and sign in with the new password.
    const forgot=await client();
    assert.equal((await forgot.request('/api/auth/customer-forgot-password','POST',{email:signupEmail})).status,200);
    assert.equal(brevo.length,3);assert.equal(brevo[2].to,signupEmail);assert.match(brevo[2].subject,/reset/i);
    assert.match(brevo[2].text,/valid for 5 minutes/i);
    const [[resetChallenge]]=await db.query("SELECT expires_at FROM otp_challenges WHERE phone=? AND purpose='reset_email'",[signupEmail]);
    const resetTtl=Number(resetChallenge.expires_at)-Date.now();
    assert.ok(resetTtl>290*1000 && resetTtl<=300*1000,'reset email OTP must stay at 5 minutes, got '+resetTtl);
    const resetCode=brevo[2].text.match(/\b\d{6}\b/)[0];
    assert.equal((await forgot.request('/api/auth/customer-reset-password','POST',{email:signupEmail,otp:resetCode,newPassword:'short'})).status,400);
    assert.equal((await forgot.request('/api/auth/customer-reset-password','POST',{email:signupEmail,otp:resetCode,newPassword:'Friend-New-Pass-2027'})).status,200);
    assert.equal((await (await client()).login('9876500001','Friend-Pass-2026')).status,401);
    assert.equal((await (await client()).login(signupEmail,'Friend-New-Pass-2027')).status,200);
    await clearLimits();

    // Site booking requires a signed-in customer session at both page and API layers.
    let bookingDate=new Date();bookingDate.setUTCDate(bookingDate.getUTCDate()+21);while([0,6].includes(bookingDate.getUTCDay()))bookingDate.setUTCDate(bookingDate.getUTCDate()+1);
    const bookingPayload={full_name:'Priya Shah',phone:'8800000101',email:'priya.shah@example.invalid',service:'Solar Panels',visit_date:bookingDate.toISOString().slice(0,10),visit_time:'10:00 AM',address:'123 Live Booking Test Site',city:'Ahmedabad',state:'Gujarat',pincode:'380015',electricity_bill:2500};
    const guestBooking=await client();
    assert.equal((await guestBooking.request('/api/bookings','POST',bookingPayload)).status,401,'guest booking POST must return 401');
    assert.equal((await boss.request('/api/bookings','POST',bookingPayload)).status,403,'non-customer cannot place a customer site booking');
    const customerBooking=await seededCustomer.request('/api/bookings','POST',bookingPayload);
    assert.equal(customerBooking.status,200,JSON.stringify(customerBooking.data));
    const ownBookings=await seededCustomer.request('/api/bookings');
    assert.ok(ownBookings.data.bookings.some(b=>b.id===customerBooking.data.bookingId),'signed-in customer can book and see the booking');
    await clearLimits();

    // Boss renames a staff member, changes the password and removes another staff member.
    const rename=await boss.request('/api/employees/1','PUT',{name:'Rakesh Site Engineer'});
    assert.equal(rename.status,200);
    const resetStaff=await boss.request('/api/employees/1/reset-password','PUT',{password:'Staff-Pass-2027'});
    assert.equal(resetStaff.status,200);
    assert.equal((await (await client()).staffLogin('8800000001','Staff-Pass-2026')).status,401);
    const renamed=await client();const rl=await renamed.staffLogin('8800000001','Staff-Pass-2027');assert.equal(rl.status,200);assert.equal(rl.data.user.name,'Rakesh Site Engineer');
    const removed=await boss.request('/api/employees/2','DELETE');
    assert.equal(removed.status,200);
    assert.notEqual((await (await client()).staffLogin('8800000002','Staff-Pass-2026')).status,200);
    await clearLimits();

    // Employee work entries: all six types save to the employee account and show to the boss.
    const entries=[
      {entry_type:'site_visit',title:'Site visit at Nikol',customer_name:'Friend Customer',customer_phone:'9876500001',description:'Roof measured and shadow checked',work_date:'2026-12-28'},
      {entry_type:'work_note',title:'Follow-up note',description:'Call customer about 3 kW quote\nSecond line',work_date:'2026-12-28'},
      {entry_type:'booking',title:'Booking for survey',customer_name:'Friend Customer',customer_phone:'9876500001',description:'Requested morning slot',work_date:'2026-12-29'},
      {entry_type:'customer',title:'New customer enquiry',customer_name:'Priya Shah',customer_phone:'8800000102',description:'Wants subsidy details',work_date:'2026-12-28'},
      {entry_type:'payment',title:'Advance payment',customer_name:'Friend Customer',amount:25000,description:'UPI reference TEST-001',work_date:'2026-12-28'},
      {entry_type:'petrol',title:'Petrol for site travel',amount:650,distance_km:38.5,description:'Two-wheeler fuel bill',work_date:'2026-12-28'}
    ];
    for(const payload of entries){const r=await renamed.request('/api/work','POST',payload);assert.equal(r.status,200,payload.entry_type+' '+JSON.stringify(r.data));assert.ok(r.data.id);}
    assert.equal((await renamed.request('/api/work','POST',{entry_type:'payment',title:'No amount',customer_name:'X'})).status,400);
    const own=await renamed.request('/api/work');assert.equal(own.status,200);assert.equal(own.data.entries.length,6);
    assert.ok(own.data.entries.every(e=>e.employee_name==='Rakesh Site Engineer'));assert.equal('employees' in own.data,false);
    assert.equal(Number(own.data.entries.find(e=>e.entry_type==='payment').amount),25000);
    // Sign out and sign in again: the same rows remain.
    await renamed.request('/api/auth/logout','POST');
    const again=await client();assert.equal((await again.staffLogin('8800000001','Staff-Pass-2027')).status,200);
    assert.equal((await again.request('/api/work')).data.entries.length,6);
    // A second employee sees none of these rows.
    const otherStaff=await client();assert.equal((await otherStaff.staffLogin('8800000003','Staff-Pass-2026')).status,200);
    assert.equal((await otherStaff.request('/api/work')).data.entries.length,0);
    // Boss sees all six, employee name, and can filter to the employee.
    const bossView=await boss.request('/api/work');assert.equal(bossView.status,200);assert.equal(bossView.data.entries.length,6);
    assert.ok(bossView.data.entries.every(e=>e.employee_name==='Rakesh Site Engineer'));assert.ok(Array.isArray(bossView.data.employees));
    const filtered=await boss.request('/api/work?emp_id=1&entry_type=petrol');assert.equal(filtered.data.entries.length,1);assert.equal(Number(filtered.data.entries[0].amount),650);
  }finally{
    global.fetch=nativeFetch;for(const k of Object.keys(process.env))if(!(k in priorEnv))delete process.env[k];Object.assign(process.env,priorEnv);
    require('../services/iotEngine').closeStreams();
    if(server)await new Promise(resolve=>server.close(resolve));
    await app.locals.sessionStore.close();await db.end();
  }
});
