// Test-only PostgreSQL WASM. Serialized connections are NOT a network concurrency/load test.
module.exports=({adapter,types})=>{
 const {PGlite}=require('@electric-sql/pglite');
 const engine=new PGlite();let tail=Promise.resolve();
 const ready=(async()=>{const fs=require('fs'),path=require('path'),crypto=require('crypto');
  await engine.exec("SET timezone='Asia/Kolkata'");
  const dir=path.join(__dirname,'../../supabase/migrations');
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')).sort()){
   const sql=fs.readFileSync(path.join(dir,name),'utf8');await engine.exec(sql);
   await engine.query('INSERT INTO suryavayu.schema_migrations(name,checksum) VALUES($1,$2)',[name,crypto.createHash('sha256').update(sql).digest('hex')]);
  }
 })();
 async function getConnection(){let release;const previous=tail;tail=new Promise(r=>release=r);await previous;try{await ready;}catch(e){release();throw e;}
  return adapter({async query(sql,params=[]){const r=await engine.query(sql,params,{parsers:{1082:v=>v,1114:v=>v,20:types.getTypeParser(20)}});return {...r,rowCount:r.affectedRows??r.rows.length};},release});
 }
 return {getConnection,async query(sql,params){const c=await getConnection();try{return await c.query(sql,params);}finally{c.release();}},async end(){await tail;await engine.close();}};
};
