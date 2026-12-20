import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw, Lock } from 'lucide-react';
import { ignoreThisBrowser } from '../utils/telemetry';

/**
 * Private analytics: open yoursite/#stats and enter STATS_KEY (saved in this browser).
 * Opening this page also stops this browser from being counted in your own stats.
 */

const fmtSec = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`);
const ago = (t) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(t)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

function Tile({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#0e0e12] p-4">
      <div className="text-xs text-neutral-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-white font-mono tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-neutral-500">{sub}</div>}
    </div>
  );
}

function Panel({ title, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-white/10 bg-[#0e0e12] p-4 ${className}`}>
      <h2 className="text-sm font-medium text-neutral-200 mb-3">{title}</h2>
      {children}
    </section>
  );
}

/** Single-series column chart: visits per day, hover for exact values. */
function DailyChart({ days }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...days.map((d) => d.visits));
  const W = 1000;
  const H = 120;
  const gap = 2;
  const bw = W / days.length - gap;
  const h = hover !== null ? days[hover] : null;
  return (
    <div className="relative">
      <div className="h-5 text-xs text-neutral-400">
        {h ? (
          <>
            <span className="text-neutral-200">{new Date(h.day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span> ·{' '}
            {h.visits} visits · {h.visitors} visitors
          </>
        ) : (
          <>Last 30 days · max {max}/day</>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full h-auto" role="img" aria-label="Visits per day, last 30 days" onMouseLeave={() => setHover(null)}>
        <line x1="0" x2={W} y1={H + 0.5} y2={H + 0.5} stroke="rgba(255,255,255,0.12)" />
        {days.map((d, i) => {
          const bh = d.visits ? Math.max(3, (d.visits / max) * (H - 6)) : 0;
          const x = i * (bw + gap);
          return (
            <g key={d.day} onMouseEnter={() => setHover(i)}>
              <rect x={x} y="0" width={bw + gap} height={H} fill="transparent" />
              {bh > 0 && (
                <path
                  d={`M${x},${H} V${H - bh + 3} q0,-3 3,-3 h${bw - 6} q3,0 3,3 V${H} Z`}
                  fill={hover === i ? '#67e8f9' : '#22d3ee'}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              )}
            </g>
          );
        })}
        {[0, 14, 29].map((i) => (
          <text key={i} x={i * (bw + gap) + bw / 2} y={H + 14} fill="#737373" fontSize="11" textAnchor={i === 0 ? 'start' : i === 29 ? 'end' : 'middle'}>
            {new Date(days[i].day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** Ranked list with thin single-hue bars. */
function Ranked({ rows, unit = '', empty = 'Nothing yet' }) {
  if (!rows?.length) return <p className="text-sm text-neutral-500">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.name} className="text-sm" title={`${r.name}: ${r.count}${unit}`}>
          <div className="flex justify-between gap-3">
            <span className="text-neutral-300 truncate">{r.name}</span>
            <span className="text-neutral-400 font-mono tabular-nums">
              {r.count}
              {unit}
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-white/[0.05]">
            <div className="h-full rounded-full bg-cyan-400/80" style={{ width: `${(100 * r.count) / max}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function TextFeed({ items, empty }) {
  if (!items?.length) return <p className="text-sm text-neutral-500">{empty}</p>;
  return (
    <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
      {items.map((f, i) => (
        <li key={i} className="text-sm border-l-2 border-white/10 pl-3">
          <p className="text-neutral-200">{f.text}</p>
          <p className="text-[11px] text-neutral-500">
            {ago(f.t)} · {f.where || '??'}
            {f.mode ? ` · ${f.mode}` : ''}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function StatsDashboard() {
  const [key, setKey] = useState(() => localStorage.getItem('stats_key') || '');
  const [draft, setDraft] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    ignoreThisBrowser();
    const prev = document.title;
    document.title = 'Stats · portfolio';
    return () => {
      document.title = prev;
    };
  }, []);

  const load = useCallback(async (k) => {
    setLoading(true);
    setError('');
    try {
      const r = await fetch('/api/stats', { headers: k ? { 'x-stats-key': k } : {} });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(body.error || `HTTP ${r.status}`);
        if (r.status === 401) {
          localStorage.removeItem('stats_key');
          setKey('');
        }
        setData(null);
      } else setData(body);
    } catch {
      setError('Could not reach /api/stats. Is this deployed on Vercel (or running npm run dev)?');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load(key);
  }, [key, load]);

  const back = () => {
    window.location.hash = '';
  };

  const needsKey = !data && (error === 'wrong key' || /STATS_KEY|401/.test(error) || (!key && error));

  return (
    <div className="min-h-screen bg-[#09090b] text-neutral-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <header className="flex items-center justify-between gap-3 mb-6">
          <div>
            <button onClick={back} className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to site
            </button>
            <h1 className="mt-2 text-2xl font-semibold text-white">Portfolio analytics</h1>
            {data && (
              <p className="text-xs text-neutral-500 mt-1">
                Storage: {data.backend}
                {data.backend === 'memory' && ' (not persisted, connect Upstash Redis)'} · {data.window.events} recent events · updated {ago(data.generatedAt)} · this
                browser is excluded from tracking
              </p>
            )}
          </div>
          <button
            onClick={() => load(key)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/10 text-sm text-neutral-300 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </header>

        {needsKey && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              localStorage.setItem('stats_key', draft);
              setKey(draft);
            }}
            className="max-w-sm rounded-xl border border-white/10 bg-[#0e0e12] p-5"
          >
            <div className="flex items-center gap-2 text-sm text-neutral-200">
              <Lock className="w-4 h-4" /> Enter your STATS_KEY
            </div>
            <input
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="mt-3 w-full rounded-md bg-black/40 border border-white/15 px-3 py-2 text-sm outline-none focus:border-cyan-400/60"
              autoFocus
            />
            <button className="mt-3 w-full rounded-md bg-white text-neutral-950 py-2 text-sm font-semibold cursor-pointer">Unlock</button>
            {error && <p className="mt-3 text-xs text-amber-300">{error}</p>}
          </form>
        )}

        {!needsKey && error && <p className="text-sm text-amber-300">{error}</p>}

        {data && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <Tile label="Visits (all time)" value={data.allTime.VISIT || 0} sub={`${data.visitors} unique recently`} />
              <Tile label="Resume opens" value={data.allTime.RESUME_OPEN || 0} sub={Object.entries(data.resumes).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(' · ') || '—'} />
              <Tile label="Email copied / clicked" value={data.allTime.COPY_EMAIL || 0} />
              <Tile label="Median engaged time" value={fmtSec(data.engagement.medianSeconds)} sub={`avg ${fmtSec(data.engagement.avgSeconds)}`} />
              <Tile label="Chat questions" value={data.allTime.CHAT || 0} />
              <Tile label="Entered ultra" value={data.allTime.ULTRA_ENTER || 0} />
            </div>

            <Panel title="Visits per day">
              <DailyChart days={data.visitsByDay} />
            </Panel>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Panel title="Where visitors came from">
                <Ranked rows={data.sources} />
                <p className="mt-3 text-[11px] text-neutral-500">Tip: share links with ?ref=linkedin, ?ref=naukri… to see which channel works.</p>
              </Panel>
              <Panel title="Locations">
                <Ranked rows={data.countries} />
              </Panel>
              <Panel title="How far people get">
                <Ranked
                  unit="%"
                  rows={Object.entries(data.engagement.reach).map(([name, count]) => ({ name, count }))}
                  empty="No finished sessions yet"
                />
                <p className="mt-3 text-[11px] text-neutral-500">
                  % of {data.engagement.sessions} sessions that saw each section · median scroll {data.engagement.medianScroll}%
                </p>
              </Panel>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Panel title="Projects opened">
                <Ranked rows={data.projectsOpened} />
              </Panel>
              <Panel title="Mascot answers">
                <Ranked rows={data.mascot.answers} empty="Mascot hasn't been answered yet" />
                <p className="mt-3 text-[11px] text-neutral-500">
                  Shown {data.mascot.shown}× · dismissed {data.mascot.dismissed}×
                </p>
              </Panel>
              <Panel title="Secrets found">
                <Ranked rows={data.eggs} />
              </Panel>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Panel title="Feedback">
                <TextFeed items={data.feedback} empty="No feedback yet" />
              </Panel>
              <Panel title="What people asked the chat">
                <TextFeed items={data.chat} empty="No questions yet" />
              </Panel>
            </div>

            <Panel title="Live feed">
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead className="text-neutral-500 text-left">
                    <tr>
                      <th className="py-1 pr-3 font-normal">When</th>
                      <th className="py-1 pr-3 font-normal">Event</th>
                      <th className="py-1 pr-3 font-normal">Detail</th>
                      <th className="py-1 pr-3 font-normal">From</th>
                      <th className="py-1 font-normal">Where</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((e, i) => (
                      <tr key={i} className="border-t border-white/[0.05] text-neutral-300">
                        <td className="py-1.5 pr-3 whitespace-nowrap text-neutral-500">{ago(e.t)}</td>
                        <td className="py-1.5 pr-3 whitespace-nowrap">{e.type}</td>
                        <td className="py-1.5 pr-3 max-w-[340px] truncate">
                          {e.resume || e.project || e.egg || e.command || e.question || e.text || e.answer || e.link || (e.seconds !== undefined ? `${e.seconds}s · ${e.scroll}% · ${(e.sections || []).join(', ')}` : '') || e.mode || ''}
                        </td>
                        <td className="py-1.5 pr-3 whitespace-nowrap">{e.src || e.ref || ''}</td>
                        <td className="py-1.5 whitespace-nowrap text-neutral-400">
                          {[e.city, e.country].filter(Boolean).join(', ')} · {e.device}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
}
