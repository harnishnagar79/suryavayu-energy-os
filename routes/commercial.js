// Installation-local, read-only metadata. Internal B2B operations are deliberately not mounted here.
const router=require('express').Router(),db=require('../config/db');
const {requireBoss}=require('../middleware/auth');
const {businessToday}=require('../middleware/validation');
router.get('/installation',requireBoss,async(req,res)=>{try{const [[company]]=await db.query('SELECT * FROM installation_company WHERE id=1');const [licenses]=await db.query('SELECT * FROM software_licenses WHERE company_id=1 ORDER BY updated_at DESC');const [agreements]=await db.query('SELECT * FROM maintenance_agreements WHERE company_id=1 ORDER BY starts_on DESC');res.json({success:true,company:company||null,version:require('../package.json').version,licenses:licenses.map(license=>({...license,effective_status:license.expires_on&&license.expires_on<businessToday()?'expired':license.license_status})),agreements,enforcement:'advisory; company records and workflows remain available'});}catch(error){require('../services/logger').safeError('license_metadata',error);res.status(500).json({error:'Unable to read installation information'});}});
module.exports=router;
