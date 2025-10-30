import { motion } from 'framer-motion';
import { useMemo } from 'react';
function shiftStatusColor(shift) {
  if (!shift.currentInstance) return 'text-white/70';
  if (shift.currentInstance.isActive) return 'text-lime-200';
  switch ((shift.currentInstance.status || '').toLowerCase()) {
    case 'delayed':
      return 'text-amber-200';
    case 'completed':
      return 'text-sky-200';
    default:
      return 'text-white/70';
  }
}

export default function ShiftGrid({ shifts, selectedShiftId, onActivate, onManageAssignments }) {
  const selected = useMemo(() => shifts.find((s) => s.id === selectedShiftId) || shifts[0], [shifts, selectedShiftId]);

  if (!selected) {
    return (
      <div className="text-center text-sm text-slate-300/70 py-10">Seçili tarih için vardiya bulunamadı.</div>
    );
  }

  return (
    <div className="grid md:grid-cols-2 gap-5">
      {shifts.map((shift, index) => {
        const instance = shift.currentInstance;
        return (
          <motion.div
            key={shift.id}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * index, duration: 0.45 }}
            className={`rounded-3xl border backdrop-blur-xl px-5 py-6 space-y-5 card-hover ${
              shift.id === selectedShiftId ? 'border-sky-400/60 bg-sky-400/5' : 'border-white/10 bg-slate-900/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-slate-300/70">{shift.name}</p>
                <p className="text-2xl font-display mt-1">{shift.description || 'Planlı temizlik operasyonu'}</p>
              </div>
              <span className={`badge-pill ${shiftStatusColor(shift)}`}>{instance?.status || 'Planlı'}</span>
            </div>
            <div className="grid grid-cols-3 gap-4 text-sm text-slate-200">
              <div>
                <p className="text-xs text-slate-300/70">Saat</p>
                <p className="font-semibold">{(shift.startTime || shift.start)?.slice(0,5)} - {(shift.endTime || shift.end)?.slice(0,5)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-300/70">Personel</p>
                <p className="font-semibold">{instance?.workers?.length || 0}</p>
              </div>
              <div>
                <p className="text-xs text-slate-300/70">Araç</p>
                <p className="font-semibold">{instance?.vehicles?.length || 0}</p>
              </div>
            </div>
            <div className="bg-white/5 rounded-2xl border border-white/10 p-4 space-y-3">
              <p className="text-xs uppercase tracking-[0.25em] text-slate-300/70">Görevli Ekip</p>
              <div className="flex flex-wrap gap-2 text-xs text-slate-300/85">
                {(instance?.workers || []).slice(0, 6).map((worker) => (
                  <span key={worker.workerId} className="px-3 py-1 rounded-full bg-slate-900/60 border border-white/10">{worker.name}</span>
                ))}
                {!instance?.workers?.length && <span className="text-slate-400">Atama yapılmamış.</span>}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300/70">
                {instance?.notes ? instance.notes : 'Not bulunmuyor.'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onManageAssignments?.(shift)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-white/10 text-sm font-semibold text-slate-200 hover:border-sky-400/60"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M21 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  Personel Ata
                </button>
                <button
                  onClick={() => onActivate(shift)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 text-sm font-semibold shadow-glow"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M5 12h14" />
                    <path d="M12 5v14" />
                  </svg>
                  Aktifleştir
                </button>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
