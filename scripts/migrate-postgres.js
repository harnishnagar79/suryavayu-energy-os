const fs=require('fs'),path=require('path'),crypto=require('crypto'),db=require('../config/db');
async function migrate(){
 const c=await db.getConnection();
 try{
  await c.beginTransaction();
  await c.query("SELECT pg_advisory_xact_lock(183540,1301)");
  const [[existing]]=await c.query("SELECT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema='suryavayu') present");
  if(existing.present){
   const [[history]]=await c.query("SELECT to_regclass('suryavayu.schema_migrations') present");
   if(!history.present)throw Error('Existing application schema has no migration history; review and back up before proceeding');
  }
  const rows=existing.present?(await c.query('SELECT name,checksum FROM suryavayu.schema_migrations'))[0]:[];
  const applied=new Map(rows.map(r=>[r.name,r.checksum]));
  const directory=path.join(__dirname,'../supabase/migrations');
  for(const name of fs.readdirSync(directory).filter(n=>n.endsWith('.sql')).sort()){
   const sql=fs.readFileSync(path.join(directory,name),'utf8'),checksum=crypto.createHash('sha256').update(sql).digest('hex');
   if(applied.has(name)){if(applied.get(name)!==checksum)throw Error('Migration checksum mismatch: '+name);continue;}
   if(existing.present&&process.env.BACKUP_CONFIRMED!=='yes')throw Error('Existing database: verify a backup before setting BACKUP_CONFIRMED=yes');
   await c.query(sql);
   await c.query('INSERT INTO suryavayu.schema_migrations(name,checksum) VALUES(?,?)',[name,checksum]);
  }
  await c.commit();
 }catch(e){try{await c.rollback();}catch{}throw e;}finally{c.release();}
}
module.exports={migrate};
