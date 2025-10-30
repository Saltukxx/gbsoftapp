import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';

const statusChip = {
  assigned: 'bg-sky-500/15 text-sky-200 border border-sky-400/30',
  available: 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/30',
  unavailable: 'bg-amber-500/15 text-amber-200 border border-amber-400/30'
};

const statusLabel = {
  assigned: 'Görevde',
  available: 'Müsait',
  unavailable: 'Müsait Değil'
};

const aiRiskCopy = {
  low: { label: 'AI Düşük Risk', tone: 'bg-emerald-500/15 text-emerald-200 border border-emerald-400/30' },
  medium: { label: 'AI Orta Risk', tone: 'bg-amber-500/15 text-amber-200 border border-amber-400/30' },
  high: { label: 'AI Yüksek Risk', tone: 'bg-rose-500/15 text-rose-200 border border-rose-400/30' }
};

const STATUS_FILTERS = [
  { id: 'assigned', label: 'Görevde', tone: statusChip.assigned },
  { id: 'available', label: 'Müsait', tone: statusChip.available },
  { id: 'unavailable', label: 'Müsait Değil', tone: statusChip.unavailable }
];

const SORT_OPTIONS = [
  { id: 'name', label: 'İsim', accessor: (worker) => worker.name?.toLowerCase() || '' },
  { id: 'position', label: 'Pozisyon', accessor: (worker) => worker.position?.toLowerCase() || '' },
  { id: 'efficiency', label: 'Verimlilik', accessor: (worker) => Number(worker.performance?.efficiency) || 0 },
  { id: 'hours', label: 'Çalışma Saati', accessor: (worker) => Number(worker.hoursWorkedThisWeek) || 0 }
];

