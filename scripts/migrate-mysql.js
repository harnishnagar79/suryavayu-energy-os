const fs=require('fs'),path=require('path'),crypto=require('crypto');
const db=require('../config/db');
async function migrate() {
  const connection=await db.getConnection();
  try {
    const [[lock]]=await connection.query("SELECT GET_LOCK('suryavayu-schema',30) AS acquired");
    if(!lock.acquired)throw new Error('Another migration is running');
    const [[count]]=await connection.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=DATABASE()');
    if(count.n>0 && process.env.BACKUP_CONFIRMED!=='yes')throw new Error('Existing database: create and verify a backup, then set BACKUP_CONFIRMED=yes');
    const base=fs.readFileSync(path.join(__dirname,'../database/schema.sql'),'utf8');
    await runSql(connection,base);
    await connection.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(100) PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
    for(const name of fs.readdirSync(path.join(__dirname,'../database/migrations')).filter(x=>x.endsWith('.sql')).sort()) {
      const sql=fs.readFileSync(path.join(__dirname,'../database/migrations',name),'utf8'),checksum=crypto.createHash('sha256').update(sql).digest('hex');
      const [[old]]=await connection.query('SELECT checksum FROM schema_migrations WHERE name=?',[name]);
      if(old) {if(old.checksum!==checksum)throw new Error('Migration checksum mismatch: '+name);continue;}
      await runSql(connection,sql);
      // Remove plaintext keys; known demonstration credentials must not continue authenticating.
      const [devices]=await connection.query('SELECT id,device_key,device_key_hash FROM iot_devices WHERE device_key_hash IS NULL');
      for(const device of devices) {const key=device.device_key==='key_sv_demo_live_77'?crypto.randomBytes(32).toString('hex'):device.device_key;await connection.query('UPDATE iot_devices SET device_key_hash=?,device_key=? WHERE id=?',[crypto.createHash('sha256').update(key).digest('hex'),'REDACTED',device.id]);}
      await connection.query('INSERT INTO schema_migrations(name,checksum) VALUES(?,?)',[name,checksum]);
      console.log('Applied '+name);
    }
    console.log('Migrations verified; no demo users seeded and no records deleted.');
  }finally{await connection.query("SELECT RELEASE_LOCK('suryavayu-schema')");connection.release();}
}
async function runSql(connection,sql) {
  for(const statement of sql.replace(/^\s*--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean)) {
    const col=statement.match(/^ALTER TABLE (\w+) ADD COLUMN (\w+) /i);
    if(col) {const [[found]]=await connection.query('SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?',[col[1],col[2]]);if(found)continue;}
    const constraint=statement.match(/^ALTER TABLE (\w+) ADD CONSTRAINT (\w+) /i);
    if(constraint){const [[found]]=await connection.query('SELECT CONSTRAINT_NAME FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND table_name=? AND constraint_name=?',[constraint[1],constraint[2]]);if(found)continue;}
    await connection.query(statement);
  }
}
if(require.main===module)migrate().catch(error=>{console.error('Migration stopped:',error.code||error.message);process.exitCode=1;}).finally(()=>db.end());
module.exports={migrate};
