const express=require('express'),bcrypt=require('bcryptjs'),crypto=require('crypto');
const router=express.Router(),db=require('../config/db');
const {requireBoss,requireStaff}=require('../middleware/auth');
const {phoneNumber,validPassword,PASSWORD_MESSAGE}=require('../services/otp');
const {safeError}=require('../services/logger');
const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Staff-safe directory: names and work roles only. No phone, email, salary or payroll data.
router.get('/directory',requireStaff,async(req,res)=>{
  try{
    const [employees]=await db.query('SELECT id,name,designation,department,city,active FROM employees ORDER BY name');
    res.json({success:true,employees});
  }catch(error){safeError('employees_directory',error);res.status(500).json({error:'Failed to load staff directory'});}
});

router.use(requireBoss);

router.get('/',async(req,res)=>{try{const [employees]=await db.query('SELECT id,user_id,name,phone,email,department,designation,city,salary,sal_paid,active,must_change_password,created_at FROM employees ORDER BY created_at DESC');res.json({success:true,employees});}catch(error){safeError('employees_list',error);res.status(500).json({error:'Failed to load employees'});}});

// ── Staff access requests (self sign-up waiting for boss approval) ──
router.get('/requests',async(req,res)=>{
  try{
    const [requests]=await db.query("SELECT id,name,phone,email,city,requested_designation,status,created_at FROM staff_access_requests WHERE status='pending' ORDER BY created_at,id");
    res.json({success:true,requests,pendingCount:requests.length});
  }catch(error){safeError('staff_requests_list',error);res.status(500).json({error:'Failed to load staff access requests'});}
});

router.put('/requests/:id/approve',async(req,res)=>{
  const body=req.body||{};
  const role=body.role===undefined||body.role===''?'employee':body.role;
  if(!['employee','boss'].includes(role))return res.status(400).json({error:'Choose employee or boss role'});
  const platform=require('../services/platform');
  const requestedWorkRole=body.work_role===undefined||body.work_role===''?null:body.work_role;
  if(requestedWorkRole&&!platform.ROLES.some(r=>r.key===requestedWorkRole))return res.status(400).json({error:'Choose a valid employee work role'});
  const text=(value,max)=>{if(value===undefined||value===null||value==='')return null;if(typeof value!=='string'||value.length>max)return false;return value.trim()||null;};
  const designationInput=text(body.designation,100),department=text(body.department,100),cityInput=text(body.city,50),notes=text(body.review_notes,500);
  if(designationInput===false||department===false||cityInput===false||notes===false)return res.status(400).json({error:'Review details are too long or invalid'});
  const salary=body.salary===undefined||body.salary===null||body.salary===''?0:Number(body.salary);
  if(!Number.isFinite(salary)||salary<0||salary>100000000)return res.status(400).json({error:'Enter a valid monthly salary'});
  try{
    const outcome=await db.transaction(async c=>{
      const [[request]]=await c.query('SELECT * FROM staff_access_requests WHERE id=? FOR UPDATE',[req.params.id]);
      if(!request)return {status:404,error:'Staff access request not found'};
      if(request.status==='approved')return {status:409,error:'This request was already approved'};
      if(request.status==='rejected')return {status:409,error:'This request was rejected. Ask the person to request access again.'};
      const [[existingUser]]=await c.query('SELECT id FROM users WHERE phone=? LIMIT 1',[request.phone]);
      if(existingUser)return {status:409,error:'An account with this mobile number already exists'};
      const designation=designationInput||request.requested_designation||'Field Engineer';
      const city=cityInput||request.city||'Ahmedabad';
      const [createdUser]=await c.query('INSERT INTO users(name,phone,email,role,password,auth_version) VALUES(?,?,?,?,?,1)',[request.name,request.phone,request.email||null,role,request.password_hash]);
      if(role==='employee'){
        const workRole=requestedWorkRole||platform.roleFromDesignation(designation);
        await c.query('INSERT INTO employees(user_id,name,phone,email,department,designation,city,salary,active,must_change_password,work_role) VALUES(?,?,?,?,?,?,?,?,1,0,?)',[createdUser.insertId,request.name,request.phone,request.email||null,department||null,designation,city,salary,workRole]);
      }
      await c.query("UPDATE staff_access_requests SET status='approved',decided_role=?,designation=?,department=?,assigned_city=?,reviewed_by=?,reviewed_at=NOW(),review_notes=? WHERE id=?",[role,designation,department,city,req.session.user.id,notes,request.id]);
      return {status:200,userId:createdUser.insertId,role,designation};
    });
    if(outcome.status!==200)return res.status(outcome.status).json({error:outcome.error});
    res.json({success:true,message:role==='boss'?'Staff approved as boss. They can sign in now.':'Staff approved as employee. They can sign in now.',role:outcome.role,designation:outcome.designation});
  }catch(error){
    safeError('staff_request_approve',error);
    res.status(error.code==='ER_DUP_ENTRY'?409:500).json({error:error.code==='ER_DUP_ENTRY'?'An account with this mobile number already exists':'Failed to approve staff request'});
  }
});

