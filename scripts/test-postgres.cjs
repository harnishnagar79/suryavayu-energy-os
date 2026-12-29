const {spawnSync}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sv-pg-test-'));let failed=false;
console.log('PostgreSQL WASM integration tests: real Express HTTP, synthetic accounts, stubbed external delivery, serialized database connections. NOT hosted/network/load certification.');
try{for(const file of ['integration.test.js','subsidy-http-phase2.test.js','customers-crm-http-phase3.test.js','field-http-phase3.test.js','fix-pass1-http.test.js','iot-solar-http.test.js','final-live-http.test.js','platform-v3.test.js']){
 console.log('\nTEST FILE: '+file);
 const r=spawnSync(process.execPath,['--test','tests/'+file],{stdio:'inherit',env:{...process.env,NODE_ENV:'test',DB_DRIVER:'postgres',SV_PGLITE_TEST:'1',DB_NAME:'suryavayu_isolated_test',SESSION_SECRET:crypto.randomBytes(48).toString('hex'),DOCUMENT_ENCRYPTION_KEY:crypto.randomBytes(32).toString('base64'),DOCUMENT_STORAGE_PATH:path.join(dir,file),MYSQLDUMP_BINARY:'',MYSQL_BINARY:''}});
 if(r.status!==0)failed=true;
}}finally{fs.rmSync(dir,{recursive:true,force:true});}process.exitCode=failed?1:0;
