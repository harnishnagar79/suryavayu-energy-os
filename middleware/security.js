const sqlDialect=require('../config/sql-dialect');
const crypto = require('crypto');
const db = require('../config/db');
const {safeError} = require('../services/logger');
function constantEqual(a, b) { return typeof a === 'string' && typeof b === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b) && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)); }
function csrf(req, res, next) {
  if (['GET','HEAD','OPTIONS'].includes(req.method) || req.path === '/iot/readings') return next();
  if (!constantEqual(req.get('X-CSRF-Token'), req.session?.csrfToken)) return res.status(403).json({error:'Security token expired. Reload the page.', code:'CSRF_INVALID'});
  next();
}
function rateLimit(scope, limit, seconds, key = req => req.ip) {
  return async (req, res, next) => {
    const bucket = Math.floor(Date.now()/1000/seconds);
    const digest = crypto.createHash('sha256').update(`${scope}:${key(req)}:${bucket}`).digest('hex');
    try {
      await db.query(sqlDialect('INSERT INTO request_limits (bucket_key, hits, expires_at) VALUES (?,1,?) ON DUPLICATE KEY UPDATE hits=hits+1',`INSERT INTO request_limits (bucket_key, hits, expires_at) VALUES (?,1,?) ON CONFLICT(bucket_key) DO UPDATE SET hits=request_limits.hits+1`), [digest, Math.ceil(Date.now()/1000)+seconds*2]);
      const [[row]] = await db.query('SELECT hits FROM request_limits WHERE bucket_key=?', [digest]);
      if (row.hits > limit) {res.set('Retry-After', String(seconds)); return res.status(429).json({error:'Too many attempts. Please try again later.'});}
      next();
    } catch (error) {safeError('rate_limit_unavailable',error); res.status(503).json({error:'Security service unavailable. Try again later.'});}
  };
}
function validateBody(req,res,next) {
  if (req.is('multipart/form-data')) return next();
  if (req.body && (typeof req.body !== 'object' || Array.isArray(req.body))) return res.status(400).json({error:'Invalid request body'});
  for (const [key,value] of Object.entries(req.body || {})) {
    if (['__proto__','constructor','prototype'].includes(key) || (value !== null && typeof value === 'object')) return res.status(400).json({error:'Fields must be plain values'});
    if (typeof value === 'string' && (value.length > 10000 || value.includes('\0'))) return res.status(400).json({error:'Field too long or invalid'});
  }
  next();
}
module.exports = {csrf, constantEqual, rateLimit, validateBody};
