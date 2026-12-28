const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const crypto = require('crypto');
const developmentSecret = crypto.randomBytes(48).toString('hex');
function configuration() {
  for(const [key,fallback,max] of [['DB_CONNECTION_LIMIT',20,100],['DB_QUEUE_LIMIT',2000,10000]]){const n=Number(process.env[key]||fallback);if(!Number.isInteger(n)||n<1||n>max)throw new Error('Invalid '+key);}
  // Free hosted mode: run with production HTTPS rules, but allow no paid SMS keys. Email OTP works when the selected provider (Brevo or Resend) is configured; phone OTP needs Twilio and NOTIFICATION_MODE=live.
  const hostedDemo = process.env.HOSTED_DEMO_MODE === 'true';
  const production = process.env.NODE_ENV === 'production' || hostedDemo;
  const secret = process.env.SESSION_SECRET || (!production ? developmentSecret : '');
  if (secret.length < 32 || /suryavayu_secret|change.me|replace.me/i.test(secret)) throw new Error('Set a random SESSION_SECRET of at least 32 characters');
  // Render sets RENDER_EXTERNAL_URL automatically; it is server-side, not from the request Host.
  const baseUrl = process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000';
  const parsed = new URL(baseUrl);
  if (production && parsed.protocol !== 'https:') throw new Error('APP_BASE_URL must use HTTPS in production');
  if (production && process.env.DB_DRIVER==='postgres' && !process.env.DATABASE_URL) throw new Error('Production DATABASE_URL is required');
  if (production && process.env.DB_DRIVER!=='postgres' && (!process.env.DB_PASSWORD || !process.env.DB_NAME || !process.env.DB_USER)) throw new Error('Production database credentials are required');
  if (production && !hostedDemo && process.env.NOTIFICATION_MODE !== 'live') throw new Error('Production requires NOTIFICATION_MODE=live');
  const emailReady = process.env.NOTIFICATION_FROM_EMAIL && (String(process.env.EMAIL_PROVIDER || 'resend').trim().toLowerCase() === 'brevo' ? !!process.env.BREVO_API_KEY : !!process.env.RESEND_API_KEY);
  if (production && !hostedDemo && (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_FROM_NUMBER || !emailReady)) throw new Error('Configure live OTP and email providers before production');
  if(production && Buffer.from(process.env.DOCUMENT_ENCRYPTION_KEY || '', 'base64').length!==32)throw new Error('Set DOCUMENT_ENCRYPTION_KEY for private documents');
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 2) throw new Error('TRUST_PROXY_HOPS must be 0, 1 or 2');
  const origins = [parsed.origin, ...(process.env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean)];
  for (const origin of origins) if (new URL(origin).origin !== origin || (production && !origin.startsWith('https://'))) throw new Error('ALLOWED_ORIGINS must contain exact origins');
  return { production, secret, baseUrl: parsed.origin, origins, proxyHops, sessionMs: 8 * 60 * 60 * 1000 };
}
module.exports = { configuration };
