// Event storage with three backends, picked automatically:
//   1. Upstash Redis (REST)  — when KV_REST_API_URL/TOKEN or UPSTASH_REDIS_REST_URL/TOKEN are set (production)
//   2. Local JSONL file       — in `npm run dev` (telemetry_events.jsonl, gitignored)
//   3. Memory + console.log   — on Vercel with no Redis configured (visible in Vercel → Logs)
import fs from 'node:fs';
import path from 'node:path';

const MAX_EVENTS = 5000;
const LIST = 'tm:events';
const COUNTS = 'tm:counts';

const redisUrl = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const redisToken = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export function backendName() {
  if (redisUrl() && redisToken()) return 'redis';
  if (!process.env.VERCEL) return 'file';
  return 'memory';
}

async function redis(commands) {
  const r = await fetch(`${redisUrl()}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${redisToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const out = await r.json();
  return out.map((x) => x.result);
}

const FILE = path.resolve(process.cwd(), 'telemetry_events.jsonl');
const memory = { events: [], counts: {}, hits: new Map() };

export async function logEvent(event) {
  console.log('[telemetry]', JSON.stringify(event));
  const backend = backendName();
  if (backend === 'redis') {
    await redis([
      ['LPUSH', LIST, JSON.stringify(event)],
      ['LTRIM', LIST, 0, MAX_EVENTS - 1],
      ['HINCRBY', COUNTS, event.type, 1],
    ]);
  } else if (backend === 'file') {
    fs.appendFileSync(FILE, JSON.stringify(event) + '\n', 'utf8');
  } else {
    memory.events.unshift(event);
    memory.events.length = Math.min(memory.events.length, 500);
    memory.counts[event.type] = (memory.counts[event.type] || 0) + 1;
  }
}

/** Newest first. */
export async function readEvents(limit = MAX_EVENTS) {
  const backend = backendName();
  if (backend === 'redis') {
    const [list] = await redis([['LRANGE', LIST, 0, limit - 1]]);
    return (list || []).map((s) => JSON.parse(s));
  }
  if (backend === 'file') {
    if (!fs.existsSync(FILE)) return [];
    return fs
      .readFileSync(FILE, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .reverse()
      .slice(0, limit);
  }
  return memory.events.slice(0, limit);
}

/** All-time counts per event type (survive the MAX_EVENTS trim). */
export async function readCounts() {
  const backend = backendName();
  if (backend === 'redis') {
    const [flat] = await redis([['HGETALL', COUNTS]]);
    const out = {};
    if (Array.isArray(flat)) for (let i = 0; i < flat.length; i += 2) out[flat[i]] = Number(flat[i + 1]);
    else Object.assign(out, flat || {});
    return out;
  }
  if (backend === 'file') {
    const out = {};
    for (const e of await readEvents()) out[e.type] = (out[e.type] || 0) + 1;
    return out;
  }
  return { ...memory.counts };
}

/** Fixed-window limiter. Returns true if this hit is allowed. */
export async function allow(key, max, windowSec) {
  const slot = Math.floor(Date.now() / 1000 / windowSec);
  const k = `tm:rl:${key}:${slot}`;
  if (backendName() === 'redis') {
    const [n] = await redis([
      ['INCR', k],
      ['EXPIRE', k, windowSec * 2],
    ]);
    return n <= max;
  }
  const n = (memory.hits.get(k) || 0) + 1;
  memory.hits.set(k, n);
  if (memory.hits.size > 5000) memory.hits.clear();
  return n <= max;
}
