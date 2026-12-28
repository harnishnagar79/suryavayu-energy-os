const fs=require('fs'),path=require('path'),crypto=require('crypto'),db=require('../config/db');
async function ready(){
 const directory=path.join(__dirname,db.dialect==='postgres'?'../supabase/migrations':'../database/migrations');
 const [rows]=await db.query('SELECT name,checksum FROM schema_migrations');
 const applied=new Map(rows.map(x=>[x.name,x.checksum]));
 for(const name of fs.readdirSync(directory).filter(x=>x.endsWith('.sql'))){
  const checksum=crypto.createHash('sha256').update(fs.readFileSync(path.join(directory,name))).digest('hex');
  if(applied.get(name)!==checksum)throw new Error('Database migration missing or checksum mismatch');
 }
 return true;
}
module.exports={ready};
