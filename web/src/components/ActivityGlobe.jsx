import { motion } from 'framer-motion';

export default function ActivityGlobe({ workers = [], vehicles = [] }) {
  const activeWorkers = workers.filter((w) => w.status === 'assigned').length;
  const activeVehicles = vehicles.filter((v) => (v.status || '').toLowerCase() === 'active').length;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/80 to-slate-900/40 px-6 py-6">
      <div className="absolute inset-0 opacity-60">
        <AuroraSVG />
      </div>
      <div className="relative flex flex-col gap-5">
        <div>
          <p className="text-xs uppercase tracking-[0.32em] text-slate-300/70">Canlı Aktivite</p>
          <h3 className="text-2xl font-display mt-1">Operasyon Nabzı</h3>
          <p className="text-xs text-slate-300/70">Gerçek zamanlı personel ve araç aktiviteleri.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3"
          >
            <p className="text-xs text-slate-300/60 uppercase tracking-[0.25em]">Görevdeki Personel</p>
            <p className="text-xl font-semibold mt-1">{activeWorkers}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05, duration: 0.45 }}
            className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3"
          >
            <p className="text-xs text-slate-300/60 uppercase tracking-[0.25em]">Aktif Araç</p>
            <p className="text-xl font-semibold mt-1">{activeVehicles}</p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function AuroraSVG() {
  return (
    <svg viewBox="0 0 400 220" className="w-full h-48" preserveAspectRatio="none">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(56, 189, 248, 0.4)" />
          <stop offset="50%" stopColor="rgba(129, 140, 248, 0.35)" />
          <stop offset="100%" stopColor="rgba(2, 132, 199, 0.4)" />
        </linearGradient>
        <radialGradient id="pulse" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(148, 163, 184, 0.4)" />
          <stop offset="100%" stopColor="rgba(15, 23, 42, 0)" />
        </radialGradient>
      </defs>
      <motion.circle
        cx="80"
        cy="80"
        r="70"
        fill="url(#pulse)"
        initial={{ opacity: 0.2, r: 60 }}
        animate={{ opacity: [0.2, 0.6, 0.2], r: [60, 80, 60] }}
        transition={{ repeat: Infinity, duration: 6, ease: 'easeInOut' }}
      />
      <motion.path
        d="M0 180 C60 120 120 140 200 110 C280 80 320 140 400 90"
        stroke="url(#grad)"
        strokeWidth="20"
        strokeLinecap="round"
        fill="none"
        animate={{ pathLength: [0.2, 1, 0.2], opacity: [0.4, 0.85, 0.4] }}
        transition={{ repeat: Infinity, duration: 8, ease: 'easeInOut' }}
      />
      <motion.path
        d="M0 200 C80 140 160 160 240 130 C320 100 360 140 420 110"
        stroke="url(#grad)"
        strokeWidth="18"
        strokeLinecap="round"
        fill="none"
        animate={{ pathLength: [0.4, 1, 0.4], opacity: [0.2, 0.7, 0.2], y: [0, -6, 0] }}
        transition={{ repeat: Infinity, duration: 10, ease: 'easeInOut' }}
      />
    </svg>
  );
}
