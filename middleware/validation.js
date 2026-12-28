function validDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value;}
function businessToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
const numeric={salary:[0,100000000],electricity_bill:[0,100000000],capacity_kw:[0.01,999.99],expected_daily_kwh:[0.01,999999],production_kwh:[0,999999],consumption_kwh:[0,999999],sanctioned_load_kw:[0.01,999.99],proposed_kw:[0.01,999.99],approved_subsidy:[0,10000000],thresholdPct:[1,100],windowDays:[1,90],emp_id:[1,2147483647],employee_id:[1,2147483647],customer_id:[1,2147483647],amount:[0,1000000000],distance_km:[0,1000000]};
const textLimits={name:100,full_name:100,phone:20,email:150,consumer_no:50,application_no:50,discom:100,category:50,designation:100,department:100,city:100,state:100,title:200,description:5000,notes:5000,review_notes:5000,address:5000,property_type:50,solar_requirement:100,service:100,type:100,emp_name:100,label:100,device_id:50,device_name:100,device_token:200,token:200,pincode:10,identifier:150,entry_type:30,customer_name:150,customer_phone:20,work_date:10,signupToken:100};
function validateFields(req,res,next){
 const publicLeadPost = req.method === 'POST' && /^\/api\/leads\/?$/.test(String(req.originalUrl || '').split('?')[0]);
 for(const [key,value] of Object.entries(req.body||{})) {
  if(value===null||value==='')continue;
  // Let routes/leads.js return its own field errors for public lead strings (including over-limit values).
  const leadStringField = publicLeadPost && typeof value === 'string' && ['name','phone','email'].includes(key);
  if(textLimits[key] && !leadStringField && (typeof value!=='string'||value.length>textLimits[key]))return res.status(400).json({error:'Invalid '+key,fields:{[key]:'Invalid format or length'}});
  if(numeric[key]){const n=Number(value);if((typeof value!=='number'&&typeof value!=='string')||!Number.isFinite(n)||n<numeric[key][0]||n>numeric[key][1]||(['windowDays','salary','emp_id','employee_id','customer_id'].includes(key)&&!Number.isInteger(n)))return res.status(400).json({error:'Invalid '+key});}
  if(['visit_date','preferred_date','due_date','reading_date','install_date','work_date'].includes(key)&&!validDate(value))return res.status(400).json({error:'Invalid '+key});
 }
 if(req.body?.active!==undefined && typeof req.body.active!=='boolean')return res.status(400).json({error:'active must be true or false'});
 next();
}
module.exports={validDate,businessToday,validateFields};
