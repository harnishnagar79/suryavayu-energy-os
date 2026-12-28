require('../config/environment');
const implementation=require(process.env.DB_DRIVER==='postgres'?'./migrate-postgres':'./migrate-mysql');
if(require.main===module){implementation.migrate().then(()=>console.log('Migrations complete')).catch(e=>{console.error('Migration stopped:',e.code||e.message);process.exitCode=1;}).finally(()=>require('../config/db').end());}
module.exports=implementation;
