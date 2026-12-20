import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { person } from '../data/profile';

/** Small celebratory toast when a secret is found (listens for the 'egg-found' window event). */
export default function EggToast() {
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let t;
    const onEgg = (e) => {
      setToast(e.detail);
      clearTimeout(t);
      t = setTimeout(() => setToast(null), e.detail.count === e.detail.total ? 9000 : 3800);
    };
    window.addEventListener('egg-found', onEgg);
    return () => {
      clearTimeout(t);
      window.removeEventListener('egg-found', onEgg);
    };
  }, []);

  const all = toast && toast.count === toast.total;

  return (
    <div className="fixed top-20 inset-x-0 z-[100] flex justify-center pointer-events-none px-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.egg.id}
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            className={`pointer-events-auto flex items-center gap-3 rounded-full border px-4 py-2 shadow-2xl backdrop-blur-xl ${
              all ? 'border-amber-300/50 bg-amber-950/80' : 'border-emerald-400/30 bg-[#0d1512]/90'
            }`}
            role="status"
          >
            <span className="text-lg" aria-hidden>
              {all ? '🏆' : '🥚'}
            </span>
            <span className="text-sm text-neutral-100">
              {all ? (
                <>
                  All {toast.total} secrets found. You're thorough, and I like that.{' '}
                  <a href={`mailto:${person.email}?subject=Found all ${toast.total} secrets`} className="text-amber-300 underline underline-offset-2">
                    Say hi
                  </a>
                </>
              ) : (
                <>
                  Secret found: <span className="font-semibold text-white">{toast.egg.name}</span>
                </>
              )}
            </span>
            {!all && (
              <span className="font-mono text-xs text-emerald-300 tabular-nums">
                {toast.count}/{toast.total}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
