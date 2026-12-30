const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
const root=path.join(__dirname,'../public'),bad='<img id="unsafe" src=x onerror="window.bad=true">';
async function page(file,fixtures={},search=''){const html=fs.readFileSync(path.join(root,'pages',file),'utf8'),dom=new JSDOM(html,{url:'http://localhost:3000/pages/'+file+search,runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,calls=[];w.console={log(){},warn(){},error(){}};w.fetch=async(url,opts={})=>{calls.push({url:String(url),opts});const k=String(url).split('?')[0],d=k==='/api/auth/csrf'?{csrfToken:'synthetic-ui-token'}:fixtures[k]||{success:true,user:{id:1,name:'Admin',role:'boss'},bookings:[],requests:[],notifications:[],employees:[],tasks:[],customers:[],profiles:[],properties:[],deals:[],stats:{}};return new Response(JSON.stringify(d),{headers:{'Content-Type':'application/json'}});};w.AbortController=AbortController;w.setInterval=()=>1;w.scrollTo=()=>{};w.confirm=()=>true;w.prompt=()=>null;w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};w.matchMedia=()=>({matches:false,addListener(){},addEventListener(){}});w.bootstrap={Toast:class{show(){}},Modal:class{show(){}hide(){}static getInstance(){return {hide(){}};}}};w.Chart=class{destroy(){}};w.eval(fs.readFileSync(path.join(root,'js/main.js'),'utf8'));for(const s of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(s[1].trim()&&!/^<script[^>]*\bsrc=/i.test(s[0]))w.eval(s[1]);await new Promise(r=>setTimeout(r,40));return {w,dom,calls};}
test('NEW-DOM-02: Customer360 tolerates legacy missing role and renders stored values inert',async()=>{const {w,dom}=await page('admin.html',{'/api/users/profile/2':{success:true,profile:{customer:{id:2,name:bad,state:bad},properties:[{property_name:bad,address:bad}],bookings:[],visits:[],notes:[{note_text:bad,author_name:bad}],serviceTickets:[]}}});try{await w.openCustomer360(2);assert.equal(w.document.querySelector('#unsafe'),null);assert.equal(w.document.getElementById('c360Name').textContent,bad);assert.match(w.document.getElementById('c360Overview').textContent,/CUSTOMER/);assert.ok(w.document.getElementById('c360Properties').textContent.includes(bad));assert.ok(w.document.getElementById('c360Notes').textContent.includes(bad));}finally{dom.window.close();}});
test('Supplemental XSS regression: Customer360 directory actions use closures and inert record text',async()=>{const {w,dom}=await page('admin.html',{'/api/users/profiles':{success:true,profiles:[{id:2,name:bad,phone:bad,email:bad,subsidy_stage:bad}]}});try{await w.loadProfiles();assert.equal(w.document.querySelector('#unsafe'),null);assert.ok(w.document.getElementById('profilesTbody').textContent.includes(bad));assert.equal(w.document.querySelector('#profilesTbody button').getAttribute('onclick'),null);}finally{dom.window.close();}});
test('Property dashboard keeps zero values and sends real API-helper edit with CSRF',async()=>{const p={id:4,property_name:bad,property_type:'residential',address:'123 synthetic site',city:'Ahmedabad',pincode:'382418',roof_area_sqft:0,monthly_bill:0};const {w,dom,calls}=await page('dashboard.html',{'/api/auth/me':{user:{id:2,role:'customer',name:'Customer'}},'/api/properties':{success:true,properties:[p]}});try{await w.loadCustomerProperties();assert.equal(w.document.querySelector('#unsafe'),null);assert.match(w.document.getElementById('propertiesList').textContent,/Roof: 0 sqft/);w.openCustomerPropertyModal(4);assert.equal(w.document.getElementById('cpropRoof').value,'0');await w.saveCustomerProperty();const c=calls.find(c=>c.url==='/api/properties/4'&&c.opts.method==='PUT');assert.ok(c);assert.equal(JSON.parse(c.opts.body).monthly_bill,0);assert.equal(c.opts.headers['X-CSRF-Token'],'synthetic-ui-token');}finally{dom.window.close();}});
test('Booking saved-site picker binds owned IDs only and preserves zero bill',async()=>{const {w,dom,calls}=await page('booking.html',{'/api/auth/me':{user:{id:2,role:'customer',phone:'9000000002'}},'/api/properties':{success:true,properties:[{id:4,property_name:bad,property_type:'residential',address:'123 synthetic address',city:'Ahmedabad',state:'Gujarat',pincode:'382418',monthly_bill:0}]}},'?property_id=9999');try{assert.equal(w.document.querySelector('#unsafe'),null);w.onSelectSavedProperty('9999');await w.submitBooking();let c=calls.filter(c=>c.url==='/api/bookings'&&c.opts.method==='POST').at(-1);assert.equal(JSON.parse(c.opts.body).property_id,null);w.onSelectSavedProperty('4');await w.submitBooking();c=calls.filter(c=>c.url==='/api/bookings'&&c.opts.method==='POST').at(-1);assert.equal(JSON.parse(c.opts.body).property_id,4);assert.equal(w.document.getElementById('bookBill').value,'0');}finally{dom.window.close();}});
test('CRM form persists actual opportunity fields through CSRF-aware API helper',async()=>{const {w,dom,calls}=await page('admin.html');try{for(const [id,v] of Object.entries({crmTitle:'Site prospect',crmCustomer:'2',crmValue:'0',crmKw:'1.65',crmRep:'3',crmFollowup:'2027-02-01',crmNotes:'Call customer'}))w.document.getElementById(id).value=v;await w.createCrmOpportunity({preventDefault(){},currentTarget:w.document.getElementById('crmCreateForm')});const c=calls.find(c=>c.url==='/api/crm/deals'&&c.opts.method==='POST');assert.ok(c);assert.equal(JSON.parse(c.opts.body).deal_value,0);assert.equal(JSON.parse(c.opts.body).stage,'lead_captured');assert.equal(c.opts.headers['X-CSRF-Token'],'synthetic-ui-token');}finally{dom.window.close();}});
test('Manager report review shows safe observations and needs explicit review plus notes',async()=>{const {w,dom,calls}=await page('admin.html',{'/api/field/visits/5':{success:true,visit:{id:5,status:'report_submitted',customer_notes:bad,structural_capacity_kw:0,azimuth_degrees:0}},'/api/field/admin/visits':{success:true,visits:[],summary:{}},'/api/field/expenses':{success:true,expenses:[]}});try{await w.reviewFieldReport(5,'approve');assert.equal(w.document.querySelector('#unsafe'),null);assert.ok(w.document.getElementById('phase3ReportBody').textContent.includes(bad));const b=[...w.document.getElementById('phase3ReportBody').querySelectorAll('button')].at(-1);b.click();await new Promise(r=>setTimeout(r,20));assert.equal(calls.some(c=>c.url.endsWith('/5/review')),false);w.document.getElementById('phase3ReportAgree').checked=true;w.document.getElementById('phase3ReportNote').value='Reviewed observations and evidence.';b.click();await new Promise(r=>setTimeout(r,30));assert.ok(calls.some(c=>c.url.endsWith('/5/review')&&c.opts.method==='PUT'));}finally{dom.window.close();}});
test('GAP-02: profile editor only submits editable metadata and keeps phone read-only',async()=>{const u={id:2,role:'customer',name:'Before',phone:'9000000002',email:'before@example.test',state:'Gujarat'};const {w,dom,calls}=await page('dashboard.html',{'/api/auth/me':{user:u},'/api/users/me':{success:true,user:u}});try{assert.equal(w.document.getElementById('profilePhone').readOnly,true);w.document.getElementById('profilePhone').value='9999999999';w.document.getElementById('profileName').value='After';w.document.getElementById('profileEmail').value='after@example.test';w.document.getElementById('profileState').value='Maharashtra';await w.saveOwnProfile({preventDefault(){}});const c=calls.find(c=>c.url==='/api/users/me'&&c.opts.method==='PUT');assert.deepEqual(JSON.parse(c.opts.body),{name:'After',email:'after@example.test',state:'Maharashtra'});assert.equal(c.opts.headers['X-CSRF-Token'],'synthetic-ui-token');}finally{dom.window.close();}});
test('Staff recovery controls call real endpoints without displaying a recovery code',async()=>{const {w,dom,calls}=await page('login.html',{'/api/auth/me':{user:null},'/api/auth/send-reset-otp':{success:true,message:'If eligible, a recovery code will be sent.'},'/api/auth/reset-password':{success:true,message:'Password reset. Sign in with your new password.'}});try{w.document.getElementById('recoveryPhone').value='9000000002';await w.requestStaffRecovery();const send=calls.find(c=>c.url==='/api/auth/send-reset-otp'&&c.opts.method==='POST');assert.deepEqual(JSON.parse(send.opts.body),{phone:'9000000002'});assert.equal(w.document.getElementById('recoveryOtp').value,'');w.document.getElementById('recoveryOtp').value='123456';w.document.getElementById('recoveryPassword').value='Synthetic-pass-2026';await w.resetStaffPassword({preventDefault(){}});const reset=calls.find(c=>c.url==='/api/auth/reset-password'&&c.opts.method==='POST');assert.deepEqual(JSON.parse(reset.opts.body),{phone:'9000000002',otp:'123456',newPassword:'Synthetic-pass-2026'});assert.equal(reset.opts.headers['X-CSRF-Token'],'synthetic-ui-token');assert.equal(w.document.getElementById('recoveryPassword').value,'');assert.doesNotMatch(w.document.getElementById('recoveryStatus').textContent,/123456/);}finally{dom.window.close();}});
test('Booking review action is offered only when the backend requires pending review',async()=>{const fixtures={'/api/bookings':{success:true,bookings:[{id:1,user_name:'Synthetic',status:'pending',admin_review_status:'not_required',service:'Solar Panels',visit_date:'2027-01-01',visit_time:'10:00 AM'},{id:2,user_name:'Synthetic',status:'pending',admin_review_status:'pending_review',service:'Solar Panels',visit_date:'2027-01-01',visit_time:'11:00 AM'}]}};const {w,dom}=await page('admin.html',fixtures);try{await w.loadBookings('all',null);const first=w.document.querySelector('[data-booking-id="1"]'),second=w.document.querySelector('[data-booking-id="2"]');assert.equal([...first.querySelectorAll('button')].some(b=>b.textContent.trim()==='Review'),false);const review=[...second.querySelectorAll('button')].find(b=>b.textContent.trim()==='Review');assert.ok(review);assert.equal(review.disabled,false);assert.ok([...second.querySelectorAll('button')].filter(b=>b!==review).every(b=>b.disabled));}finally{dom.window.close();}});

test('Customer 360 v2: two-panel list, filters, real detail stats and tabs',async()=>{
  const profiles={success:true,profiles:[
    {id:2,name:'Rakesh Sharma',phone:'9000100101',email:'rakesh@example.test',state:'Gujarat',created_at:'2026-01-12T00:00:00.000Z',property_count:1,booking_count:1,visit_count:0,solar_capacity_kw:3,subsidy_stage:'disbursed'},
    {id:3,name:'Anita Prajapati',phone:'9000100102',state:'Gujarat',created_at:'2025-01-01T00:00:00.000Z',property_count:0,booking_count:0,visit_count:0,solar_capacity_kw:null,subsidy_stage:null},
    {id:4,name:'Manoj Patel',phone:'9000100103',state:'Gujarat',created_at:'2026-12-20T00:00:00.000Z',property_count:1,booking_count:0,visit_count:0,solar_capacity_kw:null,subsidy_stage:'eligibility_checked'}
  ]};
  const profile2={success:true,profile:{
    customer:{id:2,name:'Rakesh Sharma',phone:'9000100101',email:'rakesh@example.test',state:'Gujarat',created_at:'2026-01-12T00:00:00.000Z'},
    properties:[{id:1,property_name:'Home',address:'B-12, Navrangpura',city:'Ahmedabad',state:'Gujarat',pincode:'380009',created_at:'2026-01-12T00:00:00.000Z'}],
    bookings:[{id:7,service:'Solar Rooftop',visit_date:'2026-01-15',visit_time:'10:00 AM',status:'completed',address:'B-12',created_at:'2026-01-13T00:00:00.000Z'}],
    visits:[],solarSystem:{id:1,capacity_kw:3,expected_daily_kwh:12,install_date:'2026-02-01'},
    subsidy:[{id:1,application_no:'SV-1',stage:'disbursed',estimated_subsidy:78000,discom:'Torrent Power',created_at:'2026-02-20T00:00:00.000Z'}],
    serviceTickets:[{id:5,ticket_number:'SR-5',type:'Inspection',status:'resolved',created_at:'2026-03-01T00:00:00.000Z'}],notes:[]
  }};
  const profile3={success:true,profile:{customer:{id:3,name:'Anita Prajapati',phone:'9000100102',state:'Gujarat',created_at:'2025-01-01T00:00:00.000Z'},properties:[],bookings:[],visits:[],solarSystem:null,subsidy:[],serviceTickets:[],notes:[]}};
  const {w,dom}=await page('admin.html',{
    '/api/users/profiles':profiles,
    '/api/users/profile/2':profile2,
    '/api/users/profile/3':profile3,
    '/api/solar/customers/2':{success:true,system:{id:1,capacity_kw:3},readings:[{reading_date:'2026-12-01',production_kwh:12,consumption_kwh:8,saving:99}],summary:{periodProd:318,savingPeriod:2547,profitPeriod:900,billRate:8},period:{from:'2026-12-01',to:'2026-12-30',periodProd:318,periodCons:200,savingPeriod:2547,profitPeriod:900,billRate:8}},
    '/api/solar/customers/3':{success:true,system:null},
    '/api/support':{success:true,tickets:[{id:9,user_id:2,ticket_ref:'SUP-9',subject:'Inverter check',status:'open',created_at:'2026-12-10T00:00:00.000Z'}]}
  });
  try{
    await w.loadProfiles();
    const d=w.document;
    assert.equal(d.getElementById('profTotalCount').textContent,'3');
    assert.equal(d.querySelectorAll('#profilesTbody .c360-row').length,3);
    assert.equal(d.getElementById('c360Empty').classList.contains('d-none'),false);
    assert.match(d.getElementById('c360Empty').textContent,/Select a customer/);
    await w.selectCustomer360(2);
    assert.equal(d.getElementById('c360Empty').classList.contains('d-none'),true);
    assert.equal(d.getElementById('c360DetailName').textContent,'Rakesh Sharma');
    assert.equal(d.getElementById('c360DetailAvatar').textContent,'RS');
    assert.equal(d.querySelectorAll('#profilesTbody .c360-row.selected').length,1);
    assert.match(d.getElementById('c360StatSystem').textContent,/3 kW/);
    assert.match(d.getElementById('c360StatSaving').textContent,/₹2,547/);
    assert.match(d.getElementById('c360StatSubsidy').textContent,/₹78,000/);
    assert.equal(d.getElementById('c360StatOpen').textContent,'1');
    assert.match(d.getElementById('c360Personal').textContent,/CUS-0002/);
    assert.match(d.getElementById('c360Personal').textContent,/B-12, Navrangpura/);
    assert.match(d.getElementById('c360Activity').textContent,/Site booking #7/);
    assert.match(d.getElementById('c360Activity').textContent,/Subsidy SV-1/);
    assert.match(d.getElementById('c360Activity').textContent,/Support ticket SUP-9/);
    assert.equal(d.getElementById('c360CallBtn').getAttribute('href'),'tel:9000100101');
    assert.equal(d.getElementById('c360WaBtn').getAttribute('href'),'https://wa.me/919000100101');
    w.setC360Tab('readings');
    assert.ok(d.getElementById('c360PaneReadings').classList.contains('active'));
    assert.match(d.getElementById('c360Readings').textContent,/₹2,547/);
    assert.match(d.getElementById('c360Readings').textContent,/₹900/);
    assert.match(d.getElementById('c360Readings').textContent,/99/);
    w.setC360Tab('support');
    assert.match(d.getElementById('c360SupportList').textContent,/SUP-9/);
    assert.match(d.getElementById('c360SupportList').textContent,/SR-5/);
    w.setC360Tab('overview');
    w.setC360Filter('system',d.querySelector('[data-c360-filter="system"]'));
    assert.equal(d.querySelectorAll('#profilesTbody .c360-row').length,1);
    w.setC360Filter('pending',d.querySelector('[data-c360-filter="pending"]'));
    assert.equal(d.querySelectorAll('#profilesTbody .c360-row').length,1);
    w.setC360Filter('all',d.querySelector('[data-c360-filter="all"]'));
    await w.selectCustomer360(3);
    assert.equal(d.getElementById('c360StatSystem').textContent,'—');
    assert.equal(d.getElementById('c360StatSaving').textContent,'—');
    assert.equal(d.getElementById('c360StatSubsidy').textContent,'—');
    assert.equal(d.getElementById('c360StatOpen').textContent,'0');
    assert.match(d.getElementById('c360Readings').textContent,/No solar system or readings/);
    assert.match(d.getElementById('c360BookingsList').textContent,/No site bookings/);
    assert.ok(d.getElementById('c360ExistingActions').textContent.includes('Full 360 record'));
    assert.ok(d.getElementById('c360ExistingActions').textContent.includes('Add Property'));
  }finally{dom.window.close();}
});

test('Website Settings admin page and public settings hooks are wired', () => {
  const admin = fs.readFileSync('public/pages/admin.html', 'utf8');
  assert.match(admin, /class="nav-link text-start boss-only" href="website-settings\.html"/);
  const page = fs.readFileSync('public/pages/website-settings.html', 'utf8');
  for (const id of ['svwTab-text','svwTab-prices','svwTab-photos','svwTab-languages','svwSaveAll','svwPhotoRows','svwToggleRows','svwLastChanges']) {
    assert.ok(page.includes('id="' + id + '"'), 'missing website settings element ' + id);
  }
  assert.match(page, /Reset to default/); assert.match(page, /svwUpload/); assert.match(page, /svwToggleLang/);
  assert.match(page, /\/api\/site-settings\/admin/);
  const index = fs.readFileSync('public/index.html', 'utf8');
  assert.match(index, /data-site-text="hero_heading"/); assert.match(index, /data-site-price="package_2_price"/);
  assert.match(index, /data-site-photo="installation_photo_1"/);
  const main = fs.readFileSync('public/js/main.js', 'utf8');
  assert.match(main, /loadSiteSettings/); assert.match(main, /\/api\/site-settings/);
});
