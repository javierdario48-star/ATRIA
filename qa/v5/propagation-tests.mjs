import {execFileSync} from 'node:child_process';
// Changed owners and their contracts only. The clinical cases/clock/XP suites
// certified at 5cb0463 are reused only by the fail-closed scope gate.
execFileSync(process.execPath,['--test',
 'src/v5/app/world.test.js',
 'src/v5/social/lobby-socket-client.test.js','src/v5/server/social-bridge.test.js','src/v5/server/account-gateway.test.js',
 'src/v5/social/cooperative-lifecycle.test.js',
 'src/v5/core/guard-protocol.test.js','src/v5/server/guard-publication.test.js','src/v5/server/guard-speech.test.js',
 'src/v5/server/resident-guard-authority.test.js','src/v5/social/cooperative-link.test.js',
 'src/v5/social/durable-cooperative-replica.test.js','src/v5/social/room-socket-transport.test.js',
 'src/v5/social/room-speech-outbox.test.js','src/v5/social/room-membership.test.js','src/v5/social/presence-signaling.test.js',
 'src/v5/ui/spatial-ward-speech.test.js','cloudflare/adapter.test.js'],{stdio:'inherit'});
