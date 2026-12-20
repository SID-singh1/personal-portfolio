// Small helpers shared by the /api functions.
// Written against plain Node req/res so the same handlers run on Vercel and in the Vite dev server.

export async function readJson(req, limit = 8 * 1024) {
  // Vercel pre-parses the body; the Vite dev server does not.
  if (req.body !== undefined) {
    if (typeof req.body === 'string') return safeParse(req.body.slice(0, limit));
    if (Buffer.isBuffer(req.body)) return safeParse(req.body.toString('utf8', 0, limit));
    return req.body || {};
  }
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > limit) break;
  }
  return safeParse(raw.slice(0, limit));
}

function safeParse(s) {
  try {
    const v = JSON.parse(s || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export function query(req) {
  return new URL(req.url, 'http://localhost').searchParams;
}

export function header(req, name) {
  const v = req.headers[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v || '';
}

export function clientIp(req) {
  return (header(req, 'x-forwarded-for').split(',')[0] || req.socket?.remoteAddress || 'unknown').trim();
}

/** Coarse, non-identifying context Vercel attaches to every request. */
export function requestContext(req) {
  const ua = header(req, 'user-agent');
  const city = header(req, 'x-vercel-ip-city');
  return {
    country: header(req, 'x-vercel-ip-country') || (process.env.VERCEL ? '??' : 'dev'),
    city: city ? decodeURIComponent(city) : '',
    device: /mobile|android|iphone|ipad/i.test(ua) ? 'mobile' : 'desktop',
    browser: /edg\//i.test(ua) ? 'Edge' : /chrome|crios/i.test(ua) ? 'Chrome' : /firefox|fxios/i.test(ua) ? 'Firefox' : /safari/i.test(ua) ? 'Safari' : 'Other',
    bot: /bot|crawl|spider|preview|headless|lighthouse|slurp/i.test(ua),
  };
}
