// GET /api/stats — private analytics summary for the #stats dashboard.
// Auth: header `x-stats-key` (or ?key=) must equal the STATS_KEY env var. Open in local dev.
import { timingSafeEqual } from 'node:crypto';
import { send, query, header } from './_lib/http.js';
import { readEvents, readCounts, backendName } from './_lib/store.js';

function authorized(req) {
  const expected = process.env.STATS_KEY;
  if (!expected) return !process.env.VERCEL; // local dev only
  const given = header(req, 'x-stats-key') || query(req).get('key') || '';
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const tally = (arr, key) => {
  const m = {};
  for (const x of arr) {
    const k = typeof key === 'function' ? key(x) : x[key];
    if (k === undefined || k === null || k === '') continue;
    m[k] = (m[k] || 0) + 1;
  }
  return m;
};
const top = (obj, n = 10) =>
  Object.entries(obj)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, count]) => ({ name, count }));
const median = (xs) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

export function summarize(events, counts) {
  const by = (type) => events.filter((e) => e.type === type);
  const visits = by('VISIT');

  // Visits per day, last 30 days (UTC days)
  const days = [];
  for (let i = 29; i >= 0; i--) days.push(new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
  const visitsByDay = days.map((day) => {
    const v = visits.filter((e) => e.t.startsWith(day));
    return { day, visits: v.length, visitors: new Set(v.map((e) => e.vid)).size };
  });

  // Engagement: last SESSION_END per session wins (it is re-sent with cumulative values)
  const sessionEnds = new Map();
  for (const e of by('SESSION_END')) {
    const k = `${e.sid}:${e.visitCount}`; // one per page load
    if (!sessionEnds.has(k)) sessionEnds.set(k, e);
  }
  const ends = [...sessionEnds.values()];
  const seconds = ends.map((e) => e.seconds || 0);
  const reach = {};
  for (const s of ['experience', 'projects', 'skills', 'education', 'contact']) {
    reach[s] = ends.length ? Math.round((100 * ends.filter((e) => (e.sections || []).includes(s)).length) / ends.length) : 0;
  }

  const answers = top(tally(by('MASCOT_ANSWER'), (e) => `${e.question} → ${e.answer}`), 20);

  return {
    backend: backendName(),
    generatedAt: new Date().toISOString(),
    allTime: counts,
    window: { events: events.length, from: events.at(-1)?.t || null },
    visitors: new Set(visits.map((e) => e.vid).filter(Boolean)).size,
    sessions: new Set(events.map((e) => e.sid).filter(Boolean)).size,
    visitsByDay,
    sources: top(tally(visits, (e) => e.src || e.ref || 'direct')),
    countries: top(tally(visits, (e) => [e.city, e.country].filter(Boolean).join(', '))),
    devices: tally(visits, 'device'),
    resumes: tally(by('RESUME_OPEN'), 'resume'),
    emailCopies: by('COPY_EMAIL').length,
    engagement: {
      sessions: ends.length,
      medianSeconds: median(seconds),
      avgSeconds: ends.length ? Math.round(seconds.reduce((a, b) => a + b, 0) / ends.length) : 0,
      medianScroll: median(ends.map((e) => e.scroll || 0)),
      reach,
    },
    projectsOpened: top(tally(by('PROJECT_DETAILS'), 'project')),
    mascot: { shown: by('MASCOT_SHOWN').length, dismissed: by('MASCOT_DISMISS').length, answers },
    feedback: [
      ...by('MASCOT_FEEDBACK').map((e) => ({ t: e.t, text: e.text, where: e.country })),
      ...by('FEEDBACK').map((e) => ({ t: e.t, text: `Ultra mode: ${e.rating}`, where: e.country })),
    ]
      .sort((a, b) => (a.t < b.t ? 1 : -1))
      .slice(0, 50),
    chat: by('CHAT')
      .slice(0, 60)
      .map((e) => ({ t: e.t, text: e.question, mode: e.mode, where: e.country })),
    eggs: top(tally(by('EGG_FOUND'), 'egg'), 20),
    ultra: by('ULTRA_ENTER').length,
    commands: top(tally(by('COMMAND'), 'command')),
    recent: events.slice(0, 80),
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  if (!authorized(req)) {
    return send(res, process.env.STATS_KEY ? 401 : 503, {
      error: process.env.STATS_KEY ? 'wrong key' : 'Set the STATS_KEY environment variable on Vercel first.',
    });
  }
  try {
    const [events, counts] = await Promise.all([readEvents(), readCounts()]);
    return send(res, 200, summarize(events, counts));
  } catch (err) {
    console.error('[stats] failed', err);
    return send(res, 500, { error: 'could not read events' });
  }
}
