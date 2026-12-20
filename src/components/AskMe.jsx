import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { X, ArrowUp, Sparkles } from 'lucide-react';
import { suggestedQuestions, localAnswer } from '../data/assistant';
import { avatar } from '../data/avatar';
import { person } from '../data/profile';
import { PlaceholderFace } from './Mascot';
import { ids, isIgnored } from '../utils/telemetry';
import { findEgg } from '../utils/eggs';

/** Open from anywhere: window.dispatchEvent(new Event('open-chat')) */
export const openChat = () => window.dispatchEvent(new Event('open-chat'));

const GREETING = `Hi, I'm ${person.name.split(' ')[0]}, or at least my AI twin 👋 Ask me about Samsung, my projects, my stack, or when I can start.`;

function Face({ size = 36 }) {
  return (
    <span className="shrink-0 rounded-full overflow-hidden bg-[#16161b] border border-white/10" style={{ width: size, height: size }}>
      {avatar.useImages ? (
        <img src={avatar.images.happy} alt="" className="w-full h-full object-cover object-top" />
      ) : (
        <span className="block w-full h-full translate-y-[6%] scale-110">
          <PlaceholderFace mood="happy" offsets={[{ x: 0, y: 0 }, { x: 0, y: 0 }]} />
        </span>
      )}
    </span>
  );
}

/** Minimal formatting: **bold**, links for URLs and emails. */
function Rich({ text }) {
  const parts = text.split(/(\*\*[^*]+\*\*|https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.]+)/g);
  return parts.map((p, i) => {
    if (/^\*\*.+\*\*$/.test(p)) return <strong key={i} className="text-white font-semibold">{p.slice(2, -2)}</strong>;
    if (/^https?:\/\//.test(p)) {
      const href = p.replace(/[).,]+$/, '');
      return (
        <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline underline-offset-2 break-all">
          {href.replace(/^https?:\/\/(www\.)?/, '')}
        </a>
      );
    }
    if (/@/.test(p) && /\.\w+$/.test(p)) {
      return (
        <a key={i} href={`mailto:${p}`} className="text-cyan-300 underline underline-offset-2">
          {p}
        </a>
      );
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

export default function AskMe() {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]); // {role, content, mode?}
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('open-chat', onOpen);
    return () => window.removeEventListener('open-chat', onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 250);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  }, [messages, busy, reduce]);

  const ask = async (q) => {
    const question = q.trim().slice(0, 500);
    if (!question || busy) return;
    const history = [...messages, { role: 'user', content: question }];
    setMessages(history);
    setInput('');
    setBusy(true);
    findEgg('chat');

    let reply;
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: history.map(({ role, content }) => ({ role, content })),
          ...ids(),
          noTrack: isIgnored(),
        }),
      });
      if (!r.ok) throw new Error(String(r.status));
      const data = await r.json();
      reply = { role: 'assistant', content: data.text, mode: data.mode };
    } catch {
      // Offline, static hosting or API down: answer from the local knowledge base.
      await new Promise((res) => setTimeout(res, 350));
      reply = { role: 'assistant', content: localAnswer(question).text, mode: 'local' };
    }
    setMessages((m) => [...m, reply]);
    setBusy(false);
  };

  const asked = new Set(messages.filter((m) => m.role === 'user').map((m) => m.content));
  const chips = suggestedQuestions.filter((s) => !asked.has(s)).slice(0, messages.length ? 3 : 6);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[79] bg-black/40 sm:bg-transparent"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
          <motion.section
            role="dialog"
            aria-label="Ask me anything"
            className="fixed z-[80] inset-x-0 bottom-0 h-[85vh] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:h-[600px] sm:max-h-[calc(100vh-3rem)] sm:w-[400px] flex flex-col rounded-t-2xl sm:rounded-2xl border border-white/12 bg-[#0e0e12]/95 backdrop-blur-xl shadow-[0_20px_80px_rgba(0,0,0,0.6),0_0_0_1px_rgba(34,211,238,0.06)] overflow-hidden"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 30, scale: 0.97 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Header */}
            <header className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08]">
              <Face />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-white">Ask me anything</div>
                <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  AI twin · answers only from my real profile
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/[0.06] cursor-pointer" aria-label="Close chat">
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Messages */}
            <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 text-[14px] leading-relaxed">
              <div className="flex gap-2.5">
                <Face size={28} />
                <p className="rounded-2xl rounded-tl-sm bg-white/[0.05] border border-white/[0.06] px-3.5 py-2.5 text-neutral-200">{GREETING}</p>
              </div>
              {messages.map((m, i) =>
                m.role === 'user' ? (
                  <div key={i} className="flex justify-end">
                    <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-cyan-400/15 border border-cyan-400/20 px-3.5 py-2.5 text-cyan-50">{m.content}</p>
                  </div>
                ) : (
                  <motion.div key={i} className="flex gap-2.5" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                    <Face size={28} />
                    <p className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white/[0.05] border border-white/[0.06] px-3.5 py-2.5 text-neutral-200 whitespace-pre-line">
                      <Rich text={m.content} />
                    </p>
                  </motion.div>
                )
              )}
              {busy && (
                <div className="flex gap-2.5 items-center">
                  <Face size={28} />
                  <span className="inline-flex gap-1 px-3.5 py-3 rounded-2xl bg-white/[0.05] border border-white/[0.06]">
                    {[0, 1, 2].map((d) => (
                      <motion.span
                        key={d}
                        className="w-1.5 h-1.5 rounded-full bg-neutral-400"
                        animate={{ opacity: [0.3, 1, 0.3] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }}
                      />
                    ))}
                  </span>
                </div>
              )}
              {!busy && chips.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {chips.map((s) => (
                    <button
                      key={s}
                      onClick={() => ask(s)}
                      className="px-3 py-1.5 rounded-full border border-white/12 bg-white/[0.03] text-[12.5px] text-neutral-300 hover:text-white hover:border-cyan-400/40 hover:bg-cyan-400/[0.06] transition-colors cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(input);
              }}
              className="p-3 border-t border-white/[0.08]"
            >
              <div className="flex items-end gap-2 rounded-xl border border-white/12 bg-black/30 focus-within:border-cyan-400/50 px-3 py-2">
                <Sparkles className="w-4 h-4 mb-1 text-cyan-300/70 shrink-0" />
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      ask(input);
                    }
                  }}
                  rows={1}
                  maxLength={500}
                  placeholder="Ask about my work, stack, availability…"
                  className="flex-1 resize-none bg-transparent text-sm text-white placeholder:text-neutral-500 outline-none max-h-28 py-0.5"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || busy}
                  className="p-1.5 rounded-lg bg-white text-neutral-950 disabled:bg-white/10 disabled:text-neutral-500 transition-colors cursor-pointer disabled:cursor-default"
                  aria-label="Send"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-2 text-[10.5px] text-neutral-500 text-center">
                Questions are logged anonymously so I can improve the answers. For anything important: {person.email}
              </p>
            </form>
          </motion.section>
        </>
      )}
    </AnimatePresence>
  );
}
