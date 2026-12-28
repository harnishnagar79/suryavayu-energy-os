const db=require('../config/db');
async function canAccessCustomer(user,customerId,connection=db) {
 if(user.role==='boss')return true;
 if(user.role==='customer')return Number(customerId)===user.id;
 if(user.role!=='employee')return false;
 const [[row]]=await connection.query("SELECT a.id FROM customer_engineer_assignments a JOIN employees e ON e.id=a.employee_id WHERE e.user_id=? AND e.active=1 AND a.customer_id=? AND a.status='active' LIMIT 1",[user.id,customerId]);
 return !!row;
}
async function activeEmployee(id,connection=db){const [[row]]=await connection.query('SELECT * FROM employees WHERE id=? AND active=1',[id]);return row||null;}
async function customer(id,connection=db){const [[row]]=await connection.query("SELECT id,name,phone FROM users WHERE id=? AND role='customer'",[id]);return row||null;}
module.exports={canAccessCustomer,activeEmployee,customer};
