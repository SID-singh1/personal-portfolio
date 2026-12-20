// POST /api/telemetry — anonymous product analytics for the portfolio.
// Stores: event type, anonymous random visitor/session ids, page, referrer host, ?ref= source,
// country/city (from Vercel's edge headers), device class, and small event details. No IPs, no names.
import { readJson, send, clientIp, requestContext } from './_lib/http.js';
import { logEvent, allow } from './_lib/store.js';
import { shouldNotify, describe, notify } from './_lib/notify.js';

const RESERVED = new Set(['type', 't', 'country', 'city', 'device', 'browser']);

function clean(details) {
  const out = {};
  let n = 0;
  for (const [k, v] of Object.entries(details || {})) {
    if (n >= 16 || RESERVED.has(k) || !/^[a-zA-Z]{1,24}$/.test(k)) continue;
    if (typeof v === 'string') out[k] = v.slice(0, 300);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === 'boolean') out[k] = v;
    else if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === 'string').slice(0, 12).map((x) => x.slice(0, 24));
    else continue;
    n++;
  }
  return out;
}

function refHost(ref) {
  if (!ref || typeof ref !== 'string' || ref.startsWith('Direct')) return 'direct';
  try {
    return new URL(ref).hostname.replace(/^www\./, '');
  } catch {
    return 'direct';
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });

  const body = await readJson(req);
  const type = String(body.type || '');
  if (!/^[A-Z_]{2,32}$/.test(type)) return send(res, 400, { error: 'bad type' });

  const ctx = requestContext(req);
  if (ctx.bot) return send(res, 202, { ok: true, skipped: 'bot' });

  try {
    if (!(await allow(`t:${clientIp(req)}`, 90, 60))) return send(res, 429, { error: 'slow down' });

    const { referrer, ...rest } = body;
    const event = {
      t: new Date().toISOString(),
      type,
      ...clean(rest),
      ref: refHost(referrer),
      country: ctx.country,
      city: ctx.city,
      device: ctx.device,
      browser: ctx.browser,
    };
    await logEvent(event);
    if (shouldNotify(type)) await notify(describe(event));
    return send(res, 200, { ok: true });
  } catch (err) {
    console.error('[telemetry] failed', err);
    return send(res, 500, { error: 'store failed' });
  }
}
