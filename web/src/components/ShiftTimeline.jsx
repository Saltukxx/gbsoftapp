import { motion } from 'framer-motion';

function statusBadge(shift) {
  if (!shift.currentInstance) return 'Planlı';
  if (shift.currentInstance.isActive) return 'Aktif';
  switch ((shift.currentInstance.status || '').toLowerCase()) {
    case 'completed':
      return 'Tamamlandı';
    case 'in_progress':
      return 'Devam';
    case 'delayed':
      return 'Gecikmiş';
    default:
      return 'Planlı';
  }
}

export default function ShiftTimeline({ shifts = [], selectedShiftId, onSelectShift }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="section-title">Vardiya Zaman Çizelgesi</h2>
          <p className="text-sm text-slate-300/80">Bir vardiyayı seçerek detaylarını inceleyin ve aktifleştirin.</p>
        </div>
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-slate-300/60">
          <span className="inline-flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />Aktif</span>
          <span className="inline-flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-white/40" />Planlı</span>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {shifts.map((shift, index) => {
          const isActive = shift.currentInstance?.isActive;
          const isSelected = shift.id === selectedShiftId;
          return (
            <motion.button
              key={shift.id}
              onClick={() => onSelectShift?.(shift.id)}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05, duration: 0.4 }}
              className={`group relative overflow-hidden rounded-2xl border backdrop-blur-xl px-5 py-4 text-left transition-all ${
                isSelected ? 'border-sky-400/60 bg-sky-400/10 shadow-glow' : 'border-white/10 bg-white/5 hover:border-sky-400/40'
              }`}
            >
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-br from-sky-400/15 via-transparent to-indigo-400/15" />
              <div className="relative flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.32em] text-slate-300/90 font-semibold">{shift.name}</p>
                  <p className="text-lg font-display mt-1">{(shift.startTime || shift.start)?.slice(0,5)} - {(shift.endTime || shift.end)?.slice(0,5)}</p>
                </div>
                <div className={`badge-pill ${isActive ? 'bg-lime-400/20 text-lime-200' : 'bg-white/15 text-white/90'}`}>
                  {statusBadge(shift)}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-6 text-xs text-slate-300/80">
                <span className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-sky-400 animate-pulse' : 'bg-white/40'}`} />
                  {shift.currentInstance?.workers?.length || 0} personel
                </span>
                <span className="flex items-center gap-2">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M4 17V7c0-1.1.9-2 2-2h12c1.1 0 2 .9 2 2v10" />
                    <path d="M9 19h6" />
                  </svg>
                  {shift.currentInstance?.vehicles?.length || 0} araç
                </span>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
