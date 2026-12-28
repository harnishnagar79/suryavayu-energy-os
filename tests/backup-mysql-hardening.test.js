const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
if(process.env.AUDIT_ISOLATED_DB!=='yes'||!process.env.DB_NAME?.endsWith('_test')||!['127.0.0.1','localhost'].includes(process.env.DB_HOST))throw Error('A loopback, isolated _test database and AUDIT_ISOLATED_DB=yes are required');
const db=require('../config/db'),{backup,restore}=require('../scripts/backup');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
test('BK-DB-01: real MySQL backup reuse, restore isolation, corruption and wrong-key rejection',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sv-mysql-backup-')),oldKey=process.env.BACKUP_ENCRYPTION_KEY;
 process.env.BACKUP_ENCRYPTION_KEY=crypto.randomBytes(32).toString('base64');const correctKey=process.env.BACKUP_ENCRYPTION_KEY;
 const stem=process.env.DB_NAME.replace(/_test$/,'');const target=stem+'_roundtrip_restore_test',invalid=stem+'_invalid_restore_test';
 const targetExists=async name=>(await db.query('SELECT COUNT(*) n FROM information_schema.schemata WHERE schema_name=?',[name]))[0][0].n>0;
 try {
  await db.query('CREATE TABLE backup_regression_records(id INT PRIMARY KEY, measured_zero INT NOT NULL, note VARCHAR(80))');
  await db.query('INSERT INTO backup_regression_records VALUES(1,0,?)',['Synthetic recovery record']);
  const file=path.join(dir,'database.enc');await backup(file);const bytes=await fs.readFile(file),checksum=await fs.readFile(file+'.sha256','utf8');
  await assert.rejects(backup(file));assert.equal(digest(await fs.readFile(file)),digest(bytes));assert.equal(await fs.readFile(file+'.sha256','utf8'),checksum);
  await restore(file,target);const [[record]]=await db.query('SELECT * FROM `'+target+'`.backup_regression_records WHERE id=1');assert.equal(record.measured_zero,0);assert.equal(record.note,'Synthetic recovery record');
  await db.query('UPDATE `'+target+'`.backup_regression_records SET measured_zero=77 WHERE id=1');await assert.rejects(restore(file,target),/already exists/);assert.equal((await db.query('SELECT measured_zero FROM `'+target+'`.backup_regression_records'))[0][0].measured_zero,77);assert.equal((await db.query('SELECT measured_zero FROM backup_regression_records'))[0][0].measured_zero,0);
  const corrupt=path.join(dir,'corrupt.enc'),altered=Buffer.from(bytes);altered[20]^=1;await fs.writeFile(corrupt,altered);await fs.writeFile(corrupt+'.sha256',checksum);await assert.rejects(restore(corrupt,invalid),/checksum/);assert.equal(await targetExists(invalid),false);
  await fs.writeFile(corrupt+'.sha256',digest(altered)+'\n');await assert.rejects(restore(corrupt,invalid));assert.equal(await targetExists(invalid),false);
  process.env.BACKUP_ENCRYPTION_KEY=crypto.randomBytes(32).toString('base64');await assert.rejects(restore(file,invalid));assert.equal(await targetExists(invalid),false);process.env.BACKUP_ENCRYPTION_KEY=correctKey;
  console.log('Real MySQL: preserved prior bytes, exact zero roundtrip, existing target preserved, checksum/authentication/wrong-key failures created no target.');
 }finally{if(oldKey===undefined)delete process.env.BACKUP_ENCRYPTION_KEY;else process.env.BACKUP_ENCRYPTION_KEY=oldKey;await fs.rm(dir,{recursive:true,force:true});await db.end();}
});
