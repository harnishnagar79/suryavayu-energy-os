const session=require('express-session');
class PostgresSessionStore extends session.Store {
 constructor(db,expiration){super();this.db=db;this.expiration=expiration;this.timer=setInterval(()=>this.db.query('DELETE FROM sessions WHERE expires<=?',[Math.floor(Date.now()/1000)]).catch(e=>this.emit('error',e)),900000);this.timer.unref();}
 async onReady(){await this.db.query('SELECT session_id FROM sessions LIMIT 0');}
 expires(s){return Math.floor((s.cookie?.expires?new Date(s.cookie.expires).getTime():Date.now()+this.expiration)/1000);}
 get(sid,cb){this.db.query('SELECT data FROM sessions WHERE session_id=? AND expires>?',[sid,Math.floor(Date.now()/1000)]).then(([rows])=>{let value;try{value=rows.length?JSON.parse(rows[0].data):null;}catch(e){return cb(e);}cb(null,value);},cb);}
 set(sid,s,cb=()=>{}){let value;try{value=JSON.stringify(s);}catch(e){return cb(e);}this.db.query('INSERT INTO sessions(session_id,expires,data) VALUES(?,?,?) ON CONFLICT(session_id) DO UPDATE SET expires=EXCLUDED.expires,data=EXCLUDED.data',[sid,this.expires(s),value]).then(()=>cb(),cb);}
 touch(sid,s,cb=()=>{}){this.db.query('UPDATE sessions SET expires=? WHERE session_id=?',[this.expires(s),sid]).then(()=>cb(),cb);}
 destroy(sid,cb=()=>{}){this.db.query('DELETE FROM sessions WHERE session_id=?',[sid]).then(()=>cb(),cb);}
 async close(){clearInterval(this.timer);}
}
module.exports=PostgresSessionStore;
