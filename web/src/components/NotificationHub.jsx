import { AnimatePresence, motion } from 'framer-motion';

const toneStyles = {
  success: 'from-emerald-400/80 to-emerald-500/80 border-emerald-400/60',
  error: 'from-rose-500/80 to-rose-600/80 border-rose-400/60',
  info: 'from-sky-500/80 to-indigo-500/80 border-sky-400/60',
  warning: 'from-amber-400/80 to-amber-500/80 border-amber-400/60',
  voice: 'from-purple-400/80 to-indigo-500/80 border-purple-400/60'
};

export default function NotificationHub({ messages = [], onDismiss }) {
  return (
    <div className="fixed top-6 right-6 flex flex-col gap-3 z-50 w-80 max-w-full">
      <AnimatePresence>
        {messages.map((message) => (
          <motion.div
            key={message.id}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ duration: 0.25 }}
            className={`relative overflow-hidden rounded-2xl border shadow-glow bg-gradient-to-br ${toneStyles[message.tone] || toneStyles.info} px-4 py-3 text-sm text-white/90`}
          >
            {message.duration && (
              <motion.span
                key={`progress-${message.id}`}
                className="absolute left-0 bottom-0 h-0.5 bg-white/80"
                initial={{ width: '100%' }}
                animate={{ width: 0 }}
                transition={{ duration: (message.duration || 4200) / 1000, ease: 'linear' }}
              />
            )}
            <div className="flex items-start gap-3">
              <span className="mt-0.5">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10Z" opacity="0.4" />
                  <path d="M12 8v5" strokeLinecap="round" />
                  <circle cx="12" cy="16" r="1" />
                </svg>
              </span>
              <div>
                {message.message}
              </div>
              <button
                type="button"
                onClick={() => onDismiss?.(message.id)}
                className="ml-auto rounded-full border border-white/20 bg-white/10 p-1 text-white/80 transition hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                aria-label="Bildirimizi kapat"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="m16 8-8 8" />
                  <path d="m8 8 8 8" />
                </svg>
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
