const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const {validPassword,PASSWORD_MESSAGE}=require('../services/otp');

async function page(file,fixtures={}){
  const html=read('public/pages/'+file),dom=new JSDOM(html,{url:'http://localhost:3000/pages/'+file,runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,calls=[];
  w.console={log(){},warn(){},error(){}};
  w.fetch=async(url,opts={})=>{
    calls.push({url:String(url),opts});
    const k=String(url).split('?')[0];
    if(k==='/api/auth/csrf')return new Response(JSON.stringify({csrfToken:'fixture-csrf'}),{status:200,headers:{'Content-Type':'application/json'}});
    const payload=fixtures[k]||{success:true,user:{id:1,name:'Admin',role:'boss'},bookings:[],requests:[],notifications:[],employees:[],tasks:[],customers:[],profiles:[],deals:[],stats:{}};
    return new Response(JSON.stringify(payload),{status:200,headers:{'Content-Type':'application/json'}});
  };
  w.AbortController=AbortController;w.setInterval=()=>1;w.scrollTo=()=>{};
  w.confirm=()=>true;w.prompt=()=>null;
  w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
  w.matchMedia=()=>({matches:false,addListener(){},addEventListener(){}});
  w.bootstrap={Toast:class{show(){}},Modal:class{show(){}hide(){}static getInstance(){return {hide(){}};}}};
  w.Chart=class{destroy(){}};
  w.eval(read('public/js/main.js'));
  for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(m[1].trim()&&!/^<script[^>]*\bsrc=/i.test(m[0]))w.eval(m[1]);
  await new Promise(r=>setTimeout(r,40));
  return {w,dom,calls};
}
const buttonTexts=row=>[...row.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(Boolean).sort();

test('Fix Pass 1: field summary SQL is portable and uses CASE instead of MySQL boolean SUM',()=>{
  const field=read('routes/field.js');
  assert.match(field,/SUM\(CASE WHEN status='assigned' AND scheduled_date<\? THEN 1 ELSE 0 END\) delayed_visits/);
  assert.doesNotMatch(field,/SUM\(status=/);
  assert.match(field,/router\.get\('\/admin\/visits',requireBoss/);
});

test('Fix Pass 1: password rule agrees at 12 characters across server and UI',()=>{
  assert.equal(validPassword('short'),false);
  assert.equal(validPassword('a'.repeat(11)),false);
  assert.equal(validPassword('a'.repeat(12)),true);
  assert.equal(validPassword('Safe-password-2026'),true);
  assert.equal(validPassword('a'.repeat(73)),false);
  assert.equal(validPassword('é'.repeat(40)),false,'multibyte passwords over 72 bytes must be rejected');
  assert.match(PASSWORD_MESSAGE,/12 characters/);
  for(const file of ['routes/auth.js','routes/users.js','routes/employees.js']){
    const source=read(file);
    assert.match(source,/PASSWORD_MESSAGE/,'server route must use the shared password message: '+file);
    assert.doesNotMatch(source,/between 6 and 72|length < 6|at least 6 characters/i);
  }
  const admin=read('public/pages/admin.html');
  const login=read('public/pages/login.html');
  for(const html of [admin,login]){
    assert.doesNotMatch(html,/at least 6 characters|min 6 characters|Minimum 6 characters|password\.length\s*<\s*6/i);
    assert.match(html,/at least 12 characters/i);
  }
  assert.match(login,/id="recoveryPassword"[^>]*minlength="12"/);
  assert.match(admin,/for \(let i = 0; i < 14; i\+\+\)/);
});

test('Fix Pass 1: login page has no demo admin credentials and shows the waiting-for-approval state',async()=>{
  const html=read('public/pages/login.html');
  assert.doesNotMatch(html,/9484855042|Admin-Secure-2026|Auto-Fill|fillAdminDemo|gradient-text/);
  assert.match(html,/Waiting for approval/);
  assert.match(html,/id="step1"/);
  assert.match(html,/id="staffWaitingPanel"/);
  const fixtures={'/api/auth/me':{user:null},'/api/auth/staff-signup':{success:true,pending:true,message:'Your staff access request is sent.'}};
  const {w,dom,calls}=await page('login.html',fixtures);
  try{
    assert.equal(w.document.getElementById('step1').classList.contains('d-none'),false,'customer OTP flow is first');
    assert.equal(w.document.getElementById('step2').classList.contains('d-none'),true,'OTP panel is closed initially');
    assert.equal(w.document.getElementById('staffLoginPanel').classList.contains('d-none'),true,'staff panel is a separate view');
    assert.equal(w.document.getElementById('staffRecoveryPanel').parentElement.classList.contains('d-none'),true);
    w.document.getElementById('staffName').value='Sita Staff';
    w.document.getElementById('staffPhoneSignup').value='9876500011';
    w.document.getElementById('staffEmail').value='sita@example.invalid';
    w.document.getElementById('staffCity').value='Surat';
    w.document.getElementById('staffDesig').value='Surveyor';
    w.document.getElementById('staffNewPassword').value='Staff-Request-2026';
    w.document.getElementById('staffConfirmPassword').value='Staff-Request-2026';
    await w.submitStaffSignup();
    const call=calls.find(c=>c.url==='/api/auth/staff-signup'&&c.opts.method==='POST');
    assert.ok(call,'staff signup calls the server');
    const body=JSON.parse(call.opts.body);
    assert.equal(body.phone,'9876500011');
    assert.equal(body.password,'Staff-Request-2026');
    assert.equal(body.designation,'Surveyor');
    assert.equal(w.document.getElementById('staffWaitingPanel').classList.contains('d-none'),false);
    assert.equal(w.document.getElementById('staffSignupPanel').classList.contains('d-none'),true);
    assert.match(w.document.getElementById('staffWaitingPanel').textContent,/Waiting for approval/);
    assert.equal(calls.some(c=>c.url==='/api/auth/password-login'),false,'signup must not sign the user in');
  }finally{dom.window.close();}
});

test('Fix Pass 1: admin bookings show only valid actions for each status and show server errors',async()=>{
  const bookings=[
    {id:1,user_name:'A',status:'pending',admin_review_status:'not_required',service:'Solar',visit_date:'2027-01-01',visit_time:'09:00 AM'},
    {id:2,user_name:'B',status:'approved',assigned_to:null,admin_review_status:'not_required',service:'Solar',visit_date:'2027-01-01',visit_time:'10:00 AM'},
    {id:3,user_name:'C',status:'assigned',assigned_to:9,assigned_name:'Eng',admin_review_status:'not_required',service:'Solar',visit_date:'2027-01-01',visit_time:'11:00 AM'},
    {id:4,user_name:'D',status:'rejected',admin_review_status:'not_required',service:'Solar',visit_date:'2027-01-01',visit_time:'12:00 PM'},
    {id:5,user_name:'E',status:'completed',admin_review_status:'not_required',service:'Solar',visit_date:'2027-01-01',visit_time:'01:00 PM'},
    {id:6,user_name:'F',status:'pending',admin_review_status:'pending_review',service:'Solar',visit_date:'2027-01-01',visit_time:'02:00 PM'}
  ];
  const {w,dom,calls}=await page('admin.html',{'/api/bookings':{success:true,bookings}});
  try{
    await w.loadBookings('all',null);
    const row=id=>w.document.querySelector(`[data-booking-id="${id}"]`);
    assert.deepEqual(buttonTexts(row(1)),['Approve','Reject']);
    assert.deepEqual(buttonTexts(row(2)),['Assign','Reject']);
    assert.deepEqual(buttonTexts(row(3)),['Reject']);
    assert.deepEqual(buttonTexts(row(4)),['Reopen']);
    assert.equal(buttonTexts(row(5)).length,0);
    assert.match(row(5).textContent,/No actions/);
    assert.deepEqual(buttonTexts(row(6)),['Review']);
    // Reject requires confirmation: a cancelled confirm sends no request.
    w.confirm=()=>false;
    const before=calls.filter(c=>c.url.includes('/api/bookings/3/status')).length;
    await w.setBkStatus(3,'rejected');
    assert.equal(calls.filter(c=>c.url.includes('/api/bookings/3/status')).length,before);
    // Server rejection message reaches the toast.
    const original=w.fetch;
    w.fetch=async(url,opts={})=>{
      calls.push({url:String(url),opts});
      if(String(url)==='/api/auth/csrf')return new Response(JSON.stringify({csrfToken:'fixture-csrf'}),{status:200,headers:{'Content-Type':'application/json'}});
      if(String(url).includes('/api/bookings/3/status'))return new Response(JSON.stringify({error:'A assigned booking cannot be changed to approved'}),{status:409,headers:{'Content-Type':'application/json'}});
      return original(url,opts);
    };
    await w.setBkStatus(3,'approved');
    assert.match(w.document.getElementById('toastBody').textContent,/cannot be changed to approved/);
  }finally{dom.window.close();}
});

test('Fix Pass 1: admin staff access requests show count and approve with chosen role and designation',async()=>{
  const request={id:7,name:'Sita Staff',phone:'9876500001',email:'sita@example.invalid',city:'Surat',requested_designation:'Surveyor',status:'pending'};
  const {w,dom,calls}=await page('admin.html',{
    '/api/employees':{success:true,employees:[{id:1,name:'Eng One',phone:'9876500002',designation:'Field Engineer',active:true,salary:20000}]},
    '/api/employees/requests':{success:true,requests:[request],pendingCount:1}
  });
  try{
    await w.loadEmp();
    await new Promise(r=>setTimeout(r,30));
    assert.equal(w.document.getElementById('staffReqCount').textContent,'1');
    assert.equal(w.document.getElementById('staffReqCount').classList.contains('d-none'),false);
    const row=w.document.querySelector('[data-request-id="7"]');
    assert.ok(row);assert.match(row.textContent,/Sita Staff/);
    w.openApproveStaffRequest(7);
    assert.equal(w.document.getElementById('reqDesignation').value,'Surveyor');
    assert.equal(w.document.getElementById('reqCity').value,'Surat');
    assert.equal(w.document.getElementById('reqRole').value,'employee');
    w.document.getElementById('reqDepartment').value='Solar PV';
    w.document.getElementById('reqSalary').value='25000';
    await w.submitApproveStaffRequest();
    const approve=calls.find(c=>c.url==='/api/employees/requests/7/approve'&&c.opts.method==='PUT');
    assert.ok(approve);
    const body=JSON.parse(approve.opts.body);
    assert.equal(body.role,'employee');
    assert.equal(body.designation,'Surveyor');
    assert.equal(body.department,'Solar PV');
    assert.equal(body.city,'Surat');
    assert.equal(String(body.salary),'25000');
    await w.rejectStaffRequest(7);
    assert.ok(calls.find(c=>c.url==='/api/employees/requests/7/reject'&&c.opts.method==='PUT'));
  }finally{dom.window.close();}
});

test('Fix Pass 1: staff pages use the safe directory and dashboard keeps boss and staff on the page',async()=>{
  const operations=read('public/pages/operations.html');
  assert.match(operations,/\/api\/employees\/directory/);
  assert.doesNotMatch(operations,/api\('\/api\/employees'\)/);
  assert.match(operations,/renderOpsActions/);
  assert.match(operations,/err\.message \|\| 'Failed to update booking'/);
  const accounting=read('public/pages/accounting.html');
  assert.match(accounting,/\/api\/employees\/directory/);
  assert.match(accounting,/canSeePayroll/);
  assert.match(accounting,/Restricted/);
  const dashboard=read('public/pages/dashboard.html');
  assert.match(dashboard,/const isStaff = user\.role === 'boss' \|\| user\.role === 'employee'/);
  assert.match(dashboard,/if \(!isCustomer && !isStaff\)/);
  assert.doesNotMatch(dashboard,/window\.location\.href = \(user\.role === 'boss' \|\| user\.role === 'employee'\) \? 'admin\.html'/);
  assert.doesNotMatch(dashboard,/Customer-only portal: staff go/);
  const booking=read('public/pages/booking.html');
  assert.doesNotMatch(booking,/textContent\s*=.*&bull;/i);
  assert.match(booking,/confContact'\)\.textContent = .*•/);
});

test('Fix Pass 1: accounting page gives staff the safe list and hides salary data',async()=>{
  const {w,dom,calls}=await page('accounting.html',{
    '/api/auth/me':{user:{id:5,name:'Staff User',role:'employee'}},
    '/api/employees/directory':{success:true,employees:[{id:1,name:'Eng One',designation:'Field Engineer',department:'Solar PV',city:'Surat',active:true}]}
  });
  try{
    await w.loadPayroll();
    const employeeCalls=calls.filter(c=>c.url.split('?')[0]==='/api/employees');
    assert.equal(employeeCalls.length,0,'staff must not call the boss-only /api/employees list');
    assert.ok(calls.some(c=>c.url==='/api/employees/directory'));
    assert.match(w.document.getElementById('payrollTbody').textContent,/Eng One/);
    assert.match(w.document.getElementById('payrollTbody').textContent,/Restricted/);
    assert.doesNotMatch(w.document.getElementById('payrollTbody').textContent,/₹/);
    assert.equal(w.document.getElementById('kpiTotalSalary').textContent,'Restricted');
  }finally{dom.window.close();}
});

test('Admin sidebar has the grouped v2 menu, profile and clean sign out',()=>{
  const dom=new JSDOM(read('public/pages/admin.html'));
  try{
    const d=dom.window.document;
    const sidebar=d.querySelector('.admin-sidebar');
    const nav=d.querySelector('.admin-sidebar nav.nav.flex-column');
    assert.ok(sidebar,'desktop sidebar exists');
    assert.ok(nav,'desktop sidebar navigation exists');
    const groups=[...nav.querySelectorAll('.side-group')].map(el=>el.textContent.replace(/\s+/g,' ').trim());
    assert.deepEqual(groups,['Main Menu','Records','Workspace','Team & Finance','Admin','Employee Workspaces']);
    const items=[...nav.querySelectorAll('a.nav-link, button.nav-link')];
    assert.deepEqual(items.map(el=>el.textContent.replace(/\s+/g,' ').trim()),[
      'Executive Overview','My Work Entries','Operational Tasks',
      'Site Bookings','Support Tickets','Service Tickets','Free Audit Leads','Customer Database','Customer 360',
      'Sales CRM','Field Visits & Expenses','Solar Telemetry',
      'Field Engineers','Payroll & Salary',
      'Website Settings','Subsidy Applications','Roles & Access','Languages',
      'Field Engineer','Sales Executive','Service Technician','Operations Manager','Accountant & Finance','Subsidy Officer',
      'HR','Solar Monitor','General Employee'
    ]);
    for(const el of items){
      const target=(el.getAttribute('onclick')||'').match(/showSec\('([^']+)'/);
      if(target)assert.ok(d.getElementById('sec-'+target[1]),'menu target exists: '+target[1]);
      const href=el.getAttribute('href');
      if(href)assert.ok(fs.existsSync(path.join(__dirname,'..','public','pages',href)),'menu link exists: '+href);
    }
    for(const label of ['Free Audit Leads','Field Engineers','Customer Database','Customer 360','Payroll & Salary','Field Visits & Expenses','Website Settings']){
      assert.ok(items.find(el=>el.textContent.replace(/\s+/g,' ').trim()===label).classList.contains('boss-only'),'boss-only role check kept: '+label);
    }
    const workspaceLabels=['Field Engineer','Sales Executive','Service Technician','Operations Manager','Accountant & Finance','Subsidy Officer'];
    for(const label of workspaceLabels){
      const el=items.find(x=>x.textContent.replace(/\s+/g,' ').trim()===label);
      assert.equal(el.getAttribute('target'),'_blank','workspace opens in new tab: '+label);
    }
    assert.equal(items.filter(el=>el.textContent.replace(/\s+/g,' ').trim()==='Field Engineer').length,1,'workspace link appears once');
    assert.ok(!d.getElementById('adminLinksV3'),'duplicate admin block removed');
    assert.equal(d.querySelectorAll('.admin-sidebar .side-role').length,1);
    assert.ok(d.getElementById('sideProfileName'));
    assert.ok(d.getElementById('sideAvatar'));
    const signout=sidebar.querySelector('.side-footer .admin-signout');
    assert.ok(signout,'sidebar footer has sign out');
    assert.equal(signout.getAttribute('onclick'),'logout()');
    assert.equal(signout.textContent.replace(/\s+/g,' ').trim(),'Sign Out');
    const dash=d.getElementById('adminDashboardLink');
    assert.ok(dash);
    assert.equal(dash.getAttribute('href'),'dashboard.html');
    assert.equal(dash.textContent.replace(/\s+/g,' ').trim(),'Dashboard');
    const css=read('public/css/style.css');
    assert.match(css,/\.admin-sidebar\s*\{[^}]*position:\s*sticky/);
    assert.match(css,/\.admin-sidebar\s*\{[^}]*overflow-y:\s*auto/);
    assert.match(css,/\.admin-sidebar \.nav-link\.active::before/);
    assert.match(read('public/pages/admin.html'),/const label = user\.role === 'boss' \? 'Executive \/ Boss'/);
  }finally{dom.window.close();}
});

test('Dashboard stays open for boss and staff and hides customer-only sections',async()=>{
  for(const [role,badge,name] of [['boss','Executive Dashboard','Boss User'],['employee','Staff Dashboard','Staff User']]){
    const {w,dom,calls}=await page('dashboard.html',{
      '/api/auth/me':{user:{id:1,name,role,phone:'9000000001'}},
      '/api/users/me':{success:true,user:{id:1,name,role,phone:'9000000001',state:'Gujarat'}},
      '/api/notifications':{success:true,notifications:[]}
    });
    try{
      assert.equal(w.document.getElementById('portalBadge').textContent,badge);
      assert.equal(w.document.getElementById('greetName').textContent,name.split(' ')[0]);
      assert.ok(w.document.getElementById('sec-properties').classList.contains('d-none'));
      assert.ok(w.document.getElementById('sec-bookings').classList.contains('d-none'));
      assert.ok(w.document.getElementById('dashBookVisit').classList.contains('d-none'));
      assert.ok(calls.some(c=>c.url==='/api/users/me'));
      assert.ok(calls.some(c=>c.url==='/api/notifications'));
      assert.equal(calls.some(c=>c.url.startsWith('/api/properties')),false);
      assert.equal(calls.some(c=>c.url.startsWith('/api/bookings')),false);
      assert.equal(calls.some(c=>c.url==='/api/solar/my-system'),false);
    }finally{dom.window.close();}
  }
});

test('Server page guard protects all listed pages and blocks customers from staff pages',()=>{
  const app=read('app.js');
  for(const page of ['admin','dashboard','field','technician','sales','accounting','operations','service','support','subsidy-manage','iot','booking']){
    assert.ok(app.includes(`'/pages/${page}.html'`),'missing protected page: '+page);
  }
  assert.match(app,/if\(!user\) return res\.redirect\(302,'\/pages\/login\.html'\)/);
  assert.match(app,/user\.role!=='boss' && user\.role!=='employee'/);
  assert.match(app,/res\.redirect\(302,'\/pages\/dashboard\.html'\)/);
  assert.ok(app.indexOf('protectedPages = new Set') < app.indexOf("express.static(path.join(__dirname,'public')"), 'page guard must run before static files');
});

test('Site booking requires login and a customer session, and keeps the success dashboard button',()=>{
  const app=read('app.js');
  assert.match(app,/const protectedPages = new Set\(\[[^\]]*'\/pages\/booking\.html'[^\]]*\]\)/,'booking page must be protected');
  assert.doesNotMatch(app,/const staffOnlyPages = new Set\(\[[^\]]*'\/pages\/booking\.html'/,'staff must keep access to the booking page after sign-in');
  const bookings=read('routes/bookings.js');
  assert.match(bookings,/router\.post\('\/', requireCustomer,/,'booking POST must require a signed-in customer');
  assert.doesNotMatch(bookings,/INSERT INTO users\(name, phone, role, password, state\)/,'guest booking must not create customer accounts');
  assert.match(read('public/pages/booking.html'),/href="dashboard\.html"/,'success screen keeps the dashboard button');
});

test('Free audit form limits phone, name and email input and strips non-digits',()=>{
  const html=read('public/index.html');
  assert.match(html,/id="leadName"[^>]*maxlength="60"/);
  assert.match(html,/id="leadPhone"[^>]*maxlength="10"[^>]*inputmode="tel"[^>]*oninput="normalizeLeadPhoneInput\(this\)"/);
  assert.match(html,/id="leadEmail"[^>]*maxlength="150"/);
  assert.match(html,/function normalizeLeadPhoneInput\(input\)/);
  assert.match(html,/replace\(\/\\D\/g, ''\)\.slice\(0, 10\)/);
  assert.match(html,/name\.length > 60/);
  assert.match(html,/email\.length > 150/);
});

test('Lead API validates long fields and notifies boss plus Sales/Admin staff in-app',()=>{
  const leads=read('routes/leads.js');
  assert.match(leads,/cleanName\.length > 60/);
  assert.match(leads,/digits\.length > 12/);
  assert.match(leads,/cleanEmail\.length > 150/);
  assert.match(leads,/createInAppNotification/);
  assert.match(leads,/New free audit request: \$\{name\}, \$\{phone\}/);
  assert.match(leads,/u\.role = 'boss'/);
  assert.match(leads,/LIKE '%sales%'/);
  assert.match(leads,/LIKE '%admin%'/);
  assert.doesNotMatch(leads,/sendEmail\(/,'lead route must not email the customer');
});

test('Admin audit count and list share one response, with polling and visibility refresh',async()=>{
  const html=read('public/pages/admin.html');
  assert.match(html,/id="st-leads"/);
  assert.match(html,/id="leadsCount"/);
  assert.match(html,/setInterval\(refreshAdminData, 30000\)/);
  assert.match(html,/addEventListener\('visibilitychange'/);
  assert.match(html,/id="adminNotifBadge"/);
  assert.match(html,/loadNotifications\(\);/);
  const source=html.slice(html.indexOf('async function loadLeads()'),html.indexOf('async function updateLeadStatus'));
  const dom=new JSDOM('<span id="st-leads"></span><span id="leadsCount"></span><table><tbody id="leadsTbody"></tbody></table>',{runScripts:'dangerously',url:'http://audit.invalid/'});
  try{
    const w=dom.window;
    w.eval(read('public/js/main.js').match(/function escapeHtml\(value\) \{[^\n]+/)[0]);
    const leads=[
      {id:1,name:'Asha Lead',phone:'9876500001',email:'',state:'Gujarat',status:'new',created_at:'2026-12-28T00:00:00Z'},
      {id:2,name:'Bharat Lead',phone:'9876500002',email:'b@example.invalid',state:'Gujarat',status:'new',created_at:'2026-12-28T00:01:00Z'}
    ];
    w.api=async()=>({success:true,leads});
    w.eval(source);
    await w.loadLeads();
    assert.equal(w.document.getElementById('st-leads').textContent,'2');
    assert.equal(w.document.getElementById('leadsCount').textContent,'2');
    assert.equal(w.document.querySelectorAll('#leadsTbody tr').length,2);
    assert.match(w.document.getElementById('leadsTbody').textContent,/Asha Lead/);
  }finally{dom.window.close();}
});

test('Signup email OTP expiry is 90 seconds while login and reset stay at 5 minutes',()=>{
  const otp=require('../services/otp');
  assert.equal(otp.SIGNUP_OTP_TTL_MS,90*1000);
  assert.equal(otp.OTP_TTL_MS,5*60*1000);
  const source=read('services/otp.js');
  assert.match(source,/purpose===EMAIL_PURPOSES\.signup\?SIGNUP_OTP_TTL_MS:OTP_TTL_MS/);
  assert.match(source,/valid for \$\{validFor\}/);
  const html=read('public/pages/login.html');
  assert.match(html,/Code is valid for 1 minute 30 seconds/);
  assert.match(html,/valid for 5 minutes/,'login OTP hint must stay at 5 minutes');
  assert.match(html,/id="csResendTimer">1:30</);
  assert.match(html,/function resendCustomerSignupOtp\(/);
  assert.match(html,/function setSignupOtpTimer\(seconds = 90\)/);
});

test('Rebuilt login page keeps approved design, OTP boxes, countdown, resend and current IDs working',async()=>{
  const html=read('public/pages/login.html');
  assert.match(html,/url\('\.\.\/img\/panel\.jpg'\)/);
  assert.match(html,/id="tabSignin"/);assert.match(html,/id="tabSignup"/);
  assert.match(html,/id="heroPill"/);assert.match(html,/id="rememberMe"/);
  assert.match(html,/id="csPasswordStrength"/);assert.match(html,/id="csStrengthText"/);
  assert.match(html,/Your details are private and encrypted\./);
  assert.match(html,/Did not get the email\? Check Spam, or tap Resend code\./);
  assert.equal((html.match(/class="cs-otp-box"/g)||[]).length,6,'six separate signup OTP boxes are required');
  for(const id of ['custIdentifier','custPassword','staffPhoneInput','staffPassword','csName','csPhone','csEmail','csPassword','csConfirm','csSubmitBtn','customerSignupOtpPanel','csOtp','csOtpMask','csVerifyBtn','fpEmail','fpOtp','fpNewPassword','fpConfirm','fpResetBtn','phoneInput','emailInput','nameInput','channelPhone','channelEmail','loginSubtitle','emailHint','timer','phoneMask','accountCard','adminBtn2']) assert.match(html,new RegExp('id="'+id+'"'),'missing existing ID: '+id);
  const fixtures={'/api/auth/me':{user:null},'/api/auth/customer-signup':{success:true,email:'new.customer@example.invalid',signupToken:'a'.repeat(48),message:'Verification code sent to your email'}};
  const {w,dom,calls}=await page('login.html',fixtures);
  try{
    const d=w.document;
    assert.equal(d.getElementById('tabSignin').classList.contains('on'),true);
    assert.equal(d.getElementById('step1').classList.contains('d-none'),false);
    assert.match(d.getElementById('heroPill').textContent,/Secure sign in/);
    w.switchAuthTab('signup');
    assert.equal(d.getElementById('customerSignupPanel').classList.contains('d-none'),false);
    assert.equal(d.getElementById('tabSignup').classList.contains('on'),true);
    assert.match(d.getElementById('heroPill').textContent,/Free solar checkup/);
    assert.equal(d.getElementById('csResendTimer').textContent,'1:30');
    const pass=d.getElementById('csPassword');
    pass.value='Customer-Pass-2026';w.updatePasswordStrength();
    assert.equal(pass.type,'password');
    assert.equal(d.querySelectorAll('#csPasswordStrength span.on').length,4);
    assert.match(d.getElementById('csStrengthText').textContent,/Strong password/);
    w.togglePasswordVisibility('csPassword',d.querySelector('#customerSignupPanel button.eye'));
    assert.equal(pass.type,'text');
    d.getElementById('csName').value='New Customer';d.getElementById('csPhone').value='9876500001';d.getElementById('csEmail').value='New.Customer@Example.invalid';d.getElementById('csConfirm').value='Customer-Pass-2026';
    await w.requestCustomerSignup();
    assert.equal(d.getElementById('customerSignupOtpPanel').classList.contains('d-none'),false);
    assert.equal(d.getElementById('csResendTimer').textContent,'1:30');
    assert.equal(d.getElementById('csResendBtn').disabled,true);
    const boxes=[...d.querySelectorAll('.cs-otp-box')];
    boxes.forEach((box,i)=>{box.value=String(i+1);w.onCsOtpInput(box,i);});
    assert.equal(d.getElementById('csOtp').value,'123456');
    assert.equal(d.activeElement,boxes[5],'typing must advance to the next OTP box');
    d.getElementById('csResendBtn').disabled=false;
    await w.resendCustomerSignupOtp();
    const signupPosts=calls.filter(c=>c.url==='/api/auth/customer-signup'&&c.opts.method==='POST');
    assert.equal(signupPosts.length,2,'resend calls the real signup endpoint again');
    assert.deepEqual(JSON.parse(signupPosts[1].opts.body),{name:'New Customer',phone:'9876500001',email:'new.customer@example.invalid',password:'Customer-Pass-2026'});
    assert.equal(d.getElementById('csResendTimer').textContent,'1:30');
    assert.equal(d.getElementById('csResendBtn').disabled,true);
  }finally{dom.window.close();}
});

test('Profile menu keeps Admin visible for boss and staff, Dashboard for customers, and hides both when logged out', async () => {
  for (const [role, name, expectAdmin, expectDash] of [['boss','Boss User',true,false],['employee','Staff User',true,false],['customer','Customer User',false,true]]) {
    const {w,dom}=await page('support.html',{'/api/auth/me':{user:{id:1,name,role}}});
    try{
      w.CU={id:1,name,role};
      w.renderNavbar();
      w.updateNavForUser();
      const admin=w.document.getElementById('adminBtn'), dash=w.document.getElementById('dashBtn');
      assert.equal(admin.classList.contains('d-none'), !expectAdmin, role+' admin menu visibility');
      assert.equal(dash.classList.contains('d-none'), !expectDash, role+' dashboard menu visibility');
      if(expectAdmin) assert.equal(admin.getAttribute('href'),'../pages/admin.html');
    } finally {dom.window.close();}
  }
  const {w,dom}=await page('support.html',{'/api/auth/me':{user:null}});
  try{
    w.CU=null; w.renderNavbar(); w.updateNavForUser();
    assert.ok(w.document.getElementById('adminBtn').classList.contains('d-none'));
    assert.ok(w.document.getElementById('dashBtn').classList.contains('d-none'));
    assert.equal(w.document.getElementById('loginBtn').classList.contains('d-none'),false);
  } finally {dom.window.close();}
});

test('Executive Overview clicks keep the sidebar and mobile tab active and load bookings once', async () => {
  const {w,dom,calls}=await page('admin.html',{
    '/api/auth/me':{user:{id:1,name:'Boss User',role:'boss'}},
    '/api/bookings':{success:true,bookings:[]},
    '/api/service':{success:true,requests:[]},
    '/api/support':{success:true,tickets:[]}
  });
  try{
    const d=w.document;
    const solarLink=d.querySelector('.admin-sidebar .nav-link[data-sec="solar"]');
    assert.ok(solarLink && /showSec\('solar'/.test(solarLink.getAttribute('onclick')||''),'Solar Telemetry opens in-admin section');
    const iotLink=d.querySelector('.admin-sidebar a[href="iot.html"]');
    assert.ok(!iotLink || /Solar Monitor/.test(iotLink.getAttribute('data-label')||''),'iot.html link is the Solar Monitor employee workspace');
    assert.ok(d.getElementById('sec-solar'));
    const before=calls.filter(c=>c.url==='/api/bookings').length;
    w.ovOpenBookings('pending');
    await new Promise(r=>setTimeout(r,20));
    assert.equal(calls.filter(c=>c.url==='/api/bookings').length, before+1, 'card click must not call loadBookings twice');
    assert.ok(d.getElementById('sec-bookings').classList.contains('active'));
    assert.ok(d.querySelector('.admin-sidebar .nav-link[data-sec="bookings"]').classList.contains('active'));
    assert.ok(d.querySelector('.mob-tab[data-sec="bookings"]').classList.contains('active'));
    w.showSec('support', null);
    assert.ok(d.querySelector('.admin-sidebar .nav-link[data-sec="support"]').classList.contains('active'));
    assert.ok(d.querySelector('.mob-tab[data-sec="support"]').classList.contains('active'));
    w.showSec('solar', null);
    assert.ok(d.querySelector('.admin-sidebar .nav-link[data-sec="solar"]').classList.contains('active'));
    assert.ok(d.querySelector('.mob-tab[data-sec="solar"]').classList.contains('active'));
    assert.equal(d.querySelectorAll('#sec-overview .sv3-stat').length,0,'duplicate sv3-stat row removed');
    const stats=[...d.querySelectorAll('#sec-overview .ex-stats .ex-stat')];
    assert.ok(stats.some(b=>b.querySelector('#exActiveProjects')),'Active Projects folded into ex-stats');
    assert.ok(stats.some(b=>b.querySelector('#exPendingPayments')),'Pending Payments folded into ex-stats');
    assert.ok(d.getElementById('ovMoneyIn'),'Money Received stays visible in profit card');
    const payBtn=stats.find(b=>b.querySelector('#exPendingPayments'));
    assert.match(payBtn.getAttribute('onclick'),/ovOpenPayments/);
    assert.doesNotMatch(payBtn.getAttribute('onclick'),/salary/);
    w.CU={id:1,name:'Boss User',role:'boss'};
    w.ovOpenPayments();
    assert.ok(d.getElementById('sec-work').classList.contains('active'));
    assert.equal(d.getElementById('workFilterType').value,'payment');
    assert.ok(d.querySelector('.admin-sidebar .nav-link[data-sec="work"]').classList.contains('active'));
  } finally {dom.window.close();}
});

test('Admin sidebar v5 shared partial, admin sub-pages and dark mode are wired', async () => {
  const admin=read('public/pages/admin.html');
  for(const m of ['admin-v4.css','admin-sidebar.js','id="adminSidebar"','id="sbSearch"','id="sbToday"','id="sbCollapseBtn"','id="adminThemeToggle"','sb-group-toggle','data-pin-key','sb-help','Help &amp; Guide','sb-ext']) assert.ok(admin.includes(m),'missing '+m);
  assert.doesNotMatch(admin,/sv3-stat/);
  for(const f of ['website-settings.html','subsidy-admin.html','access-roles.html','languages.html']){
    const html=read('public/pages/'+f);
    assert.ok(html.includes('admin-v4.css'),f+' shared admin css');
    assert.ok(html.includes('admin-sidebar.js'),f+' shared sidebar script');
    assert.ok(html.includes('data-admin-sidebar'),f+' shared sidebar mount');
    assert.doesNotMatch(html,/class="svw-side"/,'old sidebar removed: '+f);
    assert.doesNotMatch(html,/class="app-side"/,'old sidebar removed: '+f);
    assert.doesNotMatch(html,/Harnish Nagar/,'no hardcoded boss name: '+f);
  }
  const ws=read('public/pages/website-settings.html');
  assert.match(ws,/svwThemeRow/); assert.match(ws,/admin_theme/);
  const css=read('public/css/admin-v4.css');
  assert.match(css,/html\[data-admin-theme="dark"\]/);
  assert.match(css,/\.admin-sidebar\.admin-sb\.sb-collapsed/);
  assert.match(css,/\.admin-sidebar\.admin-sb\.sb-mobile-open/);
  const dom=new JSDOM(read('public/pages/admin.html'),{url:'http://localhost:3000/pages/admin.html',runScripts:'outside-only',pretendToBeVisual:true});
  try{
    const w=dom.window; w.eval(read('public/js/admin-sidebar.js'));
    const d=w.document;
    const labels=sel=>[...d.querySelectorAll(sel)].map(el=>el.textContent.replace(/\s+/g,' ').trim());
    const staticGroups=labels('.admin-sidebar .side-group > span');
    const staticItems=labels('.admin-sidebar .nav-link > span:first-of-type');
    assert.deepEqual(staticGroups,Array.from(w.svAdminSidebarGroups,g=>g.label));
    assert.deepEqual(staticItems,Array.from(w.svAdminSidebarGroups).flatMap(g=>Array.from(g.items,i=>i.label)));
  } finally {dom.window.close();}
  const sub=await page('languages.html',{'/api/auth/me':{user:{id:1,name:'Boss User',role:'boss'}},'/api/platform/admin/languages':{success:true,languages:[],keys:[]}});
  try{
    sub.w.eval(read('public/js/admin-sidebar.js'));
    await new Promise(r=>setTimeout(r,25));
    const d=sub.w.document;
    assert.ok(d.querySelector('.admin-sidebar .nav-link[data-page="languages.html"]').classList.contains('active'),'current sub-page item active');
    assert.equal(d.querySelector('.admin-sidebar a[data-sec="bookings"]').getAttribute('href'),'admin.html#sec-bookings');
    assert.ok(d.querySelector('.admin-sidebar .side-group'),'shared grouped sidebar rendered');
    assert.equal(d.querySelectorAll('.admin-sidebar .side-group').length,6);
  } finally {sub.dom.window.close();}
});

test('Admin theme toggle saves the boss choice to site settings and applies at once', async () => {
  const {w,dom,calls}=await page('admin.html',{
    '/api/auth/me':{user:{id:1,name:'Boss User',role:'boss'}},
    '/api/site-settings/admin':{success:true,settings:{admin_theme:'light'},rows:[]},
    '/api/users/overview':{success:true,stats:{totalBookings:2,pendingBookings:1,openSupport:3,openMaintenance:4,freeAuditLeads:5}}
  });
  try{
    w.eval(read('public/js/admin-sidebar.js'));
    await new Promise(r=>setTimeout(r,30));
    assert.notEqual(w.document.documentElement.getAttribute('data-admin-theme'),'dark');
    w.document.getElementById('adminThemeToggle').click();
    await new Promise(r=>setTimeout(r,40));
    assert.equal(w.document.documentElement.getAttribute('data-admin-theme'),'dark');
    const put=calls.find(c=>c.url==='/api/site-settings/admin'&&c.opts.method==='PUT');
    assert.ok(put,'boss theme saved to database');
    assert.equal(JSON.parse(put.opts.body).key,'admin_theme');
    assert.equal(JSON.parse(put.opts.body).value,'dark');
    assert.equal(w.localStorage.getItem('svAdminTheme'),'dark');
    const badge=w.document.querySelector('[data-sb-badge="bookings"]');
    assert.equal(badge.textContent,'1');
    assert.equal(badge.classList.contains('d-none'),false);
    assert.match(w.document.getElementById('sbTodayText').textContent,/2 bookings, 1 need approval/);
    w.document.querySelector('.sb-star[data-pin-key="bookings"]').click();
    assert.ok(w.document.querySelector('#sbPinned .nav-link[data-sec="bookings"]'),'pinned item shown at top');
    assert.ok(JSON.parse(w.localStorage.getItem('svAdminPins_1')||'[]').includes('bookings'));
    w.document.getElementById('sbCollapseBtn').click();
    assert.ok(w.document.getElementById('adminSidebar').classList.contains('sb-collapsed'));
    assert.equal(w.localStorage.getItem('svAdminSidebarCollapsed'),'1');
    const search=w.document.getElementById('sbSearch');
    search.value='solar'; search.dispatchEvent(new w.Event('input'));
    const visible=[...w.document.querySelectorAll('.sb-group-items > .sb-row:not(.sb-hidden)')];
    assert.equal(visible.length,2);
    assert.ok(visible.some(el=>/Solar Telemetry/.test(el.textContent)));
    assert.ok(visible.some(el=>/Solar Monitor/.test(el.textContent)));
  } finally {dom.window.close();}
});

test('Staff theme switch stays local and boss-only sidebar rows stay hidden', async () => {
  const {w,dom,calls}=await page('admin.html',{'/api/auth/me':{user:{id:2,name:'Staff User',role:'employee'}}});
  try{
    w.eval(read('public/js/admin-sidebar.js'));
    await new Promise(r=>setTimeout(r,35));
    w.document.getElementById('adminThemeToggle').click();
    await new Promise(r=>setTimeout(r,35));
    assert.equal(w.document.documentElement.getAttribute('data-admin-theme'),'dark');
    assert.equal(calls.some(c=>c.url==='/api/site-settings/admin'&&c.opts.method==='PUT'),false,'staff theme is local only');
    assert.equal(w.document.querySelector('.admin-sidebar .nav-link[data-sec="leads"]').style.display,'none');
    assert.equal(w.document.getElementById('sbTodayText').textContent,'Today · live counts for boss');
  } finally {dom.window.close();}
});
