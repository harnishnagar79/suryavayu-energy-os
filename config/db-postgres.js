const fs=require('fs');
const {Pool,types}=require('pg');
// Preserve existing API date strings and numeric count semantics.
types.setTypeParser(1082,v=>v);
types.setTypeParser(1114,v=>v);
types.setTypeParser(20,v=>{const n=Number(v);if(!Number.isSafeInteger(n))throw Error('Database integer exceeds safe range');return n;});
function placeholders(sql,params){
 let out='',i=0,n=0,quote=null;
 while(i<sql.length){const c=sql[i];
  if(quote){out+=c;i++;if(c===quote){if(sql[i]===quote){out+=sql[i++];}else quote=null;}continue;}
  if(c==="'"||c==='"'){quote=c;out+=c;i++;continue;}
  if(sql.startsWith('--',i)){const end=sql.indexOf('\n',i);if(end<0){out+=sql.slice(i);break;}out+=sql.slice(i,end+1);i=end+1;continue;}
  if(sql.startsWith('/*',i)){const end=sql.indexOf('*/',i+2);if(end<0)throw Error('Unclosed SQL comment');out+=sql.slice(i,end+2);i=end+2;continue;}
  if(c==='$'){const tag=sql.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/)?.[0];if(tag){const end=sql.indexOf(tag,i+tag.length);if(end<0)throw Error('Unclosed SQL literal');out+=sql.slice(i,end+tag.length);i=end+tag.length;continue;}}
  out+=c==='?'?'$'+(++n):c;i++;
 }
 if(n!==params.length)throw Error('SQL parameter count mismatch');
 return out;
}
function mapError(e){const codes={'23505':'ER_DUP_ENTRY','23503':'ER_NO_REFERENCED_ROW_2','42P01':'ER_NO_SUCH_TABLE'};if(codes[e.code]){e.pgCode=e.code;e.code=codes[e.code];}return e;}
function adapter(client){return {async query(sql,params=[]){
 let text=placeholders(sql,params);const insert=/^\s*INSERT\b/i.test(text);
 if(insert&&!/\bRETURNING\b/i.test(text))text=text.replace(/;\s*$/,'')+' RETURNING *';
 try {const r=await client.query(text,params.map(v=>typeof v==='boolean'?Number(v):v));
 if(insert||/^\s*(UPDATE|DELETE)\b/i.test(text))return [{insertId:r.rows?.[0]?.id,affectedRows:r.rowCount},r.fields];
 return [r.rows,r.fields];}catch(e){throw mapError(e);}
 },async beginTransaction(){await client.query('BEGIN');},async commit(){await client.query('COMMIT');},async rollback(){await client.query('ROLLBACK');},release(){client.release();}};}
let db;
if(process.env.SV_PGLITE_TEST==='1'){
 if(process.env.NODE_ENV!=='test'||!process.env.DB_NAME?.endsWith('_test'))throw Error('Embedded PostgreSQL is restricted to disposable tests');
 db=require('../tests/support/pglite-db')({adapter,types});
}else{
 const value=process.env.DATABASE_URL;
 if(!value)throw Error('Set server-only DATABASE_URL from Supabase Connect (Session pooler)');
 const url=new URL(value);if(!['postgres:','postgresql:'].includes(url.protocol))throw Error('Invalid PostgreSQL URL');
 // URL SSL parameters must not override certificate verification.
 for(const k of ['sslmode','sslcert','sslkey','sslrootcert'])url.searchParams.delete(k);
 const local=['localhost','127.0.0.1','::1','[::1]'].includes(url.hostname);
 if(process.env.DB_SSL==='false'&&!local)throw Error('Remote PostgreSQL requires verified TLS');
 const pool=new Pool({connectionString:url.toString(),max:Number(process.env.DB_CONNECTION_LIMIT||20),connectionTimeoutMillis:10000,idleTimeoutMillis:30000,
  options:'-c search_path=suryavayu,pg_catalog -c timezone=Asia/Kolkata -c statement_timeout=30000 -c idle_in_transaction_session_timeout=30000',
  ssl:local&&process.env.DB_SSL==='false'?false:{rejectUnauthorized:true,...(process.env.DB_SSL_CA_FILE?{ca:fs.readFileSync(process.env.DB_SSL_CA_FILE,'utf8')}:{})}});
 pool.on('error',e=>require('../services/logger').safeError('postgres_pool',e));
 const limit=Number(process.env.DB_QUEUE_LIMIT||2000);
 async function connection(){if(pool.waitingCount>=limit){const e=Error('Database queue full');e.code='DB_QUEUE_FULL';throw e;}return adapter(await pool.connect());}
 db={async query(sql,params){const c=await connection();try{return await c.query(sql,params);}finally{c.release();}},getConnection:connection,end:()=>pool.end()};
}
db.transaction=async work=>{const c=await db.getConnection();try{await c.beginTransaction();const result=await work(c);await c.commit();return result;}catch(e){try{await c.rollback();}catch{}throw e;}finally{c.release();}};
db.dialect='postgres';
module.exports=db;
module.exports.placeholders=placeholders;
