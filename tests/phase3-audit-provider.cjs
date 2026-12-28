const realFetch=global.fetch;
global.fetch=async(url,options)=>{
 if(String(url).startsWith('https://api.twilio.com')){const p=new URLSearchParams(options.body);process.send?.({type:'otp',phone:p.get('To'),body:p.get('Body')});return new Response('{}',{status:201});}
 if(String(url).startsWith('https://api.resend.com'))return new Response('{}',{status:200});
 return realFetch(url,options);
};
process.on('message',m=>{if(m==='auditMetrics')process.send?.({type:'metrics',cpu:process.cpuUsage(),memory:process.memoryUsage()});});
