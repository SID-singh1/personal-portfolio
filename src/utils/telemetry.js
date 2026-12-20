/**
 * Telemetry: anonymous, first-party, no cookies, no third-party scripts.
 *
 * Every event carries: random visitor id (localStorage), random session id (sessionStorage),
 * page, referrer, screen size, and the share source if the link had ?ref=… (e.g. ?ref=linkedin).
 * The server adds coarse location + device class. See api/telemetry.js.
 *
 * Your own visits: open the site once with ?notrack (or visit #stats) and this browser is ignored.
 * Endpoint: same-origin /api/telemetry; override with VITE_TELEMETRY_URL, disable with VITE_TELEMETRY=off.
 */

const ENDPOINT = import.meta.env.VITE_TELEMETRY === 'off' ? null : import.meta.env.VITE_TELEMETRY_URL || '/api/telemetry';

function safe(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

function idFrom(storage, key) {
  return safe(() => {
    let v = storage.getItem(key);
    if (!v) {
      v = rid();
      storage.setItem(key, v);
    }
    return v;
  }, 'anon');
}

// Owner opt-out (?notrack) and share-source capture (?ref= / ?utm_source=)
const params = safe(() => new URLSearchParams(window.location.search), new URLSearchParams());
if (params.has('notrack')) safe(() => localStorage.setItem('tm_ignore', '1'));
if (params.has('track')) safe(() => localStorage.removeItem('tm_ignore'));
const srcParam = (params.get('ref') || params.get('utm_source') || params.get('src') || '').slice(0, 40);
if (srcParam) safe(() => sessionStorage.setItem('tm_src', srcParam));

export function ignoreThisBrowser() {
  safe(() => localStorage.setItem('tm_ignore', '1'));
}

export function isIgnored() {
  return safe(() => localStorage.getItem('tm_ignore') === '1', false);
}

export const ids = () => ({
  vid: idFrom(localStorage, 'tm_vid'),
  sid: idFrom(sessionStorage, 'tm_sid'),
  src: safe(() => sessionStorage.getItem('tm_src') || undefined, undefined),
});

export function getVisitCount() {
  const count = safe(() => parseInt(localStorage.getItem('portfolio_visit_count') || '0', 10), 0);
  return count > 0 ? count : 1;
}

let visitCounted = false;
// Idempotent per page load (React StrictMode runs mount effects twice in dev).
export function incrementVisitCount() {
  if (visitCounted) return getVisitCount();
  visitCounted = true;
  const next = safe(() => parseInt(localStorage.getItem('portfolio_visit_count') || '0', 10), 0) + 1;
  safe(() => localStorage.setItem('portfolio_visit_count', String(next)));
  return next;
}

let visitSent = false;

function payload(type, details) {
  return {
    type,
    ...ids(),
    visitCount: getVisitCount(),
    path: window.location.pathname + window.location.hash,
    referrer: document.referrer || 'Direct',
    screen: `${window.innerWidth}x${window.innerHeight}`,
    ...details,
  };
}

export function sendTelemetry(type, details = {}) {
  if (!ENDPOINT || isIgnored()) return;
  if (type === 'VISIT') {
    if (visitSent) return;
    visitSent = true;
  }
  fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload(type, details)),
    keepalive: true,
  }).catch(() => {});
}

/** For page-hide: survives the tab closing. */
function beacon(type, details) {
  if (!ENDPOINT || isIgnored()) return;
  const body = JSON.stringify(payload(type, details));
  const ok = safe(() => navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'application/json' })), false);
  if (!ok) fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

/**
 * Engagement for the Clean view: which sections were actually seen, max scroll depth,
 * and engaged (tab-visible) seconds. Sent as SESSION_END whenever the tab is hidden;
 * values are cumulative, the dashboard keeps the latest per session.
 */
let tracking = false;
export function startEngagementTracking(sectionIds) {
  if (tracking || typeof window === 'undefined') return () => {};
  tracking = true;

  const seen = new Set();
  let maxScroll = 0;
  let visibleSince = document.hidden ? null : Date.now();
  let engagedMs = 0;
  let lastSent = '';

  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && seen.add(e.target.id)),
    { threshold: 0.25 }
  );
  const observe = () => sectionIds.forEach((id) => document.getElementById(id) && io.observe(document.getElementById(id)));
  observe();
  const retry = setTimeout(observe, 1500);

  const onScroll = () => {
    const h = document.documentElement.scrollHeight - window.innerHeight;
    if (h > 0) maxScroll = Math.max(maxScroll, Math.round((100 * window.scrollY) / h));
  };

  const flush = () => {
    if (visibleSince) {
      engagedMs += Date.now() - visibleSince;
      visibleSince = null;
    }
    const details = { seconds: Math.round(engagedMs / 1000), scroll: maxScroll, sections: [...seen] };
    const key = JSON.stringify(details);
    if (key !== lastSent && details.seconds > 0) {
      lastSent = key;
      beacon('SESSION_END', details);
    }
  };

  const onVis = () => {
    if (document.hidden) flush();
    else visibleSince = Date.now();
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', flush);

  return () => {
    flush();
    tracking = false;
    clearTimeout(retry);
    io.disconnect();
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pagehide', flush);
  };
}
