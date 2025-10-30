import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { useDashboard } from '../hooks/useDashboardData.jsx';

const sampleRatings = [
  {
    id: 'palandoken-2024-09-20',
    neighborhood: 'Palandöken',
    muhtar: 'Mehmet Aydın',
    overall: 4.6,
    street: 4.8,
    parks: 4.4,
    waste: 4.2,
    comment: 'Hafta başı temizlik yoğunlaştı, çöp konteynerleri düzenli boşaltılıyor.',
    updatedAt: '2024-09-20T07:45:00Z',
    reportedIssues: 1,
    trend: 'up'
  },
  {
    id: 'yildizkent-2024-09-19',
    neighborhood: 'Yıldızkent',
    muhtar: 'Selma Kurt',
    overall: 3.8,
    street: 4.0,
    parks: 3.5,
    waste: 3.6,
    comment: 'Park içindeki oyun alanında çöp birikmesi var, ekip talep edildi.',
    updatedAt: '2024-09-19T14:10:00Z',
    reportedIssues: 3,
    trend: 'down'
  },
  {
    id: 'cifte-minare-2024-09-19',
    neighborhood: 'Çifte Minare',
    muhtar: 'Halil Doğan',
    overall: 4.9,
    street: 5.0,
    parks: 4.7,
    waste: 4.9,
    comment: 'Merkez caddede haftalık yıkama sonrası memnuniyet yüksek.',
    updatedAt: '2024-09-19T09:20:00Z',
    reportedIssues: 0,
    trend: 'up'
  },
  {
    id: 'dadaskent-2024-09-18',
    neighborhood: 'Dadaşkent',
    muhtar: 'Aysun Şahin',
    overall: 3.2,
    street: 3.5,
    parks: 3.0,
    waste: 3.1,
    comment: 'Konteyner çevresinde koku şikayetleri sürüyor, takviye yıkama isteniyor.',
    updatedAt: '2024-09-18T17:55:00Z',
    reportedIssues: 5,
    trend: 'down'
  },
  {
    id: 'sekerhane-2024-09-18',
    neighborhood: 'Şekerhane',
    muhtar: 'Özgür Karaca',
    overall: 4.2,
    street: 4.1,
    parks: 4.4,
    waste: 4.0,
    comment: 'Gece vardiyası sonrası kaldırımlar temiz, parklar yeterli durumda.',
    updatedAt: '2024-09-18T08:05:00Z',
    reportedIssues: 2,
    trend: 'steady'
  },
  {
    id: 'kazim-karabekir-2024-09-17',
    neighborhood: 'Kâzım Karabekir',
    muhtar: 'Ufuk Yıldırım',
    overall: 2.9,
    street: 3.2,
    parks: 2.6,
    waste: 3.0,
    comment: 'Çarşı bölgesinde yoğunluk sonrası süpürme aksadı, acil rota revizyonu öneriliyor.',
    updatedAt: '2024-09-17T19:40:00Z',
    reportedIssues: 6,
    trend: 'down'
  }
];

const trendCopy = {
  up: { label: 'Trend: Yükseliş', tone: 'text-emerald-200 bg-emerald-500/20 border-emerald-500/40' },
  down: { label: 'Trend: Düşüş', tone: 'text-rose-200 bg-rose-500/20 border-rose-500/40' },
  steady: { label: 'Trend: Sabit', tone: 'text-sky-200 bg-sky-500/20 border-sky-500/40' }
};

function StatCard({ title, value, meta, accent }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 shadow-xl"
    >
      <p className="text-[11px] uppercase tracking-[0.32em] text-slate-300/70">{title}</p>
      <p className="mt-1 text-3xl font-display text-white">{value}</p>
      {meta && <p className="mt-1 text-xs text-slate-300/70">{meta}</p>}
      {accent && (
        <span className="mt-3 inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.25em] text-sky-200">
          {accent}
        </span>
      )}
    </motion.article>
  );
}

