// Replacement for the old unguarded direct-SQL script: read-only real-HTTP checks.
if(process.env.AUDIT_ISOLATED_DB!=='yes'||!process.env.DB_NAME?.endsWith('_test'))throw Error('Refusing non-isolated test target');
const target=new URL(process.env.AUDIT_HTTP_BASE||'http://127.0.0.1:3308');
if(!['127.0.0.1','localhost'].includes(target.hostname)||target.protocol!=='http:')throw Error('Use a local disposable HTTP test server');
if(!process.env.AUDIT_HTTP_SESSION)throw Error('Run through the guarded Phase3 audit launcher; no production session input');
(async()=>{for(const path of ['/api/health','/api/auth/me','/api/users/profiles','/api/crm/pipeline']){const r=await fetch(new URL(path,target),{headers:{Cookie:process.env.AUDIT_HTTP_SESSION,'X-Forwarded-For':'10.255.255.1'},signal:AbortSignal.timeout(5000)});const body=await r.json();if(r.status!==200||path.endsWith('/me')&&body.user?.role!=='boss')throw Error('HTTP acceptance failed');console.log('PASS '+path);}console.log('PASS read-only HTTP verification; no direct SQL mutation');})().catch(()=>{console.error('Verification failed; inspect isolated API evidence');process.exitCode=1;});
