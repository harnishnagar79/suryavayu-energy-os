const {test,after}=require('node:test'),assert=require('node:assert/strict');
process.env.NODE_ENV='test';process.env.DB_DRIVER='postgres';process.env.SV_PGLITE_TEST='1';process.env.DB_NAME='adapter_isolated_test';
const db=require('../config/db');after(()=>db.end());
test('PG-01: placeholder binding preserves quoted strings, comments and dollar literals',()=>{
 assert.equal(db.placeholders("SELECT '?' as a, ? as b, $$?$$ as c /* ? */ -- ?\n",[1]),"SELECT '?' as a, $1 as b, $$?$$ as c /* ? */ -- ?\n");
 assert.equal(db.placeholders("SELECT 'O''Neil ?' as a, ? as b",[1]),"SELECT 'O''Neil ?' as a, $1 as b");
 assert.throws(()=>db.placeholders('SELECT ?',[1,2]),/parameter count/);
});
test('PG-02: PostgreSQL insertion and duplicate errors preserve existing API contract',async()=>{
 const [r]=await db.query("INSERT INTO users(name,phone) VALUES(?,?)",["O'Neil",'9111111111']);assert.ok(Number.isInteger(r.insertId));assert.equal(r.affectedRows,1);
 await assert.rejects(()=>db.query('INSERT INTO users(name,phone) VALUES(?,?)',['Duplicate','9111111111']),{code:'ER_DUP_ENTRY'});
 const [[u]]=await db.query('SELECT name FROM users WHERE id=?',[r.insertId]);assert.equal(u.name,"O'Neil");
});
test('PG-03: migrations are idempotent and reject changed checksums without altering history',async()=>{
 const {migrate}=require('../scripts/migrate');await migrate();await migrate();
 const [[before]]=await db.query('SELECT name,checksum FROM schema_migrations LIMIT 1');
 await db.query('UPDATE schema_migrations SET checksum=? WHERE name=?',['0'.repeat(64),before.name]);
 await assert.rejects(migrate,/checksum mismatch/);
 await db.query('UPDATE schema_migrations SET checksum=? WHERE name=?',[before.checksum,before.name]);await migrate();
});
test('PG-04: MySQL backup commands refuse PostgreSQL before touching files',async()=>{
 const {backup,restore}=require('../scripts/backup');await assert.rejects(()=>backup('/not-used'),/MySQL only/);await assert.rejects(()=>restore('/not-used','not_used_restore_test'),/MySQL-only/);
});
