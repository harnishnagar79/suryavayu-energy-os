const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const {emailAddress}=require('../services/otp');
const notifications=require('../services/notifications');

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

test('Email OTP migration touches both dialects and keeps phone nullable-safe',()=>{
  const mysql=read('database/migrations/008_email_otp_login.sql'),pg=read('supabase/migrations/20261219000000_email_otp_login.sql');
  for(const [name,sql] of [['mysql',mysql],['postgres',pg]]){
    assert.match(sql,/email/i,'email column: '+name);
    assert.match(sql,/UNIQUE (KEY|INDEX)[^\n]*email/i,'unique email rule: '+name);
    assert.match(sql,/phone[^\n]*(NULL|DROP NOT NULL)/i,'phone nullable: '+name);
    assert.match(sql,/otp_challenges/i,'OTP table target widened: '+name);
  }
  assert.match(mysql,/MODIFY COLUMN phone VARCHAR\(15\) NULL/);
  assert.match(mysql,/ADD UNIQUE KEY uq_users_email \(email\)/);
  assert.match(pg,/ALTER COLUMN phone DROP NOT NULL/);
  assert.match(pg,/CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email ON users \(LOWER\(email\)\)/);
  assert.match(pg,/ALTER TABLE otp_challenges ALTER COLUMN phone TYPE VARCHAR\(150\)/);
  const schema=read('database/schema.sql');
  assert.match(schema,/phone\s+VARCHAR\(15\)\s+DEFAULT NULL UNIQUE/);
  assert.match(schema,/email\s+VARCHAR\(150\) DEFAULT NULL UNIQUE/);
});

test('Email address validation normalizes case and rejects malformed input',()=>{
  assert.equal(emailAddress('  New.Customer@Example.INVALID '),'new.customer@example.invalid');
  for(const bad of ['', 'not-an-email', 'a@b', 'a b@example.com', '<x>@example.com', 'a'.repeat(140)+'@example.com', null, 42]) assert.equal(emailAddress(bad),null,String(bad));
});

test('sendEmail requires live mode for normal mail but allows email OTP when Resend keys exist',async()=>{
  const oldFetch=global.fetch,prior={...process.env},requests=[];
  Object.assign(process.env,{RESEND_API_KEY:'test-fixture',NOTIFICATION_FROM_EMAIL:'onboarding@resend.dev'});delete process.env.NOTIFICATION_MODE;
  global.fetch=async(url,options)=>{requests.push({url:String(url),body:JSON.parse(options.body)});return new Response('{}',{status:200});};
  try{
    const normal=await notifications.sendEmail({to:'normal@example.invalid',subject:'Hello',text:'Body'});
    assert.equal(normal.status,'not_configured');assert.equal(requests.length,0);
    const otp=await notifications.sendEmail({to:'otp@example.invalid',subject:'Code',text:'Your code',allowWithoutLiveMode:true});
    assert.equal(otp.status,'sent');assert.equal(requests.length,1);assert.equal(requests[0].url,'https://api.resend.com/emails');assert.deepEqual(requests[0].body.to,['otp@example.invalid']);
  }finally{global.fetch=oldFetch;for(const k of Object.keys(process.env))if(!(k in prior))delete process.env[k];Object.assign(process.env,prior);}
});

test('Login page switches to email OTP, sends and verifies with email payload, and keeps phone flow',async()=>{
  const fixtures={
    '/api/auth/me':{user:null},
    '/api/auth/send-otp':{success:true,message:'Verification code sent to your email'},
    '/api/auth/verify-otp':{success:true,isNewUser:true,user:{id:5,name:'Email Customer',role:'customer',email:'new.customer@example.invalid'}}
  };
  const {w,dom,calls}=await loginPage(fixtures);
  try{
    assert.equal(w.document.getElementById('emailField').classList.contains('d-none'),true,'phone is the default channel');
    w.setLoginChannel('email');
    assert.equal(w.document.getElementById('phoneField').classList.contains('d-none'),true);
    assert.equal(w.document.getElementById('emailField').classList.contains('d-none'),false);
    assert.equal(w.document.getElementById('channelEmail').classList.contains('active'),true);
    w.document.getElementById('emailInput').value='New.Customer@Example.invalid';
    await w.sendOTP();
    let call=calls.find(c=>c.url==='/api/auth/send-otp'&&c.opts.method==='POST');
    assert.ok(call);
    assert.deepEqual(JSON.parse(call.opts.body),{channel:'email',email:'new.customer@example.invalid',role:'customer'});
    assert.equal(w.document.getElementById('step1').classList.contains('d-none'),true);
    assert.equal(w.document.getElementById('step2').classList.contains('d-none'),false);
    assert.match(w.document.getElementById('phoneMask').textContent,/^ne\*\*\*@example\.invalid$/);
    [...w.document.querySelectorAll('.otp-input')].forEach((input,i)=>{input.value=String(i+1);});
    await w.verifyOTP();
    call=calls.find(c=>c.url==='/api/auth/verify-otp'&&c.opts.method==='POST');
    assert.ok(call);
    assert.deepEqual(JSON.parse(call.opts.body),{channel:'email',email:'new.customer@example.invalid',otp:'123456',name:'',role:'customer'});
    assert.match(w.document.getElementById('toastBody').textContent,/Welcome/);
    w.goBack();w.setLoginChannel('phone');
    w.document.getElementById('phoneInput').value='9876543210';
    await w.sendOTP();
    const phoneCalls=calls.filter(c=>c.url==='/api/auth/send-otp'&&c.opts.method==='POST');
    const phoneBody=JSON.parse(phoneCalls.at(-1).opts.body);
    assert.equal(phoneBody.phone,'9876543210');assert.equal(phoneBody.role,'customer');assert.equal('email' in phoneBody,false);
  }finally{dom.window.close();}
});

test('Login page translates email and mobile choices in English, Hindi and Gujarati',async()=>{
  const {w,dom}=await loginPage({'/api/auth/me':{user:null}});
  try{
    const text=id=>w.document.getElementById(id).textContent.trim();
    w.setLoginChannel('email');
    w.changeLang('hi');
    assert.equal(w.document.documentElement.lang,'hi');
    assert.equal(text('channelPhone'),'मोबाइल');assert.equal(text('channelEmail'),'ईमेल');
    assert.match(w.document.getElementById('loginSubtitle').textContent,/ईमेल/);
    assert.match(w.document.getElementById('emailHint').textContent,/5 मिनट/);
    assert.match(w.document.title,/साइन इन/);
    w.changeLang('gu');
    assert.equal(w.document.documentElement.lang,'gu');
    assert.equal(text('channelPhone'),'મોબાઇલ');assert.equal(text('channelEmail'),'ઇમેઇલ');
    assert.match(w.document.getElementById('loginSubtitle').textContent,/ઇમેઇલ/);
    assert.match(w.document.getElementById('emailHint').textContent,/5 મિનિટ/);
    w.changeLang('en');
    assert.equal(text('channelPhone'),'Mobile');assert.equal(text('channelEmail'),'Email');
    assert.match(w.document.getElementById('loginSubtitle').textContent,/email address/);
  }finally{dom.window.close();}
});
