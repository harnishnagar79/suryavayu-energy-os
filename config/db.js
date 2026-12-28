require('./environment');
const driver=process.env.DB_DRIVER||'mysql';
if(!['mysql','postgres'].includes(driver))throw new Error('DB_DRIVER must be mysql or postgres');
module.exports=require(driver==='postgres'?'./db-postgres':'./db-mysql');