export default function WorkerTable({ workers = [], onSearch, searchTerm, onViewDetails }) {
  const [selectedStatuses, setSelectedStatuses] = useState(() => new Set());
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });

  const toggleStatusFilter = (status) => {
    setSelectedStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(status)) {
        next.delete(status);
      } else {
        next.add(status);
      }
      return next;
    });
  };

  const handleSortChange = (key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  };

  const sortMeta = SORT_OPTIONS.reduce((acc, option) => {
    acc[option.id] = option;
    return acc;
  }, {});

  const processedWorkers = useMemo(() => {
    const statusFilters = Array.from(selectedStatuses);
    let next = workers;
    if (statusFilters.length) {
      next = next.filter((worker) => statusFilters.includes(worker.status));
    }

    const sortOption = sortMeta[sortConfig.key] || sortMeta.name;
    const direction = sortConfig.direction === 'desc' ? -1 : 1;

    return [...next].sort((a, b) => {
      const valueA = sortOption.accessor(a);
      const valueB = sortOption.accessor(b);
      if (valueA < valueB) return -1 * direction;
      if (valueA > valueB) return 1 * direction;
      return 0;
    });
  }, [workers, selectedStatuses, sortConfig, sortMeta]);

  const activeSort = sortConfig.key;
  const sortDirection = sortConfig.direction;
  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="section-title">Personel Envanteri</h2>
          <p className="text-sm text-slate-300/80">Personel durumlarını ve iletişim bilgilerini görüntüleyin.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_FILTERS.map((filter) => {
              const isActive = selectedStatuses.has(filter.id);
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => toggleStatusFilter(filter.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                    isActive ? 'border-sky-400/60 bg-sky-500/20 text-white' : 'border-white/10 bg-white/5 text-slate-200/80 hover:border-sky-300/40 hover:text-white'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-sky-300' : 'bg-current/70'}`} />
                  {filter.label}
                </button>
              );
            })}
            {selectedStatuses.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedStatuses(new Set())}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300/80 hover:border-sky-300/40 hover:text-white"
              >
                Filtreleri Temizle
              </button>
            )}
          </div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300/60">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
            </span>
            <input
              value={searchTerm}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="İsim, pozisyon veya yetenek ara..."
              className="pl-9 pr-4 py-2.5 bg-slate-900/60 border border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300/60">
            <span>Toplam {workers.length} kayıt</span>
            <span className="hidden sm:inline">•</span>
            <div className="flex flex-wrap items-center gap-1">
              {SORT_OPTIONS.map((option) => {
                const isActive = option.id === activeSort;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleSortChange(option.id)}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
                      isActive ? 'border-sky-400/60 bg-sky-500/20 text-white' : 'border-white/10 bg-white/5 text-slate-300/80 hover:border-sky-300/40 hover:text-white'
                    }`}
                  >
                    {option.label}
                    {isActive && (
                      <svg className={`h-3 w-3 transition ${sortDirection === 'asc' ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-white/10 shadow-glow">
        <table className="min-w-full divide-y divide-white/10 text-left">
          <thead className="bg-white/5">
            <tr className="text-xs uppercase tracking-[0.25em] text-slate-300/60">
              <th className="px-5 py-4 text-left">Personel</th>
              <th className="px-5 py-4 text-left">Pozisyon</th>
              <th className="px-5 py-4 text-left">Durum</th>
              <th className="px-5 py-4 text-left">Vardiya</th>
              <th className="px-5 py-4 text-left">Performans</th>
              <th className="px-5 py-4 text-left">İletişim</th>
              <th className="px-5 py-4 text-left">Detay</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {processedWorkers.map((worker, index) => (
              <motion.tr
                key={worker.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.02 }}
                className="text-sm text-slate-200/90 odd:bg-white/[0.01] even:bg-white/[0.03]"
              >
                <td className="px-5 py-4">
                  <div className="flex flex-col">
                    <span className="font-medium text-white">{worker.name}</span>
                    <span className="text-xs text-slate-300/70">{worker.email}</span>
                  </div>
                </td>
                <td className="px-5 py-4 text-slate-200">{worker.position || '—'}</td>
                <td className="px-5 py-4">
                  <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium ${statusChip[worker.status] || 'bg-white/10 text-white/80 border border-white/10'}`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    {statusLabel[worker.status] || 'Bilinmiyor'}
                  </span>
                </td>
                <td className="px-5 py-4 text-slate-200">
                  {worker.shiftId ? `Vardiya ${worker.shiftId}` : 'Atanmadı'}
                </td>
                <td className="px-5 py-4">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium">{worker.performance?.rating ? `${worker.performance.rating.toFixed(1)} / 5` : '—'}</span>
                    <span className="text-xs text-slate-300/70">Verimlilik {worker.performance?.efficiency ? `${Math.round(worker.performance.efficiency)}%` : '—'}</span>
                    {worker.aiInsights && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium ${aiRiskCopy[worker.aiInsights.riskLevel]?.tone || 'bg-white/10 text-white/70 border border-white/10'}`}>
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" />
                          {aiRiskCopy[worker.aiInsights.riskLevel]?.label || 'AI Risk'}
                        </span>
                        <span className="text-[11px] text-slate-300/60">Skor {worker.aiInsights.overallScore} / 100</span>
                      </div>
                    )}
                  </div>
                </td>
                <td className="px-5 py-4">
                  <div className="flex flex-col text-xs text-slate-300/70">
                    <span>{worker.phone || '—'}</span>
                    {worker.emergencyContact && (
                      <span>Acil: {worker.emergencyContact.name} ({worker.emergencyContact.relation})</span>
                    )}
                  </div>
                </td>
                <td className="px-5 py-4">
                  <button
                    type="button"
                    onClick={() => onViewDetails?.(worker)}
                    className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-sky-400/60"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 8h.01" />
                      <path d="M11 12h1v4h1" />
                    </svg>
                    İncele
                  </button>
                </td>
              </motion.tr>
            ))}
            {!processedWorkers.length && (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-slate-300/60 text-sm">
                  Gösterilecek personel bulunamadı.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
