const express = require('express');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const cors = require('cors');
const helmet = require('helmet');
const crypto = require('crypto');
const path = require('path');
const {configuration} = require('./config/environment');
const db = require('./config/db');
const {csrf, validateBody, rateLimit} = require('./middleware/security');
const {refreshIdentity} = require('./middleware/auth');
const {employeeAreaGuard} = require('./middleware/permissions');
const platform = require('./services/platform');
const {safeError} = require('./services/logger');
function createApp() {
  const config=configuration(), app=express();
  app.disable('x-powered-by'); app.set('trust proxy',config.proxyHops);
  // Existing inline scripts/handlers need unsafe-inline. No unsafe-eval; migrate handlers before tightening further.
  app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'","'unsafe-inline'",'https://cdn.jsdelivr.net','https://cdnjs.cloudflare.com'],scriptSrcAttr:["'unsafe-inline'"],styleSrc:["'self'","'unsafe-inline'",'https://cdn.jsdelivr.net','https://cdnjs.cloudflare.com','https://fonts.googleapis.com'],fontSrc:["'self'",'https://cdn.jsdelivr.net','https://fonts.gstatic.com','data:'],imgSrc:["'self'",'https:','data:'],connectSrc:["'self'"],mediaSrc:["'self'",'https:'],frameSrc:['https://www.youtube.com','https://www.youtube-nocookie.com'],objectSrc:["'none'"],baseUri:["'self'"],formAction:["'self'"],upgradeInsecureRequests:config.production ? [] : null}},strictTransportSecurity:config.production ? {maxAge:31536000,includeSubDomains:true}:false}));
  app.use((req,res,next)=>{req.requestId=crypto.randomUUID();res.set('X-Request-Id',req.requestId);next();});
  app.use(cors({origin(origin,callback){callback(null,!origin || config.origins.includes(origin));},credentials:true}));
  app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');if(req.get('Origin') && !config.origins.includes(req.get('Origin'))) return res.status(403).json({error:'Origin not allowed'});next();});
  app.get('/api/health/live',(req,res)=>res.json({ok:true,service:'suryavayu-api'}));
  app.get('/api/health',async(req,res)=>{try{await require('./services/readiness').ready();res.json({ok:true,service:'suryavayu-api',version:require('./package.json').version});}catch(error){res.status(503).json({ok:false,service:'suryavayu-api'});}});
  app.use(express.json({limit:'128kb'})); app.use(express.urlencoded({extended:false,limit:'128kb'})); app.use('/api',validateBody,require('./middleware/validation').validateFields);
  const store=db.dialect==='postgres'?new (require('./services/postgres-session-store'))(db,config.sessionMs):new MySQLStore({createDatabaseTable:false,clearExpired:true,checkExpirationInterval:900000,expiration:config.sessionMs,endConnectionOnClose:false},db);
  store.on('error',error=>safeError('session_store',error));
  app.locals.sessionStore=store;
  app.use(session({name:'sv.sid',secret:config.secret,store,resave:false,saveUninitialized:false,rolling:true,cookie:{secure:config.production,httpOnly:true,sameSite:'lax',maxAge:config.sessionMs,path:'/'}}));
  app.use('/api',refreshIdentity,employeeAreaGuard,csrf,rateLimit('api',600,60));
  for(const name of ['auth','bookings','employees','tasks','users','leads','solar','service','notifications','iot','subsidy','commercial','properties','field','crm','support','work','platform','site-settings','quotes']) app.use(`/api/${name}`,require(`./routes/${name}`));
  app.use('/api',(req,res)=>res.status(404).json({error:'API endpoint not found'}));
  // Protected page shells: require a signed-in session before serving the page.
  const protectedPages = new Set(['/pages/admin.html','/pages/dashboard.html','/pages/field.html','/pages/technician.html','/pages/sales.html','/pages/accounting.html','/pages/operations.html','/pages/service.html','/pages/support.html','/pages/subsidy-manage.html','/pages/iot.html','/pages/booking.html','/pages/access-roles.html','/pages/subsidy-admin.html','/pages/languages.html','/pages/website-settings.html']);
  const staffOnlyPages = new Set(['/pages/admin.html','/pages/field.html','/pages/technician.html','/pages/sales.html','/pages/accounting.html','/pages/operations.html']);
  const bossOnlyPages = new Set(['/pages/access-roles.html','/pages/subsidy-admin.html','/pages/languages.html','/pages/website-settings.html']);
  const staffPageAreas = {'/pages/admin.html':'overview','/pages/field.html':'field','/pages/sales.html':'leads','/pages/technician.html':'service','/pages/operations.html':'overview','/pages/accounting.html':'payments','/pages/iot.html':'monitor','/pages/subsidy-manage.html':'subsidy'};
  app.use(async (req,res,next)=>{
    try{
    if(req.method!=='GET' && req.method!=='HEAD') return next();
    const page = req.path.toLowerCase().replace(/\/+$/,'');
    if(!protectedPages.has(page)) return next();
    const user = req.session && req.session.user;
    if(!user) return res.redirect(302,'/pages/login.html');
    if(staffOnlyPages.has(page) && user.role!=='boss' && user.role!=='employee') return res.redirect(302,'/pages/dashboard.html');
    if(bossOnlyPages.has(page) && user.role!=='boss'){
      if(user.role==='employee'){const empB=await platform.employeeForUser(user.id);const infoB=empB?await platform.permissionsForEmployee(empB):{role:'field_engineer'};return res.redirect(302,'/pages/'+platform.pageForRole(infoB.role));}
      return res.redirect(302,'/pages/dashboard.html');
    }
    if(staffPageAreas[page] && user.role==='employee'){
      if(!await platform.can(user,staffPageAreas[page])){
        const emp=await platform.employeeForUser(user.id);
        const info=emp?await platform.permissionsForEmployee(emp):{role:'field_engineer'};
        const target='/pages/'+platform.pageForRole(info.role);
        if(target!==page) return res.redirect(302,target);
        return res.status(403).send('You do not have access to this page. Ask the boss for permission.');
      }
    }
    return next();
    }catch(error){require('./services/logger').safeError('page_permission',error);return res.status(503).send('Access check unavailable');}
  });
  app.use(express.static(path.join(__dirname,'public'),{dotfiles:'deny'}));
  app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));
  app.use((error,req,res,next)=>{safeError('request_failed',error);if(res.headersSent)return next(error);const status=error.type==='entity.too.large'?413:error instanceof SyntaxError || error.code?.startsWith('LIMIT_')?400:500;res.status(status).json({error:status===413?'Request too large':status===400?'Invalid request':'Something went wrong on the server',requestId:req.requestId});});
  return app;
}
module.exports={createApp};
