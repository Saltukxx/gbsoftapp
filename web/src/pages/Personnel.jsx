import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { useDashboard } from '../hooks/useDashboardData.jsx';
import WorkerTable from '../components/WorkerTable.jsx';
import WorkerDetailModal from '../components/WorkerDetailModal.jsx';

function StatCard({ title, value, meta }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="rounded-3xl border border-white/10 bg-slate-900/65 p-4 shadow-xl"
    >
      <p className="text-[11px] uppercase tracking-[0.32em] text-slate-300/80">{title}</p>
      <p className="mt-1 text-2xl font-display text-white">{value}</p>
      {meta && <p className="text-xs text-slate-300/70">{meta}</p>}
    </motion.article>
  );
}

export default function Personnel({ onBack }) {
  const { state, actions } = useDashboard();
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [detailWorkerId, setDetailWorkerId] = useState(null);

  const summary = useMemo(() => state.overview || {}, [state.overview]);
  const workers = state.filteredWorkers || [];

  const departments = useMemo(() => {
    const counts = new Map();
    workers.forEach((worker) => {
      const key = worker.regionLabel || worker.company || 'Diğer';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({ label, count }));
  }, [workers]);

  const filteredWorkers = useMemo(() => {
    if (selectedDepartment === 'all') {
      return workers;
    }
    return workers.filter((worker) => (worker.regionLabel || worker.company || 'Diğer') === selectedDepartment);
  }, [workers, selectedDepartment]);

  const cards = [
    {
      title: 'Toplam Kadro',
      value: summary.staffTotal ?? workers.length,
      meta: `${summary.staffAvailable ?? 0} kişi müsait • ${summary.staffAssigned ?? 0} görevde`
    },
    {
      title: 'Aktif Vardiya',
      value: summary.activeShift?.name || 'Planlanıyor',
      meta: summary.activeShift
        ? `${summary.activeShift.currentInstance?.workers?.length || 0} kişi görevde`
        : 'Aktif vardiya atanmadı'
    },
    {
      title: 'Bölge Sayısı',
      value: departments.length,
      meta: departments.slice(0, 2).map((item) => `${item.label}: ${item.count}`).join(' • ') || 'Veri yok'
    }
  ];

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="pointer-events-none absolute inset-0">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
          className="background-aurora"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-[11px] uppercase tracking-[0.35em] text-slate-300/70">Personel Yönetimi</p>
            <h1 className="text-3xl font-display text-white">Kadro Durumu</h1>
            <p className="text-sm text-slate-300/80">Tüm personel kayıtlarını inceleyin, filtreleyin ve yönetin.</p>
          </div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-sky-400/60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M15 18l-6-6 6-6" />
              </svg>
              Panele Dön
            </button>
          )}
        </motion.section>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {cards.map((card) => (
            <StatCard key={card.title} {...card} />
          ))}
        </div>

        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.05 }}
          className="rounded-3xl border border-white/10 bg-slate-900/65 p-6 shadow-xl space-y-4"
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Bölgeler</p>
              <p className="text-sm text-slate-200/85">Personeli hizmet verdiği bölgelere göre görüntüleyin.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDepartment('all')}
                className={`rounded-xl px-3 py-1 text-xs uppercase tracking-[0.2em] transition ${
                  selectedDepartment === 'all'
                    ? 'border border-sky-400/60 bg-sky-500/20 text-sky-100'
                    : 'border border-white/10 bg-white/5 text-slate-300/75 hover:border-sky-400/40'
                }`}
              >
                Tümü
              </button>
              {departments.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setSelectedDepartment(item.label)}
                  className={`rounded-xl px-3 py-1 text-xs uppercase tracking-[0.2em] transition ${
                    selectedDepartment === item.label
                      ? 'border border-sky-400/60 bg-sky-500/20 text-sky-100'
                      : 'border border-white/10 bg-white/5 text-slate-300/75 hover:border-sky-400/40'
                  }`}
                >
                  {item.label} ({item.count})
                </button>
              ))}
            </div>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="rounded-3xl border border-white/10 bg-slate-900/65 p-6 shadow-xl"
        >
          <WorkerTable
            workers={filteredWorkers}
            onSearch={actions.filterWorkers}
            searchTerm={state.workerQuery}
            onViewDetails={(worker) => setDetailWorkerId(worker.id)}
          />
        </motion.section>
      </div>

      <WorkerDetailModal
        open={detailWorkerId != null}
        worker={detailWorkerId != null ? state.workers.find((worker) => worker.id === detailWorkerId) || null : null}
        onClose={() => setDetailWorkerId(null)}
      />
    </div>
  );
}
