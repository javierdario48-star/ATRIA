// Reuse the accepted clinical/authority matrix only while every changed
// production owner is in this final presentation/journal maintenance scope.
// Any other production change fails closed to the original complete gates.
import {execFileSync} from 'node:child_process';
const accepted='bfeb0bc33cdeda064fb893b32236382b59b1a3b7';
const allowed=new Set(['cloudflare/room-store.js','cloudflare/room-projection.js','cloudflare/room-store-efficiency.test.js',
 'src/v5/ui/presentation-properties.js','src/v5/ui/patient-actions.js','src/v5/ui/diagnostic-impression.js',
 'src/v5/ui/clinical-hint-presenter.js','src/v5/ui/bedside-guidance.js']);
let focused=false;
let propagation=false;
try{
 const changed=execFileSync('git',['diff','--name-only',accepted,'HEAD','--','src','api','cloudflare','supabase','scripts','wrangler.jsonc','package.json','package-lock.json','vercel.json'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
 focused=process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'&&changed.length>0&&changed.every(file=>allowed.has(file));
}catch{/* A missing accepted revision must never skip a full gate. */}
// The approved clinical engine/content remain byte-identical to 5cb0463.
// This separate, explicit transport scope has a directed 2/4-player browser
// gate and actual workerd recovery; it does not reuse graphical acceptance.
try{
 const transportOwners=new Set(['cloudflare/guard-room.js','cloudflare/room-projection.js','cloudflare/room-store-efficiency.test.js','wrangler.jsonc',
  'api/_accounts.js','api/_core.js','cloudflare/worker.js','cloudflare/social-room.js','cloudflare/lobby-socket.js','cloudflare/guard-presence.js','cloudflare/cache.js','cloudflare/adapter.test.js',
  'src/v5/core/lobby-presence.js','src/v5/server/account-gateway.js','src/v5/server/social-bridge.js','src/v5/server/social-bridge.test.js',
  'src/v5/social/lobby-socket-client.js','src/v5/social/lobby-socket-client.test.js',
  'src/v5/social/cooperative-lifecycle.js','src/v5/social/cooperative-lifecycle.test.js',
  'src/v5/core/room-conversation.js',
  'src/v5/app/application.js','src/v5/app/world.js','src/v5/app/world.test.js','src/v5/core/guard-protocol.js','src/v5/core/guard-protocol.test.js','src/v5/engine/trajectory.js','src/v5/engine/ward-acoustics.js',
  'src/v5/server/guard-publication.js','src/v5/server/guard-publication.test.js','src/v5/server/guard-speech.js','src/v5/server/guard-speech.test.js',
  'src/v5/server/resident-guard-authority.js','src/v5/server/resident-guard-authority.test.js',
  'src/v5/social/cooperative-link.js','src/v5/social/cooperative-link.test.js','src/v5/social/durable-cooperative-replica.js',
  'src/v5/social/room-membership-store.js','src/v5/social/room-socket-transport.js','src/v5/social/room-socket-transport.test.js',
  'src/v5/social/room-speech-outbox.js','src/v5/social/room-speech-outbox.test.js','src/v5/ui/spatial-ward-speech.js']);
 const changed=execFileSync('git',['diff','--name-only','5cb046300a5e9b212e636ae39b1f75c955aee01d','HEAD','--','src','api','cloudflare','supabase','scripts','wrangler.jsonc','package.json','package-lock.json','vercel.json'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
 propagation=process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'&&changed.length>0&&changed.every(file=>transportOwners.has(file));
 if(propagation)focused=true;
}catch{/* Missing baseline falls back to complete gates. */}
console.log('focused='+focused);
console.log('propagation='+propagation);
