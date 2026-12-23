// SQLite-backed, TTL-aware replacement for Vercel's ephemeral social cache.
// Durable account and guard records remain in Supabase.
export function createSqlCache(sql, now = Date.now) {
  sql.exec('CREATE TABLE IF NOT EXISTS social_cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER)');
  sql.exec('CREATE INDEX IF NOT EXISTS social_cache_expiry ON social_cache(expires)');
  let nextSweep = 0;
  function sweep() {
    const time = now();
    if (time < nextSweep) return;
    sql.exec('DELETE FROM social_cache WHERE expires IS NOT NULL AND expires <= ?', time);
    nextSweep = time + 60000;
  }
  return Object.freeze({
    async get(key) {
      sweep();
      const row = Array.from(sql.exec('SELECT value, expires FROM social_cache WHERE key = ?', key))[0];
      if (!row) return undefined;
      if (row.expires !== null && row.expires <= now()) {
        sql.exec('DELETE FROM social_cache WHERE key = ?', key);
        return undefined;
      }
      return JSON.parse(row.value);
    },
    async set(key, value, options = {}) {
      sweep();
      const ttl = options.ttl;
      if (ttl !== undefined && (!Number.isFinite(ttl) || ttl <= 0)) throw new TypeError('invalid cache TTL');
      const encoded = JSON.stringify(value);
      if (encoded === undefined) throw new TypeError('invalid cache value');
      sql.exec('INSERT INTO social_cache(key,value,expires) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, expires=excluded.expires',
        key, encoded, ttl === undefined ? null : now() + ttl * 1000);
    },
    async delete(key) { sql.exec('DELETE FROM social_cache WHERE key = ?', key); },
    take(key){
      sweep();const row=Array.from(sql.exec('SELECT value, expires FROM social_cache WHERE key = ?',key))[0];
      sql.exec('DELETE FROM social_cache WHERE key = ?',key);
      return row&&(row.expires===null||row.expires>now())?JSON.parse(row.value):undefined;
    },
    entries(prefix){
      sweep();return Array.from(sql.exec('SELECT key,value,expires FROM social_cache WHERE key LIKE ?',prefix+'%'))
        .filter(row=>row.expires===null||row.expires>now()).map(row=>[row.key,JSON.parse(row.value)]);
    },
    consumeNonce(nonce,expires){
      sweep();const key='bridge-nonce:'+nonce;
      sql.exec('INSERT OR IGNORE INTO social_cache(key,value,expires) VALUES(?,?,?)',key,'true',expires);
      return Array.from(sql.exec('SELECT changes() AS n'))[0].n===1;
    }
  });
}
