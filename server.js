const {createApp}=require('./app');
const db=require('./config/db');
const {safeError}=require('./services/logger');
async function start() {
  if(process.env.RUN_MIGRATIONS_ON_START==='true'){await require('./scripts/migrate').migrate();console.log(JSON.stringify({event:'migrations_complete'}));}
  if(process.env.NODE_ENV!=='test'&&process.env.RUN_DEMO_SEED!=='false'&&process.env.SEED_DEMO_DATA!=='false'&&(process.env.RUN_MIGRATIONS_ON_START==='true'||process.env.RUN_DEMO_SEED==='true')){
    try{
      const r=await require('./scripts/seed-demo').ensureDemoData();
      if(r.skipped)console.log(JSON.stringify({event:'demo_seed_skipped',customers:r.customers,staff:r.staff}));
      else console.log(JSON.stringify({event:'demo_seed_complete',customers:r.customers,staff:r.staff}));
    }catch(e){safeError('demo_seed',e);console.error(JSON.stringify({event:'demo_seed_failed',message:e.message}));}
  }
  if(process.env.BOOTSTRAP_ADMIN_PHONE||process.env.BOOTSTRAP_ADMIN_PASSWORD){const r=await require('./services/hostedBootstrap').bootstrapAdminFromEnv();console.log(JSON.stringify({event:'admin_bootstrap',created:!!r.created,skipped:!!r.skipped}));}
  if(process.env.BOOTSTRAP_ACCOUNTS==='true'||process.env.BOOTSTRAP_STAFF_PASSWORD||process.env.BOOTSTRAP_CUSTOMER_PASSWORD){const r=await require('./services/hostedBootstrap').bootstrapAccountsFromEnv();console.log(JSON.stringify({event:'accounts_bootstrap',staffCreated:r.staffCreated||0,customersCreated:r.customersCreated||0,skipped:!!r.skipped}));}
  const app=createApp();
  await require('./services/readiness').ready();
  await app.locals.sessionStore.onReady();
  const server=app.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log(JSON.stringify({event:'server_started',port:Number(process.env.PORT||3000),version:require('./package.json').version})));
  const shutdown=()=>{require('./services/iotEngine').closeStreams();server.close(async()=>{await app.locals.sessionStore.close();await db.end();process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();};
  process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
}
start().catch(error=>{safeError('startup_failed',error);process.exit(1);});
