function valid(...v){if(v.some(x=>!/^\w+$/.test(x)))throw Error('Invalid test trigger identifier');}
async function failureTrigger(db,name,event,table){valid(name,event,table);if(db.dialect==='postgres'){
 await db.query(`CREATE FUNCTION ${name}_fn() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated rollback fixture'; END $$`);
 await db.query(`CREATE TRIGGER ${name} BEFORE ${event} ON ${table} FOR EACH ROW EXECUTE FUNCTION ${name}_fn()`);
}else await db.query(`CREATE TRIGGER ${name} BEFORE ${event} ON ${table} FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='isolated rollback fixture'`);}
async function removeFailureTrigger(db,name,table){valid(name,table);await db.query(`DROP TRIGGER ${name}`+(db.dialect==='postgres'?` ON ${table}`:''));if(db.dialect==='postgres')await db.query(`DROP FUNCTION ${name}_fn()`);}
module.exports={failureTrigger,removeFailureTrigger};
