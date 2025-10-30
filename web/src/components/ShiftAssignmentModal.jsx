import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';

const statusLabels = {
  assigned: 'Görevde',
  available: 'Müsait',
  unavailable: 'Müsait Değil'
};

export default function ShiftAssignmentModal({
  open,
  onClose,
  shift,
  workers = [],
  assignedWorkerIds = [],
  onSave,
  saving = false
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(() => new Set(assignedWorkerIds));

  useEffect(() => {
    if (open) {
      setSelected(new Set(assignedWorkerIds));
      setSearch('');
    }
  }, [open, assignedWorkerIds]);

  const filteredWorkers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return workers;
    return workers.filter((worker) => [
      worker.name,
      worker.position,
      worker.email,
      worker.skills?.join(' ')
    ].some((value) => value && value.toLowerCase().includes(term)));
  }, [search, workers]);

  const handleToggle = (workerId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(workerId)) {
        next.delete(workerId);
      } else {
        next.add(workerId);
      }
      return next;
    });
  };

  const handleSave = () => {
    if (!saving && onSave) {
      onSave(Array.from(selected));
    }
  };

  const selectedCount = selected.size;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur"
        >
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-3xl rounded-3xl border border-white/10 bg-slate-900/90 p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-slate-300/70">Vardiya Ataması</p>
                <h2 className="text-2xl font-display text-white mt-2">{shift?.name}</h2>
                <p className="text-sm text-slate-300/80">
                  {(shift?.startTime || shift?.start)?.slice(0, 5)} - {(shift?.endTime || shift?.end)?.slice(0, 5)} | {shift?.description || 'Planlı vardiya'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-white/10 p-2 text-slate-300/70 hover:text-white hover:border-white/30"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M18 6L6 18" />
                  <path d="M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mt-6 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300/60">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" />
                    </svg>
                  </span>
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Personel ara..."
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-slate-900/60 border border-white/10 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
                <span className="text-xs uppercase tracking-[0.25em] text-slate-300/60">Seçili {selectedCount} personel</span>
              </div>

              <div className="max-h-80 overflow-y-auto rounded-2xl border border-white/5 bg-white/5">
                <table className="min-w-full divide-y divide-white/10 text-sm">
                  <thead className="text-xs uppercase tracking-[0.25em] text-slate-300/60 bg-white/5">
                    <tr>
                      <th className="px-4 py-3 text-left">Seç</th>
                      <th className="px-4 py-3 text-left">Personel</th>
                      <th className="px-4 py-3 text-left">Durum</th>
                      <th className="px-4 py-3 text-left">Yetkinlikler</th>
                      <th className="px-4 py-3 text-left">Son Vardiya</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200/90">
                    {filteredWorkers.map((worker) => {
                      const isSelected = selected.has(worker.id);
                      const status = worker.status || 'unknown';
                      const statusLabel = statusLabels[status] || status;
                      return (
                        <tr key={worker.id} className={isSelected ? 'bg-sky-500/10' : ''}>
                          <td className="px-4 py-3">
                            <label className="inline-flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                className="h-4 w-4 rounded border-white/20 bg-slate-900/60 text-sky-400 focus:ring-0"
                                checked={isSelected}
                                onChange={() => handleToggle(worker.id)}
                              />
                            </label>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col">
                              <span className="font-medium text-white">{worker.name}</span>
                              <span className="text-xs text-slate-300/70">{worker.position}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs uppercase tracking-[0.2em] text-slate-300/70">{statusLabel}</span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-300/80">
                            {(worker.skills || []).join(', ') || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-300/70">
                            {worker.lastWorkDate || '—'}
                          </td>
                        </tr>
                      );
                    })}
                    {!filteredWorkers.length && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">
                          Kriterlere uygun personel bulunamadı.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm rounded-xl border border-white/10 text-slate-200 hover:border-white/30"
                disabled={saving}
              >
                İptal
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 text-sm font-semibold shadow-glow disabled:opacity-60"
                disabled={saving}
              >
                {saving && (
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M12 4v2" />
                    <path d="M12 18v2" />
                    <path d="M4 12H2" />
                    <path d="M22 12h-2" />
                    <path d="M5.64 5.64L4.22 4.22" />
                    <path d="M18.36 18.36l1.42 1.42" />
                    <path d="M18.36 5.64l1.42-1.42" />
                    <path d="M5.64 18.36L4.22 19.78" />
                  </svg>
                )}
                Kaydet
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
