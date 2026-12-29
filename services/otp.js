const sqlDialect=require('../config/sql-dialect');
const crypto=require('crypto');
const db=require('../config/db');
const {configuration}=require('../config/environment');
const {sendSms,sendEmail,isEmailConfigured}=require('./notifications');
const {constantEqual}=require('../middleware/security');
const EMAIL_PURPOSE='login_email';
const EMAIL_PURPOSES={login:EMAIL_PURPOSE,signup:'signup_email',reset:'reset_email',subsidy:'subsidy_email'};
const OTP_TTL_MS=5*60*1000;
const SIGNUP_OTP_TTL_MS=90*1000;
function otpTtlMs(purpose){return purpose===EMAIL_PURPOSES.subsidy?SIGNUP_OTP_TTL_MS:(purpose===EMAIL_PURPOSES.signup?SIGNUP_OTP_TTL_MS:OTP_TTL_MS);}
const UPSERT_CHALLENGE=sqlDialect(
  'INSERT INTO otp_challenges(phone,purpose,code_hash,expires_at,attempts) VALUES(?,?,?,?,0) ON DUPLICATE KEY UPDATE code_hash=VALUES(code_hash),expires_at=VALUES(expires_at),attempts=0',
  'INSERT INTO otp_challenges(phone,purpose,code_hash,expires_at,attempts) VALUES(?,?,?,?,0) ON CONFLICT(phone,purpose) DO UPDATE SET code_hash=EXCLUDED.code_hash,expires_at=EXCLUDED.expires_at,attempts=0'
);
function phoneNumber(input) {if(typeof input!=='string')return null;const value=input.replace(/[\s()-]/g,'').replace(/^\+91/,'').replace(/^91(?=\d{10}$)/,'');return /^[6-9]\d{9}$/.test(value)?value:null;}
function emailAddress(input) {
  if(typeof input!=='string')return null;
  const value=input.trim().toLowerCase();
  if(value.length>150 || /[<>]/.test(value) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return null;
  return value;
}
function hashCode(target,purpose,code){return crypto.createHmac('sha256',configuration().secret).update(`${target}:${purpose}:${code}`).digest('hex');}
async function saveCode(target,purpose,code){await db.query(UPSERT_CHALLENGE,[target,purpose,hashCode(target,purpose,code),Date.now()+otpTtlMs(purpose)]);}
async function removeCode(target,purpose,code){await db.query('DELETE FROM otp_challenges WHERE phone=? AND purpose=? AND code_hash=?',[target,purpose,hashCode(target,purpose,code)]);}
function devOtpAllowed(){return process.env.NODE_ENV==='development' && process.env.ALLOW_DEV_OTP==='true';}
async function issue(phone,purpose) {
  if(process.env.NOTIFICATION_MODE!=='live' || !process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_FROM_NUMBER) {
    if(devOtpAllowed()){
      await saveCode(phone,purpose,'123456');
      return;
    }
    const e=new Error('OTP delivery has not been configured');e.status=503;throw e;
  }
  const code=String(crypto.randomInt(100000,1000000));
  await saveCode(phone,purpose,code);
  const result=await sendSms({to:'+91'+phone,body:`SuryaVayu verification code: ${code}. Valid for 5 minutes. Do not share this code.`});
  if(result.status!=='sent') {await removeCode(phone,purpose,code);const e=new Error('Unable to deliver OTP. Try again later.');e.status=503;throw e;}
}
async function issueEmail(input,purpose=EMAIL_PURPOSE,kind='login') {
  const email=emailAddress(input);
  if(!email){const e=new Error('Enter a valid email address');e.status=400;throw e;}
  const otpPurpose=typeof purpose==='string'&&purpose?purpose:EMAIL_PURPOSE;
  const isSignup=kind==='signup' || otpPurpose===EMAIL_PURPOSES.signup;
  const isSubsidy=kind==='subsidy' || otpPurpose===EMAIL_PURPOSES.subsidy;
  const validFor=isSignup||isSubsidy?'1 minute 30 seconds':'5 minutes';
  // Email OTP works whenever the selected provider (Resend or Brevo) is configured, even without NOTIFICATION_MODE=live.
  if(!isEmailConfigured()) {
    if(devOtpAllowed()){
      await saveCode(email,otpPurpose,'123456');
      return;
    }
    const e=new Error('Email OTP delivery has not been configured');e.status=503;throw e;
  }
  const code=String(crypto.randomInt(100000,1000000));
  await saveCode(email,otpPurpose,code);
  const instructions=isSubsidy?`Use this code to verify your email and submit your SuryaVayu subsidy application.`:kind==='signup'?`Use this code to verify your email and create your SuryaVayu customer account.`:kind==='reset'?`Use this code to reset the password for your SuryaVayu customer account.`:`Use this code to sign in to your SuryaVayu customer account.`;
  const heading=isSubsidy?'Verify your SuryaVayu subsidy application':kind==='signup'?'Verify your SuryaVayu email':kind==='reset'?'Reset your SuryaVayu password':'SuryaVayu verification code';
  const result=await sendEmail({
    to:email,
    subject:kind==='reset'?'Your SuryaVayu password reset code':'Your SuryaVayu verification code',
    text:`Your SuryaVayu verification code is ${code}. ${instructions} This code is valid for ${validFor}. Do not share this code with anyone.`,
    html:`<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#0F172A"><h2 style="color:#047857;margin:0 0 12px">${heading}</h2><p style="font-size:16px;line-height:1.5;margin:0 0 16px">${instructions}</p><p style="font-size:32px;font-weight:800;letter-spacing:8px;color:#071912;margin:0 0 16px">${code}</p><p style="font-size:14px;line-height:1.5;color:#52645B;margin:0">This code is valid for ${validFor}. Do not share this code with anyone.</p></div>`,
    allowWithoutLiveMode:true
  });
  if(result.status!=='sent') {await removeCode(email,otpPurpose,code);const e=new Error('Unable to deliver OTP. Try again later.');e.status=503;throw e;}
}
async function consume(target,purpose,code) {
  if(!target || typeof code!=='string' || !/^\d{6}$/.test(code))return false;
  return db.transaction(async connection=>{
    const [[row]]=await connection.query('SELECT * FROM otp_challenges WHERE phone=? AND purpose=? FOR UPDATE',[target,purpose]);
    if(!row || row.expires_at<Date.now() || row.attempts>=5)return false;
    if(!constantEqual(row.code_hash,hashCode(target,purpose,code))) {await connection.query('UPDATE otp_challenges SET attempts=attempts+1 WHERE phone=? AND purpose=?',[target,purpose]);return false;}
    await connection.query('DELETE FROM otp_challenges WHERE phone=? AND purpose=?',[target,purpose]);return true;
  });
}
const PASSWORD_MIN_LENGTH=12, PASSWORD_MESSAGE='Password must have at least 12 characters and at most 72 bytes';
function validPassword(value){return typeof value==='string' && value.length>=PASSWORD_MIN_LENGTH && Buffer.byteLength(value)<=72;}
module.exports={phoneNumber,emailAddress,issue,issueEmail,consume,EMAIL_PURPOSE,EMAIL_PURPOSES,OTP_TTL_MS,SIGNUP_OTP_TTL_MS,validPassword,PASSWORD_MIN_LENGTH,PASSWORD_MESSAGE};
