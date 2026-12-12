// Fixed UTC windows; global admission is durable and atomic within one object.
// Counts accepted calls, not Cloudflare account-wide consumption or SQL row writes.
export const DEFAULT_LIMITS=Object.freeze({daily:12000,perMinute:1000,sessionMinute:360,loginDaily:300,loginMinute:20});
export function createBudget(storage,limits=DEFAULT_LIMITS,now=Date.now){
  const sql=storage.sql;
  sql.exec('CREATE TABLE IF NOT EXISTS beta_budget (key TEXT PRIMARY KEY, bucket INTEGER NOT NULL, count INTEGER NOT NULL)');
  let lastSweep=-1;
  function take(kind,id){
    const minute=Math.floor(now()/60000),day=Math.floor(minute/1440);
    const buckets=kind==='login'
      ?[['login-day',day,limits.loginDaily],['login-minute',minute,limits.loginMinute]]
      :[['api-day',day,limits.daily],['api-minute',minute,limits.perMinute],['s:'+id,minute,limits.sessionMinute]];
    return storage.transactionSync(()=>{
      if(lastSweep!==minute){
        sql.exec("DELETE FROM beta_budget WHERE key LIKE 's:%' AND bucket < ?",minute-1);
        lastSweep=minute;
      }
      const counts=buckets.map(([key,bucket])=>{
        const row=Array.from(sql.exec('SELECT bucket,count FROM beta_budget WHERE key=?',key))[0];
        return row?.bucket===bucket?row.count:0;
      });
      const blocked=buckets.findIndex((b,i)=>counts[i]>=b[2]);
      if(blocked>=0)return {allowed:false,retryAfter:buckets[blocked][0].endsWith('-day')?Math.max(1,86400-Math.floor(now()/1000)%86400):Math.max(1,60-Math.floor(now()/1000)%60)};
      buckets.forEach(([key,bucket],i)=>sql.exec('INSERT INTO beta_budget(key,bucket,count) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET bucket=excluded.bucket,count=excluded.count',key,bucket,counts[i]+1));
      return {allowed:true};
    });
  }
  return Object.freeze({take});
}
export function limitedResponse(retryAfter){
  return new Response(JSON.stringify({error:'Límite preventivo de la beta alcanzado. Intenta más tarde.',code:'beta-rate-limit'}),{status:429,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Retry-After':String(retryAfter),'X-Content-Type-Options':'nosniff'}});
}
