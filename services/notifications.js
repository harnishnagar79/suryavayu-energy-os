// ============================================
// NOTIFICATION & EMAIL SERVICE — services/notifications.js
// Handles:
//   1. In-App Notifications
//   2. Automated Booking Confirmation Emails (HTML & Plain Text)
//   3. Configured email provider: Resend (default) or Brevo, chosen by EMAIL_PROVIDER
//      (no preview or delivery guarantee)
//   4. SMS Alert Dispatch
// ============================================
const db = require('../config/db');

const {safeError}=require('./logger');
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
const recentEmailPreviews=[]; // Retained export for compatibility; never stores personal messages.
function emailProvider(){return String(process.env.EMAIL_PROVIDER||'resend').trim().toLowerCase()==='brevo'?'brevo':'resend';}
function isEmailConfigured(){
 if(!process.env.NOTIFICATION_FROM_EMAIL)return false;
 return emailProvider()==='brevo'?!!process.env.BREVO_API_KEY:!!process.env.RESEND_API_KEY;
}
function senderAddress(value){
 const raw=String(value||'').trim();
 const match=raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
 return match?{name:match[1]||'SuryaVayu Energy',email:match[2].trim()}:{name:'SuryaVayu Energy',email:raw};
}
async function createInAppNotification(userId,type,title,message){
 if(!userId)return {channel:'in_app',status:'skipped'};
 try{await db.query('INSERT INTO notifications(user_id,type,title,message) VALUES(?,?,?,?)',[userId,type,title,message]);return {channel:'in_app',status:'sent'};}catch(error){safeError('in_app_delivery',error);return {channel:'in_app',status:'failed'};}
}
async function sendEmail({to,subject,text,html,allowWithoutLiveMode=false}){
 if(!to)return {channel:'email',status:'skipped'};
 if((!allowWithoutLiveMode && process.env.NOTIFICATION_MODE!=='live') || !isEmailConfigured())return {channel:'email',status:'not_configured'};
 try{
  if(emailProvider()==='brevo'){
   const response=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',signal:AbortSignal.timeout(10000),headers:{'api-key':process.env.BREVO_API_KEY,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({sender:senderAddress(process.env.NOTIFICATION_FROM_EMAIL),to:[{email:String(to)}],subject,textContent:text,htmlContent:html||undefined})});
   if(!response.ok)throw new Error('Provider rejected message');
   return {channel:'email',status:'sent',provider:'brevo'};
  }
  const response=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(10000),headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.NOTIFICATION_FROM_EMAIL,to:[to],subject,text,html:html||undefined})});
  if(!response.ok)throw new Error('Provider rejected message');
  return {channel:'email',status:'sent',provider:'resend'};
 }catch(error){safeError('email_delivery',error);return {channel:'email',status:'failed'};}
}
async function sendSms({to,body}){
 if(!to)return {channel:'sms',status:'skipped'};
 if(process.env.NOTIFICATION_MODE!=='live'||!process.env.TWILIO_ACCOUNT_SID||!process.env.TWILIO_AUTH_TOKEN||!process.env.TWILIO_FROM_NUMBER)return {channel:'sms',status:'not_configured'};
 const recipient=/^[6-9]\d{9}$/.test(to)?'+91'+to:to;
 try{const response=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`,{method:'POST',signal:AbortSignal.timeout(10000),headers:{Authorization:'Basic '+Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({From:process.env.TWILIO_FROM_NUMBER,To:recipient,Body:body})});if(!response.ok)throw new Error('Provider rejected message');return {channel:'sms',status:'sent'};}catch(error){safeError('sms_delivery',error);return {channel:'sms',status:'failed'};}
}

/**
 * Builds the official SuryaVayu branded HTML Confirmation Email
 */
function buildBookingConfirmationHtml({ bookingId, customer, service, visitDate, visitTime, address, propertyType, assignedName }) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #F8FAF8; margin: 0; padding: 20px; color: #1C3327; }
    .card { max-width: 600px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.08); border: 1px solid #E2EBE5; }
    .header { background: linear-gradient(135deg, #072419 0%, #0D3B2A 100%); color: #FFFFFF; padding: 32px 28px; text-align: center; }
    .logo { font-size: 24px; font-weight: 800; letter-spacing: 2px; color: #FFE58F; margin-bottom: 8px; }
    .title { font-size: 20px; font-weight: 700; margin: 0; }
    .body { padding: 28px; }
    .greeting { font-size: 16px; font-weight: 600; margin-bottom: 16px; }
    .details-table { width: 100%; border-collapse: collapse; margin: 20px 0; background: #F8FAF8; border-radius: 10px; overflow: hidden; }
    .details-table td { padding: 12px 16px; font-size: 14px; border-bottom: 1px solid #EAEFEA; }
    .details-table td.label { font-weight: 700; color: #4A6354; width: 38%; }
    .details-table td.val { font-weight: 600; color: #0E291D; }
    .steps-box { background: #EEF8F2; border-left: 4px solid #059669; padding: 18px 20px; border-radius: 8px; margin: 24px 0; }
    .steps-box h4 { margin: 0 0 12px 0; color: #047857; font-size: 15px; font-weight: 700; }
    .steps-box ol { margin: 0; padding-left: 20px; font-size: 13.5px; line-height: 1.6; color: #2D4A3A; }
    .cta-button { display: inline-block; background: #F59E0B; color: #071912; text-decoration: none; padding: 14px 28px; font-weight: 800; border-radius: 8px; margin: 20px 0 10px; text-align: center; }
    .footer { text-align: center; padding: 20px; font-size: 12px; color: #7B9485; border-top: 1px solid #EAEFEA; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="logo">☀️ SURYAVAYU ENERGY</div>
      <h2 class="title">Your Solar Site Visit Request Was Received</h2>
      <p style="margin: 6px 0 0; color: #A7C5B6; font-size: 14px;">Booking ID: #SV-BK-${escapeHtml(bookingId)}</p>
    </div>
    <div class="body">
      <div class="greeting">Dear ${escapeHtml(customer.name || 'Valued Customer')},</div>
      <p style="font-size: 14px; line-height: 1.5; color: #4A6354;">
        Your site visit request has been received for review. The appointment is not confirmed until your company confirms availability, scope and fees.
      </p>

      <table class="details-table">
        <tr><td class="label">Booking ID</td><td class="val">#SV-BK-${escapeHtml(bookingId)}</td></tr>
        <tr><td class="label">Selected Service</td><td class="val">${escapeHtml(service)}</td></tr>
        <tr><td class="label">Requested Date</td><td class="val">${escapeHtml(visitDate)} (Monday–Friday)</td></tr>
        <tr><td class="label">Requested Time</td><td class="val">${escapeHtml(visitTime)}</td></tr>
        <tr><td class="label">Site Address</td><td class="val">${escapeHtml(address || 'Not specified')}</td></tr>
        <tr><td class="label">Property Type</td><td class="val">${escapeHtml(propertyType || 'Residential Rooftop')}</td></tr>
        <tr><td class="label">Assigned Engineer</td><td class="val">${escapeHtml(assignedName || 'Not assigned yet')}</td></tr>
      </table>

      <div class="steps-box">
        <h4>What Happens Next</h4>
        <ol>
          <li><strong>Request Review:</strong> Your company reviews the request and decides whether staff can be assigned.</li>
          <li><strong>Appointment:</strong> Confirm the visit time, contact arrangements, service scope and fees with your company.</li>
          <li><strong>Site Observations:</strong> Assigned staff record observations; specialist structural or electrical assessments require qualified review.</li>
          <li><strong>Technical Planning:</strong> Engineering design and any CAD proposal are prepared separately by the installer.</li>
          <li><strong>Quotation & Subsidy:</strong> Confirm pricing and current eligibility separately. Local records do not establish government approval or payment.</li>
        </ol>
      </div>

      <div style="text-align: center;">
        <a href="${process.env.APP_BASE_URL || 'http://localhost:3000'}/pages/dashboard.html" class="cta-button">Manage My Booking in Portal</a>
      </div>

      <p style="font-size: 13px; color: #647E70; text-align: center; margin-top: 16px;">
        Need to reschedule or have questions? Contact support at <strong>${escapeHtml(process.env.SUPPORT_EMAIL || 'Contact your solar provider')}</strong> or call <strong>${escapeHtml(process.env.SUPPORT_PHONE || 'Contact your solar provider')}</strong>.
      </p>
    </div>
    <div class="footer">
      SuryaVayu software by B2B Technology &amp; Business Solutions
    </div>
  </div>
</body>
</html>
  `;
}

async function notifyBookingCreated({ bookingId, customer, service, visitDate, visitTime, address, propertyType, assignedName }) {
  const plainText = `
SURYA VAYU ENERGY — SOLAR VISIT REQUEST RECEIVED
Booking ID: #SV-BK-${bookingId}
Customer: ${customer.name}
Service: ${service}
Date: ${visitDate} (10:00 AM - 6:00 PM Window)
Time Slot: ${visitTime}
Address: ${address || 'Pending'}
Property: ${propertyType || 'Residential'}

What happens next:
1. Your company reviews the request and staff availability.
2. The requested slot is not a confirmed appointment.
3. Confirm timing, scope, qualifications and fees directly with your company.
4. Engineering assessments and proposals require separate qualified review.
5. Subsidy eligibility and government approval are separate external steps.

Manage booking: ${process.env.APP_BASE_URL || 'http://localhost:3000'}/pages/dashboard.html
Support: ${escapeHtml(process.env.SUPPORT_PHONE || 'Contact your solar provider')} | ${escapeHtml(process.env.SUPPORT_EMAIL || 'Contact your solar provider')}
  `.trim();

  const html = buildBookingConfirmationHtml({
    bookingId,
    customer,
    service,
    visitDate,
    visitTime,
    address,
    propertyType,
    assignedName
  });

  const subject = `Your SuryaVayu Solar Visit Request Was Received — Booking #SV-BK-${bookingId}`;

  const results = await Promise.all([
    createInAppNotification(customer.userId, 'booking', 'Solar Visit Request Received', `Booking #SV-BK-${bookingId} received for ${visitDate} at ${visitTime}.`),
    sendEmail({ to: customer.email, subject, text: plainText, html }),
    sendSms({ to: customer.phone, body: `SuryaVayu: Visit request #${bookingId} received for ${visitDate} at ${visitTime}; company confirmation pending. Track the request in your portal.` })
  ]);

  if (process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_ALERT_PHONE) {
    const adminText = `New booking #${bookingId}: ${customer.name}, ${service}, ${visitDate} ${visitTime}, ${address || 'address pending'}.`;
    results.push(...await Promise.all([
      sendEmail({ to: process.env.ADMIN_ALERT_EMAIL, subject: `New SuryaVayu booking #${bookingId}`, text: adminText }),
      sendSms({ to: process.env.ADMIN_ALERT_PHONE, body: `SuryaVayu admin alert: ${adminText}` })
    ]));
  }
  return results;
}

async function notifyTaskAssigned({ taskId, employee, title, dueDate, description }) {
  const text = `Task #${taskId} assigned: ${title}${dueDate ? `, due ${dueDate}` : ''}.`;
  return Promise.all([
    createInAppNotification(employee.userId, 'task', 'New task assigned', `${text} ${description || ''}`.trim()),
    sendEmail({ to: employee.email, subject: `New SuryaVayu task #${taskId}`, text: `${text}\n\n${description || ''}`.trim() }),
    sendSms({ to: employee.phone, body: `SuryaVayu: ${text}` })
  ]);
}

module.exports = {
  emailProvider,
  isEmailConfigured,
  createInAppNotification,
  notifyBookingCreated,
  notifyTaskAssigned,
  sendEmail,
  sendSms,
  recentEmailPreviews
};