router.put('/requests/:id/reject',async(req,res)=>{
  const notes=req.body?.review_notes===undefined||req.body.review_notes===null||req.body.review_notes===''?null:req.body.review_notes;
  if(notes!==null&&(typeof notes!=='string'||notes.length>500))return res.status(400).json({error:'Review notes are too long'});
  try{
    const outcome=await db.transaction(async c=>{
      const [[request]]=await c.query('SELECT * FROM staff_access_requests WHERE id=? FOR UPDATE',[req.params.id]);
      if(!request)return {status:404,error:'Staff access request not found'};
      if(request.status!=='pending')return {status:409,error:'This request was already reviewed'};
      await c.query("UPDATE staff_access_requests SET status='rejected',reviewed_by=?,reviewed_at=NOW(),review_notes=? WHERE id=?",[req.session.user.id,notes===null?null:notes.trim(),request.id]);
      return {status:200};
    });
    if(outcome.status!==200)return res.status(outcome.status).json({error:outcome.error});
    res.json({success:true,message:'Staff access request rejected'});
  }catch(error){safeError('staff_request_reject',error);res.status(500).json({error:'Failed to reject staff request'});}
});

router.post('/',async(req,res)=>{
 const {name,email,designation,department,city,salary,password}=req.body,phone=phoneNumber(req.body.phone);
 if(!name?.trim()||!phone|| (email&&!EMAIL_RE.test(email)))return res.status(400).json({error:'Valid name, mobile number and email are required'});
 if(password&&!validPassword(password))return res.status(400).json({error:PASSWORD_MESSAGE});
 try{const initialPassword=password||crypto.randomBytes(18).toString('base64url'),hash=await bcrypt.hash(initialPassword,12);
 const platform=require('../services/platform');const workRole=req.body.work_role&&platform.ROLES.some(r=>r.key===req.body.work_role)?req.body.work_role:(designation?platform.roleFromDesignation(designation):'legacy');
 const id=await db.transaction(async c=>{const [user]=await c.query("INSERT INTO users(name,phone,role,password) VALUES(?,?,'employee',?)",[name.trim(),phone,hash]);const [employee]=await c.query('INSERT INTO employees(user_id,name,phone,email,department,designation,city,salary,active,must_change_password,work_role) VALUES(?,?,?,?,?,?,?,?,1,1,?)',[user.insertId,name.trim(),phone,email||null,department||null,designation||'Field Engineer',city||'Ahmedabad',salary||0,workRole]);return employee.insertId;});
 res.json({success:true,empId:id,message:'Employee added. Share the temporary password securely.',initialPassword});
 }catch(error){safeError('employee_create',error);res.status(error.code==='ER_DUP_ENTRY'?409:500).json({error:error.code==='ER_DUP_ENTRY'?'An account with this mobile number already exists':'Failed to add employee'});}
});
router.put('/:id',async(req,res)=>{
 let {name,email,designation,department,city,salary}=req.body||{};
 if(name!==undefined){if(typeof name!=='string'||name.trim().length<2||name.trim().length>100||/[<>]/.test(name))return res.status(400).json({error:'Enter a valid name up to 100 characters'});name=name.trim();}
 if(email!==undefined&&email!==null&&email!==''&&(typeof email!=='string'||!EMAIL_RE.test(email.trim())||email.length>150))return res.status(400).json({error:'Enter a valid email address'});
 if(email==='')email=null;
 try{const found=await db.transaction(async c=>{const [[emp]]=await c.query('SELECT * FROM employees WHERE id=? FOR UPDATE',[req.params.id]);if(!emp)return false;await c.query('UPDATE employees SET name=?,email=?,designation=?,department=?,city=?,salary=? WHERE id=?',[name||emp.name,email??emp.email,designation||emp.designation,department??emp.department,city||emp.city,salary??emp.salary,emp.id]);if(name&&emp.user_id)await c.query('UPDATE users SET name=? WHERE id=?',[name,emp.user_id]);return true;});if(!found)return res.status(404).json({error:'Employee not found'});res.json({success:true,message:'Employee updated'});}catch(error){safeError('employee_update',error);res.status(error.code==='ER_DUP_ENTRY'?409:500).json({error:error.code==='ER_DUP_ENTRY'?'This email is already used by another account':'Failed to update employee'});}
});
async function setActive(req,res,active){try{const found=await db.transaction(async c=>{const [[emp]]=await c.query('SELECT user_id FROM employees WHERE id=? FOR UPDATE',[req.params.id]);if(!emp)return false;await c.query('UPDATE employees SET active=? WHERE id=?',[active,req.params.id]);if(emp.user_id)await c.query('UPDATE users SET auth_version=auth_version+1 WHERE id=?',[emp.user_id]);return true;});if(!found)return res.status(404).json({error:'Employee not found'});res.json({success:true,message:active?'Employee activated':'Employee deactivated; history preserved'});}catch(error){safeError('employee_activation',error);res.status(500).json({error:'Failed to update employee'});}}
router.put('/:id/active',(req,res)=>{if(typeof req.body.active!=='boolean')return res.status(400).json({error:'active must be true or false'});return setActive(req,res,req.body.active);});
router.delete('/:id',(req,res)=>setActive(req,res,false));
router.put('/:id/reset-password',async(req,res)=>{
  try{
    let newPassword = (req.body.password || req.body.newPassword || '').trim();
    if(newPassword){
      if(!validPassword(newPassword))return res.status(400).json({error:PASSWORD_MESSAGE});
    } else {
      newPassword = crypto.randomBytes(8).toString('hex');
    }
    const hash = await bcrypt.hash(newPassword,12);
    const mustChange = req.body.must_change_password ? 1 : 0;
    const found = await db.transaction(async c=>{
      const [[emp]] = await c.query('SELECT user_id,name,phone FROM employees WHERE id=? FOR UPDATE',[req.params.id]);
      if(!emp?.user_id) return false;
      await c.query('UPDATE users SET password=?,auth_version=auth_version+1 WHERE id=?',[hash,emp.user_id]);
      await c.query('UPDATE employees SET must_change_password=? WHERE id=?',[mustChange,req.params.id]);
      return true;
    });
    if(!found) return res.status(404).json({error:'Employee account not found'});
    res.json({success:true,message:'Password set successfully. Share it with the employee.',newPassword,password:newPassword});
  }catch(error){
    safeError('employee_reset',error);
    res.status(500).json({error:'Failed to set password'});
  }
});
router.put('/:id/salary',async(req,res)=>{try{const [r]=await db.query('UPDATE employees SET sal_paid=1 WHERE id=?',[req.params.id]);if(!r.affectedRows)return res.status(404).json({error:'Employee not found'});res.json({success:true,message:'Salary marked as paid'});}catch(error){safeError('employee_salary',error);res.status(500).json({error:'Failed to update salary'});}});
module.exports=router;
