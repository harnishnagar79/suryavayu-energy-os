// Employee work entries: site visits, work notes, bookings, customers, payments and petrol.
// Employees see and add only their own entries. The boss sees every employee's entries.
const express=require('express'),router=express.Router(),db=require('../config/db');
const {requireStaff}=require('../middleware/auth');
const {businessToday,validDate}=require('../middleware/validation');
const {phoneNumber}=require('../services/otp');
const {safeError}=require('../services/logger');
const TYPES=['site_visit','work_note','booking','customer','payment','petrol'];
function fail(message,status=400){const e=new Error(message);e.status=status;throw e;}
function text(value,name,max,required=false){if(value===undefined||value===null)value='';if(typeof value!=='string')fail('Enter '+name);const out=value.trim();if(out.length>max||(required&&!out)||/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(out))fail('Enter a valid '+name);return out;}
function optionalAmount(value,name,required=false){if(value===undefined||value===null||value===''){if(required)fail('Enter '+name);return null;}if(typeof value==='boolean'||!['string','number'].includes(typeof value)||!Number.isFinite(Number(value)))fail('Enter a valid '+name);const n=Number(value);if(n<=0||n>1000000000)fail('Enter a valid '+name);return Math.round(n*100)/100;}
function optionalDistance(value){if(value===undefined||value===null||value==='')return null;if(typeof value==='boolean'||!['string','number'].includes(typeof value)||!Number.isFinite(Number(value)))fail('Enter a valid distance');const n=Number(value);if(n<0||n>1000000)fail('Enter a valid distance');return Math.round(n*100)/100;}
async function employee(user,c=db){const [[e]]=await c.query('SELECT id,name,designation FROM employees WHERE user_id=? AND active=1 LIMIT 1',[user.id]);return e||null;}
function respond(res,error,label){safeError(label,error);return res.status(error.status||500).json({error:error.status?error.message:'Unable to complete work entry request'});}
router.get('/',requireStaff,async(req,res)=>{
 try{
  const user=req.session.user,params=[],where=[];
  if(user.role==='boss'){
   if(req.query.emp_id!==undefined&&req.query.emp_id!==''){
    const id=Number(req.query.emp_id);if(!Number.isInteger(id)||id<1)fail('Invalid employee');
    where.push('w.emp_id=?');params.push(id);
   }
  }else{
   const emp=await employee(user);if(!emp)return res.json({success:true,entries:[]});
   where.push('w.emp_id=?');params.push(emp.id);
  }
  if(req.query.entry_type!==undefined&&req.query.entry_type!==''){
   if(!TYPES.includes(req.query.entry_type))fail('Invalid work type');
   where.push('w.entry_type=?');params.push(req.query.entry_type);
  }
  const [entries]=await db.query('SELECT w.*,e.name employee_name,e.phone employee_phone,e.designation employee_designation FROM employee_work_entries w JOIN employees e ON e.id=w.emp_id'+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY w.work_date DESC,w.id DESC LIMIT 500',params);
  let employees=undefined;
  if(user.role==='boss'){const [rows]=await db.query('SELECT id,name,phone,designation,active FROM employees ORDER BY active DESC,name');employees=rows;}
  res.json({success:true,entries,employees});
 }catch(error){respond(res,error,'work_list');}
});
router.post('/',requireStaff,async(req,res)=>{
 try{
  const user=req.session.user,body=req.body||{};
  const entryType=body.entry_type;
  if(!TYPES.includes(entryType))fail('Choose a valid work type');
  let emp;
  if(user.role==='boss'){
   const empId=Number(body.emp_id);if(!Number.isInteger(empId)||empId<1)fail('Choose an employee');
   const [[row]]=await db.query('SELECT id,name,designation FROM employees WHERE id=? AND active=1 LIMIT 1',[empId]);
   if(!row)fail('Choose an active employee');
   emp=row;
  }else{
   emp=await employee(user);if(!emp)fail('Active employee account required',403);
  }
  const workDate=body.work_date===undefined||body.work_date===''?businessToday():body.work_date;
  if(!validDate(workDate))fail('Choose a valid work date');
  const title=text(body.title,'title',200,true);
  const customerName=text(body.customer_name,'customer name',150,false);
  const customerPhoneInput=text(body.customer_phone,'customer phone',20,false);
  const customerPhone=customerPhoneInput?phoneNumber(customerPhoneInput):null;
  if(customerPhoneInput&&!customerPhone)fail('Enter a valid 10-digit customer mobile number');
  const description=text(body.description,'details',5000,false);
  const amount=optionalAmount(body.amount,'amount',['payment','petrol'].includes(entryType));
  const distanceKm=optionalDistance(body.distance_km);
  if(['booking','customer','payment'].includes(entryType)&&!customerName)fail('Enter the customer name');
  if(entryType==='petrol'&&distanceKm===null&&!description)fail('Enter petrol amount details or distance');
  const [result]=await db.query('INSERT INTO employee_work_entries(emp_id,user_id,entry_type,title,customer_name,customer_phone,description,amount,distance_km,work_date) VALUES(?,?,?,?,?,?,?,?,?,?)',[emp.id,user.id,entryType,title,customerName||null,customerPhone||null,description,amount,distanceKm,workDate]);
  res.json({success:true,id:result.insertId,message:'Work entry saved'});
 }catch(error){respond(res,error,'work_create');}
});
module.exports=router;
