import fs from 'node:fs';
const all=JSON.parse(fs.readFileSync('/tmp/r10u-npm-audit.json','utf8'));
const prod=JSON.parse(fs.readFileSync('/tmp/r10u-npm-audit-production.json','utf8'));
if(!all.vulnerabilities||!prod.vulnerabilities)throw Error('npm audit data unavailable');
const meta=JSON.parse(fs.readFileSync('/tmp/r10u-worker/bundle-meta.json','utf8'));
const inputs=Object.keys(meta.inputs||{});
const report=Object.entries(all.vulnerabilities).map(([name,v])=>({name,severity:v.severity,direct:v.isDirect,
 productionDependency:!!prod.vulnerabilities[name],workerBundleInput:inputs.some(p=>p.includes('/node_modules/'+name+'/')||p.startsWith('node_modules/'+name+'/')),
 range:v.range,via:v.via.map(a=>typeof a==='string'?a:{title:a.title,url:a.url,severity:a.severity}),fixAvailable:v.fixAvailable}));
console.log('R10U_DEPENDENCY_AUDIT '+JSON.stringify({all:all.metadata.vulnerabilities,production:prod.metadata.vulnerabilities,workerInputs:inputs.length,report}));
fs.writeFileSync('/tmp/r10u-dependency-summary.json',JSON.stringify(report,null,2));
