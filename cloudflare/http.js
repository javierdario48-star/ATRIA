const MAX_BYTES = 16000;
export function json(status, body, cookies = []) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}
export function isSameOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin === null) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}
export async function readBody(request) {
  if (!request.body) return {};
  if (Number(request.headers.get('content-length')) > MAX_BYTES) throw Object.assign(Error('request too large'), { status: 413 });
  const reader = request.body.getReader();
  let size = 0;
  const chunks = [];
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw Object.assign(Error('request too large'), { status: 413 });
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const body = size ? JSON.parse(new TextDecoder().decode(bytes)) : {};
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(Error('invalid body'), { status: 400 });
  return body;
}
// Return booleans only; never expose configuration values or credentials.
export function betaConfigChecks(env) {
  const enabled = env.ATRIA_CLOUDFLARE_BETA_ENABLED === '1';
  const supabaseSecretFormat = typeof env.SUPABASE_SECRET_KEY === 'string' && env.SUPABASE_SECRET_KEY.startsWith('sb_secret_');
  let supabaseUrlValid = false;
  try {
    const url = new URL(env.SUPABASE_URL);
    supabaseUrlValid = url.protocol === 'https:' && url.hostname.endsWith('.supabase.co') && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password && !url.port;
  } catch {}
  return {enabled, supabaseSecretFormat, supabaseUrlValid};
}
export function betaConfigured(env) {
  return Object.values(betaConfigChecks(env)).every(Boolean);
}
