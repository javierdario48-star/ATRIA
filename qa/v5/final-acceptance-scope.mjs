// Reuse the accepted clinical/authority matrix only while every changed
// production owner is in this final presentation/journal maintenance scope.
// Any other production change fails closed to the original complete gates.
import {execFileSync} from 'node:child_process';
const accepted='bfeb0bc33cdeda064fb893b32236382b59b1a3b7';
const allowed=new Set(['cloudflare/room-store.js','cloudflare/room-projection.js','cloudflare/room-store-efficiency.test.js',
 'src/v5/ui/presentation-properties.js','src/v5/ui/patient-actions.js','src/v5/ui/diagnostic-impression.js',
 'src/v5/ui/clinical-hint-presenter.js','src/v5/ui/bedside-guidance.js']);
let focused=false;
try{
 const changed=execFileSync('git',['diff','--name-only',accepted,'HEAD','--','src','api','cloudflare','supabase','scripts','wrangler.jsonc','package.json','package-lock.json','vercel.json'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
 focused=process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'&&changed.length>0&&changed.every(file=>allowed.has(file));
}catch{/* A missing accepted revision must never skip a full gate. */}
console.log('focused='+focused);
