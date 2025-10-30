import { AnimatePresence, motion } from 'framer-motion';

export default function LoadingOverlay({ visible }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-0 z-40 backdrop-blur-md bg-surface-900/60 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="flex flex-col items-center gap-4">
            <div className="relative">
              <motion.div
                className="w-20 h-20 rounded-full border-4 border-sky-400/40 border-t-sky-400"
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
              />
              <motion.div
                className="absolute inset-3 rounded-full border-2 border-dashed border-indigo-400/60"
                animate={{ rotate: -360 }}
                transition={{ repeat: Infinity, duration: 2, ease: 'linear' }}
              />
            </div>
            <p className="text-sm text-slate-200 tracking-[0.25em] uppercase">Veriler yükleniyor</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
