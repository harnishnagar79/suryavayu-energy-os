const db = require('../config/db');
const {safeError} = require('../services/logger');
async function refreshIdentity(req, res, next) {
  if (!req.session?.user) return next();
  try {
    const [[user]] = await db.query('SELECT u.id,u.name,u.phone,u.email,u.role,u.auth_version,e.active,e.must_change_password FROM users u LEFT JOIN employees e ON e.user_id=u.id WHERE u.id=? LIMIT 1', [req.session.user.id]);
    if (!user || user.auth_version !== req.session.authVersion || (user.role === 'employee' && !user.active)) {
      return req.session.destroy(error => { if (error) return next(error); res.clearCookie('sv.sid'); res.status(401).json({error:'Your session has ended. Please sign in again.'}); });
    }
    req.session.user = {id:user.id,name:user.name,phone:user.phone,email:user.email||null,role:user.role};
    if (user.role === 'employee' && user.must_change_password && !['/auth/me','/auth/csrf','/auth/change-password','/auth/logout'].includes(req.path)) return res.status(403).json({error:'Change your temporary password before continuing.',code:'PASSWORD_CHANGE_REQUIRED'});
    next();
  } catch(error) {safeError('session_validation',error); res.status(503).json({error:'Authentication service unavailable'});}
}
function requireLogin(req,res,next) { if(req.session?.user) next(); else res.status(401).json({error:'Please login first'}); }
function roleGuard(roles, message) {return (req,res,next) => requireLogin(req,res,()=> roles.includes(req.session.user.role) ? next() : res.status(403).json({error:message}));}
const requireBoss=roleGuard(['boss'],'Boss access required');
const requireStaff=roleGuard(['boss','employee'],'Staff access required');
const requireCustomer=roleGuard(['customer'],'Customer access required');
module.exports={refreshIdentity,requireLogin,requireBoss,requireStaff,requireCustomer};
