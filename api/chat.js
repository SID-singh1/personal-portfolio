// POST /api/chat — "Ask me anything".
// Uses Gemini (GEMINI_API_KEY) or Groq (GROQ_API_KEY), grounded in src/data/assistant.js.
// With no key, or if every provider fails, answers from the local keyword knowledge base instead.
import { readJson, send, clientIp, requestContext } from './_lib/http.js';
import { logEvent, allow } from './_lib/store.js';
import { shouldNotify, describe, notify } from './_lib/notify.js';
import { buildSystemPrompt, localAnswer } from '../src/data/assistant.js';

const SYSTEM = buildSystemPrompt();
const TIMEOUT_MS = 12000;

async function withTimeout(promise) {
  let t;
  const timeout = new Promise((_, rej) => (t = setTimeout(() => rej(new Error('timeout')), TIMEOUT_MS)));
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(t);
  }
}

async function gemini(messages) {
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const r = await withTimeout(
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { temperature: 0.5, maxOutputTokens: 1024 },
      }),
    })
  );
  if (!r.ok) throw new Error(`gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const data = await r.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('gemini empty');
  return text;
}

async function groq(messages) {
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const r = await withTimeout(
    fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model,
        temperature: 0.5,
        max_tokens: 400,
        messages: [{ role: 'system', content: SYSTEM }, ...messages],
      }),
    })
  );
  if (!r.ok) throw new Error(`groq ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const data = await r.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('groq empty');
  return text;
}

function providers() {
  const list = [];
  if (process.env.GEMINI_API_KEY) list.push(['gemini', gemini]);
  if (process.env.GROQ_API_KEY) list.push(['groq', groq]);
  if (process.env.CHAT_PROVIDER === 'groq') list.reverse();
  return list;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });

  const body = await readJson(req, 16 * 1024);
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
  const last = messages.at(-1);
  if (!last || last.role !== 'user' || !last.content.trim()) return send(res, 400, { error: 'ask something' });

  const ctx = requestContext(req);
  const ip = clientIp(req);

  // Free-tier protection: per visitor, and a global daily ceiling.
  const ok = (await allow(`c:${ip}`, 15, 600).catch(() => true)) && (await allow('c:global', 400, 86400).catch(() => true));

  let text = null;
  let mode = 'local';
  if (ok) {
    for (const [name, call] of providers()) {
      try {
        text = await call(messages);
        mode = name;
        break;
      } catch (err) {
        console.error(`[chat] ${name} failed:`, err.message);
      }
    }
  }
  if (!text) text = localAnswer(last.content).text;

  if (!ctx.bot && !body.noTrack) {
    const event = {
      t: new Date().toISOString(),
      type: 'CHAT',
      question: last.content.slice(0, 300),
      mode,
      turn: messages.filter((m) => m.role === 'user').length,
      sid: typeof body.sid === 'string' ? body.sid.slice(0, 24) : undefined,
      vid: typeof body.vid === 'string' ? body.vid.slice(0, 24) : undefined,
      src: typeof body.src === 'string' ? body.src.slice(0, 40) : undefined,
      country: ctx.country,
      city: ctx.city,
      device: ctx.device,
    };
    try {
      await logEvent(event);
      // One ping per conversation, not per message.
      if (event.turn === 1 && shouldNotify('CHAT')) await notify(describe(event));
    } catch (err) {
      console.error('[chat] log failed', err.message);
    }
  }

  return send(res, 200, { text, mode, limited: !ok });
}
