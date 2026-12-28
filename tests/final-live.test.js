const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const notifications=require('../services/notifications');
const {STAFF_ACCOUNTS,CUSTOMER_ACCOUNTS}=require('../services/hostedBootstrap');

function withEnv(overrides,fn){
  const prior={...process.env};
  for(const [k,v] of Object.entries(overrides)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  return Promise.resolve().then(fn).finally(()=>{for(const k of Object.keys(process.env))if(!(k in prior))delete process.env[k];Object.assign(process.env,prior);});
}

test('Final migration adds pending signup and employee work entry tables in both dialects',()=>{
  const mysql=read('database/migrations/009_accounts_work_entries.sql');
  const pg=read('supabase/migrations/20261228000002_accounts_work_entries.sql');
  for(const [name,sql] of [['mysql',mysql],['postgres',pg]]){
    assert.match(sql,/pending_signups/i,'pending signups: '+name);
    assert.match(sql,/employee_work_entries/i,'work entries: '+name);
    for(const type of ['site_visit','work_note','booking','customer','payment','petrol'])assert.match(sql,new RegExp(type),type+' type: '+name);
  }
  assert.match(pg,/REFERENCES employees\(id\) ON DELETE CASCADE/);
  assert.match(mysql,/FOREIGN KEY \(emp_id\) REFERENCES employees\(id\) ON DELETE CASCADE/);
});

test('Starter staff and customer lists cover the requested roles without duplicate mobiles',()=>{
  assert.equal(STAFF_ACCOUNTS.length,7);
  assert.equal(new Set(STAFF_ACCOUNTS.map(x=>x.phone)).size,7);
  for(const role of ['Site Engineer','Accountant','Operations','Sales','Subsidy','Technician','Manager']){
    assert.ok(STAFF_ACCOUNTS.some(x=>x.designation===role),'missing role '+role);
  }
  assert.ok(!STAFF_ACCOUNTS.some(x=>x.phone==='9484855042'),'staff list must not reuse the boss mobile');
  assert.equal(CUSTOMER_ACCOUNTS.length,3);
  assert.equal(new Set(CUSTOMER_ACCOUNTS.map(x=>x.phone)).size,3);
  assert.equal(new Set(CUSTOMER_ACCOUNTS.map(x=>x.email)).size,3);
  for(const c of CUSTOMER_ACCOUNTS){assert.match(c.phone,/^[6-9]\d{9}$/);assert.match(c.email,/^[^\s@]+@[^\s@]+\.[^\s@]+$/);}
});

test('EMAIL_PROVIDER=brevo sends to any recipient through Brevo and keeps Resend working',async()=>{
  const oldFetch=global.fetch,requests=[];
  global.fetch=async(url,options)=>{requests.push({url:String(url),headers:options.headers,body:JSON.parse(options.body)});return new Response('{}',{status:201});};
  try{
    await withEnv({EMAIL_PROVIDER:'brevo',BREVO_API_KEY:'brevo-fixture',NOTIFICATION_FROM_EMAIL:'SuryaVayu <owner@gmail.com>',RESEND_API_KEY:undefined,NOTIFICATION_MODE:undefined},async()=>{
      assert.equal(notifications.emailProvider(),'brevo');
      assert.equal(notifications.isEmailConfigured(),true);
      const normal=await notifications.sendEmail({to:'friend@example.invalid',subject:'Hello',text:'Body'});
      assert.equal(normal.status,'not_configured','normal mail still needs live mode');
      const otp=await notifications.sendEmail({to:'friend@example.invalid',subject:'Code',text:'Your code',allowWithoutLiveMode:true});
      assert.equal(otp.status,'sent');assert.equal(otp.provider,'brevo');
      assert.equal(requests.length,1);
      assert.equal(requests[0].url,'https://api.brevo.com/v3/smtp/email');
      assert.equal(requests[0].headers['api-key'],'brevo-fixture');
      assert.deepEqual(requests[0].body.sender,{name:'SuryaVayu',email:'owner@gmail.com'});
      assert.deepEqual(requests[0].body.to,[{email:'friend@example.invalid'}]);
      assert.equal(requests[0].body.subject,'Code');
    });
    requests.length=0;
    await withEnv({EMAIL_PROVIDER:'resend',BREVO_API_KEY:undefined,RESEND_API_KEY:'resend-fixture',NOTIFICATION_FROM_EMAIL:'onboarding@resend.dev',NOTIFICATION_MODE:undefined},async()=>{
      assert.equal(notifications.emailProvider(),'resend');
      const otp=await notifications.sendEmail({to:'owner@example.invalid',subject:'Code',text:'Your code',allowWithoutLiveMode:true});
      assert.equal(otp.status,'sent');assert.equal(otp.provider,'resend');
      assert.equal(requests[0].url,'https://api.resend.com/emails');
      assert.equal(requests[0].headers.Authorization,'Bearer resend-fixture');
      assert.deepEqual(requests[0].body.to,['owner@example.invalid']);
    });
  }finally{global.fetch=oldFetch;}
});

async function loginPage(fixtures={}){
  const html=read('public/pages/login.html'),dom=new JSDOM(html,{url:'http://localhost:3000/pages/login.html',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,calls=[];
  w.console={log(){},warn(){},error(){}};
  w.fetch=async(url,opts={})=>{
    calls.push({url:String(url),opts});
    const k=String(url).split('?')[0];
    const payload=k==='/api/auth/csrf'?{csrfToken:'fixture-csrf'}:(fixtures[k]||{success:true,user:null});
    return new Response(JSON.stringify(payload),{status:200,headers:{'Content-Type':'application/json'}});
  };
  w.AbortController=AbortController;w.setInterval=()=>1;w.scrollTo=()=>{};
  w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
  w.matchMedia=()=>({matches:false,addListener(){},addEventListener(){}});
  w.bootstrap={Toast:class{show(){}},Modal:class{show(){}hide(){}static getInstance(){return null;}}};
  w.eval(read('public/js/main.js'));
  for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(m[1].trim()&&!/^<script[^>]*\bsrc=/i.test(m[0]))w.eval(m[1]);
  await new Promise(r=>setTimeout(r,40));
  return {w,dom,calls};
}

test('Login page customer password login, signup OTP and forgot-password flows call the real endpoints',async()=>{
  const fixtures={
    '/api/auth/me':{user:null},
    '/api/auth/customer-login':{success:true,user:{id:11,name:'Ramesh Patel',role:'customer'}},
    '/api/auth/customer-signup':{success:true,email:'new.customer@example.invalid',signupToken:'a'.repeat(48)},
    '/api/auth/customer-signup/verify':{success:true,user:{id:12,name:'New Customer',role:'customer'}},
    '/api/auth/customer-forgot-password':{success:true,message:'If this email is registered, a reset code has been sent.'},
    '/api/auth/customer-reset-password':{success:true,message:'Password reset. Sign in with your new password.'}
  };
  const {w,dom,calls}=await loginPage(fixtures);
  try{
    w.document.getElementById('custIdentifier').value='ramesh.patel@example.invalid';
    w.document.getElementById('custPassword').value='Customer-Pass-2026';
    await w.customerPasswordLogin();
    let call=calls.find(c=>c.url==='/api/auth/customer-login');
    assert.ok(call);assert.deepEqual(JSON.parse(call.opts.body),{identifier:'ramesh.patel@example.invalid',password:'Customer-Pass-2026'});

    w.showView('customerSignup');
    w.document.getElementById('csName').value='New Customer';
    w.document.getElementById('csPhone').value='9876500001';
    w.document.getElementById('csEmail').value='New.Customer@Example.invalid';
    w.document.getElementById('csPassword').value='Customer-Pass-2026';
    w.document.getElementById('csConfirm').value='Customer-Pass-2026';
    await w.requestCustomerSignup();
    call=calls.find(c=>c.url==='/api/auth/customer-signup');
    assert.ok(call);assert.deepEqual(JSON.parse(call.opts.body),{name:'New Customer',phone:'9876500001',email:'new.customer@example.invalid',password:'Customer-Pass-2026'});
    assert.equal(w.document.getElementById('customerSignupOtpPanel').classList.contains('d-none'),false);
    assert.match(w.document.getElementById('csOtpMask').textContent,/^ne\*\*\*@example\.invalid$/);
    w.document.getElementById('csOtp').value='123456';
    await w.verifyCustomerSignup();
    call=calls.find(c=>c.url==='/api/auth/customer-signup/verify');
    assert.ok(call);assert.deepEqual(JSON.parse(call.opts.body),{token:'a'.repeat(48),otp:'123456'});

    w.showView('customerForgot');
    w.document.getElementById('fpEmail').value='new.customer@example.invalid';
    await w.requestCustomerForgot();
    call=calls.find(c=>c.url==='/api/auth/customer-forgot-password');
    assert.ok(call);assert.deepEqual(JSON.parse(call.opts.body),{email:'new.customer@example.invalid'});
    w.document.getElementById('fpOtp').value='654321';
    w.document.getElementById('fpNewPassword').value='Customer-New-Pass-2027';
    w.document.getElementById('fpConfirm').value='Customer-New-Pass-2027';
    await w.resetCustomerPassword();
    call=calls.find(c=>c.url==='/api/auth/customer-reset-password');
    assert.ok(call);assert.deepEqual(JSON.parse(call.opts.body),{email:'new.customer@example.invalid',otp:'654321',newPassword:'Customer-New-Pass-2027'});
  }finally{dom.window.close();}
});

test('Admin page provides staff rename, remove and the employee work-entry section',()=>{
  const admin=read('public/pages/admin.html');
  assert.match(admin,/id="sec-work"/);
  assert.match(admin,/function loadWorkEntries\(/);
  assert.match(admin,/function saveWorkEntry\(/);
  assert.match(admin,/function renameEmp\(/);
  assert.match(admin,/openSetEmpPasswordModal\(\$\{e\.id\}\)/);
  assert.match(admin,/removeEmp\(\$\{e\.id\}\)/);
  for(const type of ['site_visit','work_note','booking','customer','payment','petrol'])assert.match(admin,new RegExp('value="'+type+'"'));
});
