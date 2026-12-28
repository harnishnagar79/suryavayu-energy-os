require('./environment');
const mysql = require('mysql2');
const fs = require('fs');
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
  waitForConnections: true, connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 20),
  queueLimit: Number(process.env.DB_QUEUE_LIMIT || 2000), connectTimeout: 10000, charset: 'utf8mb4', timezone: '+05:30', dateStrings: true,
  ...(process.env.DB_SSL === 'true' ? {ssl: {rejectUnauthorized: true, ...(process.env.DB_SSL_CA_FILE ? {ca: fs.readFileSync(process.env.DB_SSL_CA_FILE)} : {})}} : {})
});
pool.on('connection',connection=>connection.query("SET time_zone='+05:30'"));
const db = pool.promise();
db.transaction = async function(work) {
  const connection = await db.getConnection();
  try { await connection.beginTransaction(); const result = await work(connection); await connection.commit(); return result; }
  catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
};
module.exports = db;