export default function NeighborhoodRatings({ onBack }) {
  const { state } = useDashboard();
  const [selectedArea, setSelectedArea] = useState('all');
  const [selectedTrend, setSelectedTrend] = useState('all');

  const ratings = useMemo(() => {
    const source = Array.isArray(state.neighborhoodRatings) && state.neighborhoodRatings.length ? state.neighborhoodRatings : sampleRatings;
    return source.map((entry) => ({
      ...entry,
      overall: Number(entry.overall || entry.cleanlinessScore || 0),
      updatedAt: entry.updatedAt || entry.submittedAt || entry.createdAt
    }));
  }, [state.neighborhoodRatings]);

  const neighborhoods = useMemo(() => {
    const unique = new Set(ratings.map((item) => item.neighborhood));
    return Array.from(unique).sort();
  }, [ratings]);

  const filteredRatings = useMemo(() => {
    return ratings.filter((entry) => {
      const areaMatch = selectedArea === 'all' || entry.neighborhood === selectedArea;
      const trendMatch = selectedTrend === 'all' || entry.trend === selectedTrend;
      return areaMatch && trendMatch;
    });
  }, [ratings, selectedArea, selectedTrend]);

  const summary = useMemo(() => {
    if (!ratings.length) {
      return {
        average: '—',
        total: 0,
        concerns: 0,
        topNeighborhood: '—'
      };
    }
    const sum = ratings.reduce((acc, entry) => acc + entry.overall, 0);
    const average = (sum / ratings.length).toFixed(1);
    const concerns = ratings.filter((entry) => entry.overall < 3.5).length;
    const topNeighborhood = [...ratings].sort((a, b) => b.overall - a.overall)[0]?.neighborhood || '—';
    return {
      average,
      total: ratings.length,
      concerns,
      topNeighborhood
    };
  }, [ratings]);

  const trendBreakdown = useMemo(() => {
    return ['up', 'steady', 'down'].map((key) => ({
      key,
      label: trendCopy[key].label,
      count: ratings.filter((entry) => entry.trend === key).length
    }));
  }, [ratings]);

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="pointer-events-none absolute inset-0">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease: 'easeOut' }}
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
            <p className="text-[11px] uppercase tracking-[0.35em] text-slate-300/70">Mahalle Geri Bildirimleri</p>
            <h1 className="text-3xl font-display text-white">Muhtar Temizlik Skorları</h1>
            <p className="text-sm text-slate-300/80">Muhtarların haftalık değerlendirmelerini izleyin, AI analizine aktarılacak verileri hazırlayın.</p>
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

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <StatCard title="Ortalama Skor" value={summary.average} meta="0-5 arası muhtar memnuniyeti" />
          <StatCard title="Toplam Geri Bildirim" value={summary.total} meta="Bu hafta gelen kayıt" />
          <StatCard title="Dikkat Gereken" value={summary.concerns} meta="3.5 altındaki mahalle" accent="AI takip önerisi" />
          <StatCard title="En Yüksek" value={summary.topNeighborhood} meta="Bu haftaki lider mahalle" />
        </div>

        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.05 }}
          className="rounded-3xl border border-white/10 bg-slate-900/65 p-6 shadow-xl space-y-4"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Filtreler</p>
              <p className="text-sm text-slate-300/80">Mahalle ve trend seçerek öncelikli alanları inceleyin.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-2">
              <label className="flex flex-col text-xs text-slate-300/70">
                <span className="mb-1">Mahalle</span>
                <select
                  value={selectedArea}
                  onChange={(event) => setSelectedArea(event.target.value)}
                  className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <option value="all">Tümü</option>
                  {neighborhoods.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col text-xs text-slate-300/70">
                <span className="mb-1">Trend</span>
                <select
                  value={selectedTrend}
                  onChange={(event) => setSelectedTrend(event.target.value)}
                  className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <option value="all">Tümü</option>
                  <option value="up">Yükseliş</option>
                  <option value="steady">Sabit</option>
                  <option value="down">Düşüş</option>
                </select>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {trendBreakdown.map((item) => (
              <div key={item.key} className={`rounded-2xl border px-4 py-4 ${trendCopy[item.key].tone}`}>
                <p className="text-xs uppercase tracking-[0.25em] text-white/80">{trendCopy[item.key].label}</p>
                <p className="mt-2 text-2xl font-display text-white">{item.count}</p>
                <p className="text-xs text-white/80">Mahalle raporu</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-3xl border border-white/10 shadow-glow">
            <table className="min-w-full divide-y divide-white/10 text-left">
              <thead className="bg-white/5 text-xs uppercase tracking-[0.25em] text-slate-300/60">
                <tr>
                  <th className="px-5 py-4">Mahalle</th>
                  <th className="px-5 py-4">Muhtar</th>
                  <th className="px-5 py-4">Genel</th>
                  <th className="px-5 py-4">Sokak</th>
                  <th className="px-5 py-4">Park</th>
                  <th className="px-5 py-4">Atık</th>
                  <th className="px-5 py-4">Durum</th>
                  <th className="px-5 py-4">Güncelleme</th>
                  <th className="px-5 py-4">Not</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm text-slate-200/90">
                {filteredRatings.map((entry, index) => {
                  const trend = trendCopy[entry.trend] || trendCopy.steady;
                  const updated = entry.updatedAt ? new Date(entry.updatedAt) : null;
                  const updatedLabel = updated ? updated.toLocaleString('tr-TR', { hour12: false }) : '—';
                  return (
                    <motion.tr
                      key={entry.id || `${entry.neighborhood}-${index}`}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.02 }}
                      className="odd:bg-white/[0.02] even:bg-white/[0.04]"
                    >
                      <td className="px-5 py-3 font-medium text-white">{entry.neighborhood}</td>
                      <td className="px-5 py-3">{entry.muhtar || '—'}</td>
                      <td className="px-5 py-3 text-white">{entry.overall?.toFixed ? entry.overall.toFixed(1) : entry.overall}</td>
                      <td className="px-5 py-3">{entry.street?.toFixed ? entry.street.toFixed(1) : entry.street ?? '—'}</td>
                      <td className="px-5 py-3">{entry.parks?.toFixed ? entry.parks.toFixed(1) : entry.parks ?? '—'}</td>
                      <td className="px-5 py-3">{entry.waste?.toFixed ? entry.waste.toFixed(1) : entry.waste ?? '—'}</td>
                      <td className="px-5 py-3">
                        <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${trend.tone}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {trend.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-200/80">{updatedLabel}</td>
                      <td className="px-5 py-3 text-slate-300/80">
                        <span className="line-clamp-2">{entry.comment || '—'}</span>
                      </td>
                    </motion.tr>
                  );
                })}
                {!filteredRatings.length && (
                  <tr>
                    <td colSpan={9} className="px-5 py-6 text-center text-sm text-slate-300/70">
                      Henüz kayıt bulunmuyor. Harici sistemden gelen veriler burada listelenecek.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/80 via-slate-900/60 to-slate-800/50 p-6 shadow-xl"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">AI İçgörüleri İçin Hazırlık</p>
              <h2 className="text-2xl font-display text-white">Öncelikli Aksiyon Alanları</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300/70">
              <span>Veriler harici kaynaktan eşlenecek</span>
              <span>•</span>
              <span>AI pipeline: haftalık</span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {ratings
              .filter((entry) => entry.overall < 3.5)
              .slice(0, 3)
              .map((entry) => (
                <div key={entry.id} className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm text-rose-100">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-white">{entry.neighborhood}</h3>
                    <span className="rounded-full border border-rose-300/60 bg-rose-500/20 px-2 py-1 text-[11px] uppercase tracking-[0.25em]">Risk</span>
                  </div>
                  <p className="mt-2 text-xs text-rose-200/80">Muhtar: {entry.muhtar || '—'}</p>
                  <p className="mt-3 text-sm text-rose-100/85">{entry.comment || 'Geri bildirim bekleniyor.'}</p>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-xs text-rose-100/80">
                    <div>
                      <p className="uppercase tracking-[0.2em] text-rose-200/70">Genel</p>
                      <p className="text-lg font-display text-white">{entry.overall?.toFixed ? entry.overall.toFixed(1) : entry.overall}</p>
                    </div>
                    <div>
                      <p className="uppercase tracking-[0.2em] text-rose-200/70">Park</p>
                      <p className="text-lg font-display text-white">{entry.parks?.toFixed ? entry.parks.toFixed(1) : entry.parks ?? '—'}</p>
                    </div>
                    <div>
                      <p className="uppercase tracking-[0.2em] text-rose-200/70">Atık</p>
                      <p className="text-lg font-display text-white">{entry.waste?.toFixed ? entry.waste.toFixed(1) : entry.waste ?? '—'}</p>
                    </div>
                  </div>
                </div>
              ))}
            {ratings.filter((entry) => entry.overall < 3.5).length === 0 && (
              <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-6 text-sm text-emerald-100">
                <h3 className="text-lg font-display text-white">Tüm mahalleler 3.5 üzeri</h3>
                <p className="mt-2 text-sm text-emerald-100/80">AI analizi haftalık sonuç kümesini aldıktan sonra bu alan öncelik önerilerini gösterecek.</p>
              </div>
            )}
          </div>
        </motion.section>
      </div>
    </div>
  );
}
