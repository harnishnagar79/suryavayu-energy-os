const sqlDialect=require('../config/sql-dialect');
const express=require('express'),bcrypt=require('bcryptjs'),crypto=require('crypto');
const router=express.Router(),db=require('../config/db');
const {rateLimit}=require('../middleware/security');
const {requireLogin}=require('../middleware/auth');
const {phoneNumber,emailAddress,issue,issueEmail,consume,EMAIL_PURPOSE,validPassword,PASSWORD_MESSAGE}=require('../services/otp');
const {safeError}=require('../services/logger');
const limit=rateLimit('auth',15,900),phoneLimit=rateLimit('otp-phone',5,900,req=>phoneNumber(req.body.phone)||emailAddress(req.body.email)||req.ip);
const accountLimit=rateLimit('staff-account',10,900,req=>phoneNumber(req.body.phone)||req.ip);
const DUMMY_HASH='$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW';
const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
router.get('/csrf',(req,res)=>{req.session.csrfToken ||= crypto.randomBytes(32).toString('hex');res.json({csrfToken:req.session.csrfToken});});
async function login(req,user){await new Promise((resolve,reject)=>req.session.regenerate(error=>error?reject(error):resolve()));req.session.user={id:user.id,name:user.name,phone:user.phone||null,email:user.email||null,role:user.role};req.session.authVersion=user.auth_version;req.session.csrfToken=crypto.randomBytes(32).toString('hex');await new Promise((resolve,reject)=>req.session.save(error=>error?reject(error):resolve()));}
function emailChannel(req){return req.body.channel==='email' || (req.body.channel===undefined && req.body.email!==undefined && req.body.phone===undefined);}
function validChannel(req){return req.body.channel===undefined || req.body.channel==='phone' || req.body.channel==='email';}
router.post('/send-otp',limit,phoneLimit,async(req,res)=>{
  if(req.body.role && req.body.role!=='customer')return res.status(400).json({error:'Staff must use their administrator-issued password'});
  if(!validChannel(req))return res.status(400).json({error:'Invalid sign-in channel'});
  if(emailChannel(req)){
    const email=emailAddress(req.body.email);if(!email)return res.status(400).json({error:'Enter a valid email address'});
    try {await issueEmail(email);res.json({success:true,channel:'email',message:'Verification code sent to your email'});}catch(error){safeError('otp_delivery',error);res.status(error.status||500).json({error:error.status?error.message:'Unable to send OTP'});}
    return;
  }
  const phone=phoneNumber(req.body.phone);if(!phone)return res.status(400).json({error:'Enter a valid 10-digit Indian mobile number'});
  try {await issue(phone,'login');res.json({success:true,channel:'phone',message:'Verification code sent to your mobile'});}catch(error){safeError('otp_delivery',error);res.status(error.status||500).json({error:error.status?error.message:'Unable to send OTP'});}
});
router.post('/verify-otp',limit,async(req,res)=>{
  const name=req.body.name;
  if(name!==undefined && (typeof name!=='string' || name.trim().length>100 || /[<>]/.test(name)))return res.status(400).json({error:'Enter a valid name up to 100 characters'});
  if(!validChannel(req))return res.status(400).json({error:'Invalid sign-in channel'});
  if(emailChannel(req)){
    const email=emailAddress(req.body.email);if(!email)return res.status(400).json({error:'Enter a valid email address'});
    try {
      if(!await consume(email,EMAIL_PURPOSE,req.body.otp))return res.status(400).json({error:'Invalid or expired verification code'});
      let [[user]]=await db.query('SELECT id,name,phone,email,role,auth_version FROM users WHERE LOWER(email)=? LIMIT 1',[email]);const isNewUser=!user;
      if(user && user.role!=='customer')return res.status(403).json({error:'Staff must use their administrator-issued password'});
      if(!user){await db.query(sqlDialect("INSERT INTO users(name,phone,email,role) VALUES(?,NULL,?,'customer') ON DUPLICATE KEY UPDATE email=VALUES(email)","INSERT INTO users(name,phone,email,role) VALUES(?,NULL,?,'customer') ON CONFLICT DO NOTHING"),[name?.trim()||'Customer',email]);[[user]]=await db.query('SELECT id,name,phone,email,role,auth_version FROM users WHERE LOWER(email)=? LIMIT 1',[email]);}
      if(!user || user.role!=='customer')return res.status(403).json({error:'Staff credentials required'});
      await login(req,user);res.json({success:true,user:req.session.user,isNewUser,csrfToken:req.session.csrfToken});
    }catch(error){safeError('otp_verification',error);res.status(500).json({error:'Authentication unavailable'});}
    return;
  }
  const phone=phoneNumber(req.body.phone);if(!phone)return res.status(400).json({error:'Enter a valid 10-digit Indian mobile number'});
  try {
    if(!await consume(phone,'login',req.body.otp))return res.status(400).json({error:'Invalid or expired verification code'});
    let [[user]]=await db.query('SELECT id,name,phone,email,role,auth_version FROM users WHERE phone=?',[phone]);const isNewUser=!user;
    if(user && user.role!=='customer')return res.status(403).json({error:'Staff must use their administrator-issued password'});
    if(!user) {await db.query(sqlDialect("INSERT INTO users(name,phone,role) VALUES(?,?,'customer') ON DUPLICATE KEY UPDATE phone=VALUES(phone)",`INSERT INTO users(name,phone,role) VALUES(?,?,'customer') ON CONFLICT(phone) DO NOTHING`),[name?.trim()||'Customer',phone]);[[user]]=await db.query('SELECT id,name,phone,email,role,auth_version FROM users WHERE phone=?',[phone]);}
    if(user.role!=='customer')return res.status(403).json({error:'Staff credentials required'});
    await login(req,user);res.json({success:true,user:req.session.user,isNewUser,csrfToken:req.session.csrfToken});
  }catch(error){safeError('otp_verification',error);res.status(500).json({error:'Authentication unavailable'});}
});
// Staff request access: account is stored as a pending request only.
// No users/employees row exists and no session is created until the boss approves it.
router.post('/staff-signup',limit,accountLimit,async(req,res)=>{
  const {name,email,city,designation}=req.body,phone=phoneNumber(req.body.phone),password=req.body.password;
  if(typeof name!=='string'||!name.trim()||name.trim().length>100||/[<>]/.test(name))return res.status(400).json({error:'Enter your full name up to 100 characters'});
  if(!phone)return res.status(400).json({error:'Enter a valid 10-digit Indian mobile number'});
  if(!validPassword(password))return res.status(400).json({error:PASSWORD_MESSAGE});
  if(email!==undefined&&email!==null&&email!==''&&(typeof email!=='string'||email.length>150||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))return res.status(400).json({error:'Enter a valid email address'});
  if(designation!==undefined&&designation!==null&&(typeof designation!=='string'||designation.length>100))return res.status(400).json({error:'Invalid designation'});
  if(city!==undefined&&city!==null&&(typeof city!=='string'||city.length>50))return res.status(400).json({error:'Invalid city'});
  try {
    const [[existingUser]]=await db.query('SELECT id FROM users WHERE phone=? LIMIT 1',[phone]);
    if(existingUser)return res.status(409).json({error:'An account with this mobile number already exists. Sign in instead.'});
    const [[existingRequest]]=await db.query('SELECT id,status FROM staff_access_requests WHERE phone=? LIMIT 1',[phone]);
    if(existingRequest){
      if(existingRequest.status==='pending')return res.status(409).json({error:'Your staff access request is already waiting for approval.'});
      if(existingRequest.status==='approved')return res.status(409).json({error:'An account with this mobile number already exists. Sign in instead.'});
      const hash=await bcrypt.hash(password,12);
      await db.query("UPDATE staff_access_requests SET name=?,email=?,city=?,password_hash=?,requested_designation=?,status='pending',decided_role=NULL,designation=NULL,department=NULL,assigned_city=NULL,reviewed_by=NULL,reviewed_at=NULL,review_notes=NULL,created_at=CURRENT_TIMESTAMP WHERE id=?",[name.trim(),email||null,city||null,hash,designation||null,existingRequest.id]);
    } else {
      const hash=await bcrypt.hash(password,12);
      await db.query("INSERT INTO staff_access_requests(name,phone,email,city,password_hash,requested_designation,status) VALUES(?,?,?,?,?,?,'pending')",[name.trim(),phone,email||null,city||null,hash,designation||null]);
    }
    res.json({success:true,pending:true,message:'Your staff access request is sent. The boss must approve it before you can sign in.'});
  }catch(error){safeError('staff_signup',error);res.status(500).json({error:'Unable to send staff access request'});}
});
router.post('/password-login',limit,accountLimit,async(req,res)=>{
  const phone=phoneNumber(req.body.phone),password=req.body.password;
  if(!phone || typeof password!=='string' || Buffer.byteLength(password)>72)return res.status(400).json({error:'Enter your registered mobile number and password'});
  try {
    const [[user]]=await db.query("SELECT u.*,e.active,e.must_change_password,e.work_role,e.designation FROM users u LEFT JOIN employees e ON e.user_id=u.id WHERE u.phone=? AND u.role IN ('boss','employee') LIMIT 1",[phone]);
    // Always perform a bcrypt operation to reduce account-existence timing differences.
    const hash=user?.password||DUMMY_HASH;
    const match=await bcrypt.compare(password,hash);
    if(!user){
      // A staff request waiting for boss approval cannot sign in.
      const [[request]]=await db.query('SELECT password_hash,status FROM staff_access_requests WHERE phone=? ORDER BY id DESC LIMIT 1',[phone]);
      const requestMatch=request?await bcrypt.compare(password,request.password_hash||DUMMY_HASH):false;
      if(request && requestMatch){
        if(request.status==='pending')return res.status(403).json({error:'Your staff account is waiting for the boss to approve it.',code:'PENDING_APPROVAL'});
        if(request.status==='rejected')return res.status(403).json({error:'Your staff access request was rejected. Contact the boss.',code:'STAFF_REJECTED'});
      }
      return res.status(401).json({error:'Invalid credentials or unavailable account'});
    }
    if(!user.password || !match || (user.role==='employee'&&!user.active))return res.status(401).json({error:'Invalid credentials or unavailable account'});
    await login(req,user);const platform=require('../services/platform');const staffRole=user.role==='boss'?'boss':platform.normalizeRole(user.work_role,user.designation);res.json({success:true,user:req.session.user,redirect:user.role==='boss'?'pages/admin.html':'pages/'+platform.pageForRole(staffRole),workRole:staffRole,mustChangePassword:!!user.must_change_password,csrfToken:req.session.csrfToken});
  }catch(error){safeError('password_login',error);res.status(500).json({error:'Authentication unavailable'});}
});
router.get('/me',(req,res)=>res.json({user:req.session?.user||null}));
router.post('/logout',(req,res,next)=>req.session.destroy(error=>{if(error)return next(error);res.clearCookie('sv.sid');res.json({success:true,message:'Logged out successfully'});}));
router.post('/change-password',requireLogin,async(req,res)=>{
  if(!validPassword(req.body.newPassword))return res.status(400).json({error:PASSWORD_MESSAGE});
  try {
    const [[user]]=await db.query('SELECT u.*,e.must_change_password FROM users u LEFT JOIN employees e ON e.user_id=u.id WHERE u.id=?',[req.session.user.id]);
    if(user.password && !user.must_change_password && !(typeof req.body.currentPassword==='string'&&await bcrypt.compare(req.body.currentPassword,user.password)))return res.status(403).json({error:'Your current password is required'});
    const hash=await bcrypt.hash(req.body.newPassword,12);
    await db.transaction(async connection=>{await connection.query('UPDATE users SET password=?,auth_version=auth_version+1 WHERE id=?',[hash,user.id]);await connection.query('UPDATE employees SET must_change_password=0 WHERE user_id=?',[user.id]);});
    user.auth_version++;await login(req,user);res.json({success:true,message:'Password updated successfully',csrfToken:req.session.csrfToken});
  }catch(error){safeError('password_change',error);res.status(500).json({error:'Failed to update password'});}
});
router.post('/send-reset-otp',limit,phoneLimit,async(req,res)=>{
  const phone=phoneNumber(req.body.phone);if(!phone)return res.status(400).json({error:'Enter a valid mobile number'});
  try {const [[user]]=await db.query("SELECT u.id,e.active,u.role FROM users u LEFT JOIN employees e ON e.user_id=u.id WHERE u.phone=? AND u.role IN ('boss','employee')",[phone]);if(user && (user.role==='boss'||user.active))await issue(phone,'reset');res.json({success:true,message:'If the account is eligible, a recovery code will be sent'});}catch(error){safeError('recovery_delivery',error);res.status(503).json({error:'Recovery delivery unavailable. Contact your administrator.'});}
});
router.post('/reset-password',limit,async(req,res)=>{
  const phone=phoneNumber(req.body.phone);if(!validPassword(req.body.newPassword))return res.status(400).json({error:PASSWORD_MESSAGE});
  try {if(!await consume(phone,'reset',req.body.otp))return res.status(400).json({error:'Invalid or expired recovery code'});const [[user]]=await db.query("SELECT u.id,u.role,e.active FROM users u LEFT JOIN employees e ON e.user_id=u.id WHERE u.phone=? AND u.role IN ('boss','employee')",[phone]);if(!user || (user.role==='employee'&&!user.active))return res.status(400).json({error:'Recovery unavailable'});const hash=await bcrypt.hash(req.body.newPassword,12);await db.transaction(async c=>{await c.query('UPDATE users SET password=?,auth_version=auth_version+1 WHERE id=?',[hash,user.id]);await c.query('UPDATE employees SET must_change_password=0 WHERE user_id=?',[user.id]);});res.json({success:true,message:'Password reset. Sign in with your new password.'});}catch(error){safeError('password_recovery',error);res.status(500).json({error:'Recovery unavailable'});}
});
// ── Customer password signup, login and password reset ───────────────
// Signup asks only name, phone, email and a chosen password. The account is
// created only after the email OTP is verified. No demo/sample rows are created.
router.post('/customer-signup',limit,accountLimit,async(req,res)=>{
  const name=typeof req.body.name==='string'?req.body.name.trim():'';
  const phone=phoneNumber(req.body.phone),email=emailAddress(req.body.email),password=req.body.password;
  if(name.length<2||name.length>100||/[<>]/.test(name))return res.status(400).json({error:'Enter your full name up to 100 characters'});
  if(!phone)return res.status(400).json({error:'Enter a valid 10-digit Indian mobile number'});
  if(!email)return res.status(400).json({error:'Enter a valid email address'});
  if(!validPassword(password))return res.status(400).json({error:PASSWORD_MESSAGE});
  try{
    const [[existing]]=await db.query('SELECT id FROM users WHERE phone=? OR LOWER(email)=? LIMIT 1',[phone,email]);
    if(existing)return res.status(409).json({error:'An account already exists with this mobile number or email. Please sign in.'});
    const token=crypto.randomBytes(24).toString('hex'),tokenHash=crypto.createHash('sha256').update(token).digest('hex');
    const hash=await bcrypt.hash(password,12);
    await db.query('DELETE FROM pending_signups WHERE LOWER(email)=? OR phone=?',[email,phone]);
    await db.query('INSERT INTO pending_signups(name,phone,email,password_hash,token_hash,expires_at) VALUES(?,?,?,?,?,?)',[name,phone,email,hash,tokenHash,Date.now()+10*60*1000]);
    try{await issueEmail(email,'signup_email','signup');}
    catch(error){await db.query('DELETE FROM pending_signups WHERE token_hash=?',[tokenHash]);throw error;}
    res.json({success:true,email,signupToken:token,message:'Verification code sent to your email'});
  }catch(error){safeError('customer_signup_request',error);res.status(error.status||500).json({error:error.status?error.message:'Unable to start signup. Please try again.'});}
});
router.post('/customer-signup/verify',limit,async(req,res)=>{
  const token=typeof req.body.token==='string'?req.body.token.trim():'';
  const otp=typeof req.body.otp==='string'?req.body.otp.trim():'';
  if(!/^[a-f0-9]{48}$/.test(token))return res.status(400).json({error:'Signup session is invalid. Please start again.'});
  if(!/^\d{6}$/.test(otp))return res.status(400).json({error:'Enter the 6-digit verification code'});
  try{
    const tokenHash=crypto.createHash('sha256').update(token).digest('hex');
    const [[pending]]=await db.query('SELECT * FROM pending_signups WHERE token_hash=? LIMIT 1',[tokenHash]);
    if(!pending||Number(pending.expires_at)<Date.now())return res.status(400).json({error:'Signup expired. Please start again.'});
    if(!await consume(pending.email,'signup_email',otp))return res.status(400).json({error:'Invalid or expired verification code'});
    const user=await db.transaction(async c=>{
      const [[duplicate]]=await c.query('SELECT id FROM users WHERE phone=? OR LOWER(email)=? LIMIT 1',[pending.phone,pending.email]);
      if(duplicate){const e=new Error('An account already exists with this mobile number or email. Please sign in.');e.status=409;throw e;}
      const [created]=await c.query("INSERT INTO users(name,phone,email,role,password,auth_version) VALUES(?,?,?,'customer',?,1)",[pending.name,pending.phone,pending.email,pending.password_hash]);
      await c.query('DELETE FROM pending_signups WHERE id=?',[pending.id]);
      return {id:created.insertId,name:pending.name,phone:pending.phone,email:pending.email,role:'customer',auth_version:1};
    });
    await login(req,user);
    res.json({success:true,user:req.session.user,csrfToken:req.session.csrfToken});
  }catch(error){safeError('customer_signup_verify',error);res.status(error.status||500).json({error:error.status?error.message:'Unable to verify signup. Please try again.'});}
});
router.post('/customer-login',limit,accountLimit,async(req,res)=>{
  const raw=typeof req.body.identifier==='string'?req.body.identifier.trim():'';
  const password=req.body.password;
  if(!raw||typeof password!=='string'||Buffer.byteLength(password)>72)return res.status(400).json({error:'Enter your mobile number or email and password'});
  const email=emailAddress(raw),phone=phoneNumber(raw);
  if(!email&&!phone)return res.status(400).json({error:'Enter a valid mobile number or email address'});
  try{
    const [[user]]=await db.query("SELECT id,name,phone,email,role,password,auth_version FROM users WHERE role='customer' AND (phone=? OR LOWER(email)=?) LIMIT 1",[phone||'',email||'']);
    const match=await bcrypt.compare(password,user?.password||DUMMY_HASH);
    if(!user||!match)return res.status(401).json({error:'Invalid mobile number, email or password'});
    await login(req,user);
    res.json({success:true,user:req.session.user,csrfToken:req.session.csrfToken});
  }catch(error){safeError('customer_password_login',error);res.status(500).json({error:'Authentication unavailable'});}
});
router.post('/customer-forgot-password',limit,phoneLimit,async(req,res)=>{
  const email=emailAddress(req.body.email);
  if(!email)return res.status(400).json({error:'Enter a valid email address'});
  try{
    const [[user]]=await db.query("SELECT id FROM users WHERE LOWER(email)=? AND role='customer' LIMIT 1",[email]);
    if(user)await issueEmail(email,'reset_email','reset');
    res.json({success:true,message:'If this email is registered, a reset code has been sent.'});
  }catch(error){safeError('customer_forgot_password',error);res.status(error.status||500).json({error:error.status?error.message:'Unable to send reset code. Please try again.'});}
});
router.post('/customer-reset-password',limit,async(req,res)=>{
  const email=emailAddress(req.body.email),otp=typeof req.body.otp==='string'?req.body.otp.trim():'',newPassword=req.body.newPassword;
  if(!email)return res.status(400).json({error:'Enter a valid email address'});
  if(!/^\d{6}$/.test(otp))return res.status(400).json({error:'Enter the 6-digit reset code'});
  if(!validPassword(newPassword))return res.status(400).json({error:PASSWORD_MESSAGE});
  try{
    if(!await consume(email,'reset_email',otp))return res.status(400).json({error:'Invalid or expired reset code'});
    const [[user]]=await db.query("SELECT id FROM users WHERE LOWER(email)=? AND role='customer' LIMIT 1",[email]);
    if(!user)return res.status(400).json({error:'Reset unavailable'});
    const hash=await bcrypt.hash(newPassword,12);
    await db.query('UPDATE users SET password=?,auth_version=auth_version+1 WHERE id=?',[hash,user.id]);
    res.json({success:true,message:'Password reset. Sign in with your new password.'});
  }catch(error){safeError('customer_reset_password',error);res.status(500).json({error:'Unable to reset password. Please try again.'});}
});

module.exports = router;
