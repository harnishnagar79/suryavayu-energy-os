const fs=require('fs'),fsp=require('fs/promises'),os=require('os'),path=require('path'),crypto=require('crypto'),zlib=require('zlib');
const {spawn}=require('child_process'),{pipeline}=require('stream/promises');
require('../config/environment');
function quoted(value){return '"'+String(value||'').replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\n/g,'\\n').replace(/\r/g,'\\r')+'"';}
async function defaultsFile(){const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'sv-db-'));const file=path.join(dir,'client.cnf');await fsp.writeFile(file,'[client]\nhost='+quoted(process.env.DB_HOST||'127.0.0.1')+'\nport='+Number(process.env.DB_PORT||3306)+'\nuser='+quoted(process.env.DB_USER)+'\npassword='+quoted(process.env.DB_PASSWORD)+'\n',{mode:0o600});return {file,dir};}
function key(){const bytes=Buffer.from(process.env.BACKUP_ENCRYPTION_KEY||'','base64');if(bytes.length!==32)throw new Error('Set a separate 32-byte base64 BACKUP_ENCRYPTION_KEY');return bytes;}
async function assertUnused(file) {
 try {await fsp.lstat(file);} catch(error) {if(error.code==='ENOENT')return;throw error;}
 const error=new Error('Backup destination or checksum already exists; choose a new filename');error.code='EEXIST';throw error;
}
async function digestFile(file) {
 const hash=crypto.createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);return hash.digest('hex');
}
async function syncFile(file) {const handle=await fsp.open(file,'r+');try{await handle.sync();}finally{await handle.close();}}
async function removeOwnedLink(published,staged) {
 // Only remove this attempt's checksum reservation, never a pre-existing file.
 try{const [a,b]=await Promise.all([fsp.lstat(published),fsp.lstat(staged)]);if(a.dev===b.dev&&a.ino===b.ino)await fsp.unlink(published);}catch(error){if(error.code!=='ENOENT')throw error;}
}
async function backup(destination) {
 if(process.env.DB_DRIVER==='postgres')throw new Error('This command backs up MySQL only. Follow SUPABASE_SETUP.md for PostgreSQL backup and restoration; do not use MySQL tools on Supabase.');
 if(!path.isAbsolute(destination))throw new Error('Specify an absolute backup path');
 if(!/^[A-Za-z0-9_]+$/.test(process.env.DB_NAME||''))throw new Error('Invalid database name');
 const encryptionKey=key(),checksum=destination+'.sha256';
 await fsp.mkdir(path.dirname(destination),{recursive:true,mode:0o700});
 await assertUnused(destination);await assertUnused(checksum);
 let staging,config,child,checksumPublished=false,archivePublished=false;const jobs=[],abort=new AbortController();
 try {
  staging=await fsp.mkdtemp(path.join(path.dirname(destination),'.suryavayu-backup-'));await fsp.chmod(staging,0o700);
  config=await defaultsFile();
  const temporaryArchive=path.join(staging,'archive.enc'),temporaryChecksum=path.join(staging,'archive.sha256');
  const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',encryptionKey,iv);
  child=spawn(process.env.MYSQLDUMP_BINARY||'mysqldump',[`--defaults-extra-file=${config.file}`,'--single-transaction','--quick','--routines','--events','--triggers','--hex-blob',process.env.DB_NAME],{stdio:['ignore','pipe','pipe']});
  child.stderr.resume();
  jobs.push(new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve():reject(new Error('Database dump failed')));}));
  const out=fs.createWriteStream(temporaryArchive,{flags:'wx',mode:0o600});out.write(iv);
  jobs.push(pipeline(child.stdout,zlib.createGzip(),cipher,out,{signal:abort.signal}));
  await Promise.all(jobs);
  await fsp.appendFile(temporaryArchive,cipher.getAuthTag());await syncFile(temporaryArchive);
  await fsp.writeFile(temporaryChecksum,await digestFile(temporaryArchive)+'\n',{flag:'wx',mode:0o600});await syncFile(temporaryChecksum);
  // Hard links publish without replacing any file. The checksum is the exclusive
  // reservation; the final archive appears only after encryption and dump success.
  await fsp.link(temporaryChecksum,checksum);checksumPublished=true;
  await fsp.link(temporaryArchive,destination);archivePublished=true;
  console.log('Encrypted database backup created. Also snapshot the private document volume and retain both keys separately.');
  return destination;
 } catch(error) {
  abort.abort();child?.kill();await Promise.allSettled(jobs);
  if(checksumPublished&&!archivePublished)await removeOwnedLink(checksum,path.join(staging,'archive.sha256'));
  // Never unlink destination: it may be an older backup or another writer's file.
  throw error;
 } finally {
  if(config)await fsp.rm(config.dir,{recursive:true,force:true});
  if(staging)await fsp.rm(staging,{recursive:true,force:true});
 }
}
async function restore(source,target){if(process.env.DB_DRIVER==='postgres')throw new Error('This restore command is MySQL-only. PostgreSQL restoration requires a separate recovery database and pg_restore.');if(!/^[A-Za-z0-9_]+_restore_test$/.test(target))throw new Error('Restore is restricted to a new database ending in _restore_test');const db=require('../config/db');const [[exists]]=await db.query('SELECT SCHEMA_NAME FROM information_schema.schemata WHERE SCHEMA_NAME=?',[target]);if(exists)throw new Error('Restore target already exists; never overwrite it');const input=await fsp.readFile(source),expected=(await fsp.readFile(source+'.sha256','utf8')).trim();if(crypto.createHash('sha256').update(input).digest('hex')!==expected)throw new Error('Backup checksum mismatch');const decipher=crypto.createDecipheriv('aes-256-gcm',key(),input.subarray(0,12));decipher.setAuthTag(input.subarray(-16));const sql=zlib.gunzipSync(Buffer.concat([decipher.update(input.subarray(12,-16)),decipher.final()]));await db.query('CREATE DATABASE `'+target+'` CHARACTER SET utf8mb4');const config=await defaultsFile();try{const child=spawn(process.env.MYSQL_BINARY||'mysql',[`--defaults-extra-file=${config.file}`,target],{stdio:['pipe','ignore','pipe']});child.stderr.resume();const exited=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve():reject(new Error('Restore failed; retain target for diagnosis')));});child.stdin.end(sql);await exited;console.log('Backup restored to isolated recovery database. Validate rows, permissions and document snapshots before any cutover.');}finally{await fsp.rm(config.dir,{recursive:true,force:true});}}
if(require.main===module){const mode=process.argv[2],file=process.argv[3];Promise.resolve().then(()=>{if(!file)throw new Error('Specify an absolute backup path');if(mode==='create')return backup(file);if(mode==='restore-test')return restore(file,process.argv[4]);throw new Error('Use create PATH or restore-test PATH NEW_NAME_restore_test');}).catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>require('../config/db').end());}
module.exports={backup,restore};
