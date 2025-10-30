import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useDashboard } from '../hooks/useDashboardData.jsx';
import { useAuth } from '../hooks/useAuth.jsx';

const MOCK_ANALYTICS = {
  utilizationTrend: [
    { period: 'Ağu 12', utilization: 84, target: 88 },
    { period: 'Ağu 19', utilization: 86, target: 88 },
    { period: 'Ağu 26', utilization: 89, target: 90 },
    { period: 'Eyl 02', utilization: 91, target: 91 },
    { period: 'Eyl 09', utilization: 92, target: 92 }
  ],
  overtimeByRegion: [
    { region: 'Merkez', hours: 36 },
    { region: 'Yakutiye', hours: 28 },
    { region: 'Aziziye', hours: 22 },
    { region: 'Palandöken', hours: 18 }
  ],
  completionByShift: [
    { shift: 'Gündüz', completion: 92 },
    { shift: 'Ara', completion: 87 },
    { shift: 'Gece', completion: 82 }
  ],
  vehicleHealthTrend: [
    { period: 'Ağu', readiness: 76, incidents: 5 },
    { period: 'Eyl', readiness: 81, incidents: 4 },
    { period: 'Eki', readiness: 85, incidents: 3 }
  ],
  workerHighlights: [
    { name: 'Ayşe Yılmaz', role: 'Supervisor', utilization: 96, overtime: 1.5, shiftName: 'Merkez Gündüz' },
    { name: 'Hasan Çelik', role: 'Driver', utilization: 92, overtime: 0.5, shiftName: 'Yakutiye Ara' },
    { name: 'Fatma Aksoy', role: 'Driver', utilization: 89, overtime: 0, shiftName: 'Aziziye Gece' },
    { name: 'Mehmet Kaya', role: 'Equipment Operator', utilization: 88, overtime: 0.8, shiftName: 'Palandöken Gündüz' }
  ],
  riskSignals: [
    { label: 'Kapasite üstü personel', count: 3, change: '+1' },
    { label: 'Bakımda araçlar', count: 5, change: '-2' },
    { label: 'Geciken vardiyalar', count: 2, change: '+0' }
  ]
};

const CHART_COLORS = ['#38bdf8', '#6366f1', '#22d3ee', '#f97316', '#facc15'];

const SUMMARY_CARD_META = {
  staffing: {
    gradient: 'from-emerald-500/25 via-sky-500/10 to-indigo-500/10',
    border: 'border-emerald-400/40',
    icon: (props) => (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" {...props}>
        <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" />
        <path d="M4.6 19a7.4 7.4 0 0 1 14.8 0" />
      </svg>
    )
  },
  overtime: {
    gradient: 'from-rose-500/25 via-orange-500/10 to-amber-500/10',
    border: 'border-rose-400/40',
    icon: (props) => (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" {...props}>
        <circle cx="12" cy="12" r="7" />
        <path d="m12 8-1 4h4" />
      </svg>
    )
  },
  routes: {
    gradient: 'from-sky-500/20 via-indigo-500/10 to-violet-500/10',
    border: 'border-sky-400/40',
    icon: (props) => (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" {...props}>
        <path d="M3 5h5v5H3Z" />
        <path d="M16 4h5v5h-5Z" />
        <path d="M16 15h5v5h-5Z" />
        <path d="m8 7 5 2 5-2" />
        <path d="m8 17 5-2 5 2" />
      </svg>
    )
  }
};

const DEFAULT_CARD_META = {
  gradient: 'from-slate-500/15 via-slate-500/10 to-slate-900/60',
  border: 'border-white/10',
  icon: (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" {...props}>
      <path d="M4 12h16" />
      <path d="M12 4v16" />
    </svg>
  )
};

const RISK_COLOR_META = [
  {
    dot: 'bg-rose-400',
    gradient: 'from-rose-500/20 via-rose-500/10 to-transparent',
    badge: 'border-rose-400/30 bg-rose-500/10 text-rose-200',
    bar: 'bg-rose-400/50'
  },
  {
    dot: 'bg-amber-400',
    gradient: 'from-amber-500/20 via-amber-500/10 to-transparent',
    badge: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
    bar: 'bg-amber-400/50'
  },
  {
    dot: 'bg-sky-400',
    gradient: 'from-sky-500/20 via-sky-500/10 to-transparent',
    badge: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
    bar: 'bg-sky-400/50'
  }
];

function formatDate(value) {
  if (!value) return '-';
  try {
    return new Date(value).toLocaleString('tr-TR', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  } catch (error) {
    return value;
  }
}

function formatPercent(value) {
  if (value == null || Number.isNaN(Number(value))) {
    return '-';
  }
  return `${Number(value).toFixed(1)}%`;
}

function formatHours(value) {
  if (value == null || Number.isNaN(Number(value))) {
    return '0 saat';
  }
  const hours = Number(value)
    .toFixed(1)
    .replace('.0', '');
  return `${hours} saat`;
}

function pickChangeValue(...candidates) {
  for (const candidate of candidates) {
    if (candidate == null) {
      continue;
    }
    const numeric = typeof candidate === 'string' ? Number.parseFloat(candidate) : Number(candidate);
    if (Number.isFinite(numeric)) {
      return numeric;
    }
  }
  return null;
}

function formatDelta(value, suffix = '%') {
  if (value == null) {
    return 'Stabil';
  }
  const numeric = typeof value === 'string' ? Number.parseFloat(value) : Number(value);
  if (!Number.isFinite(numeric)) {
    return String(value);
  }
  const rounded = Math.abs(numeric) < 0.1 ? 0 : numeric;
  const formatted = Number(Math.abs(rounded)).toFixed(1).replace(/\.0$/, '');
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return rounded === 0 ? `0${suffix}` : `${sign}${formatted}${suffix}`;
}

function EmptyChartState({ message }) {
  return (
    <div className="flex h-full items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/5 text-xs text-slate-300/70">
      {message}
    </div>
  );
}

export default function OperationsReports({ onBack }) {
  const { state, actions } = useDashboard();
  const { user } = useAuth();
  const role = user?.role || 'admin';
  const isAdmin = role === 'admin';
  const latest = state.reports?.latest || null;
  const runs = state.reports?.runs || [];
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [recipients, setRecipients] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (latest?.periodStart && latest?.periodEnd) {
      setStartDate(latest.periodStart);
      setEndDate(latest.periodEnd);
    }
  }, [latest?.periodStart, latest?.periodEnd]);

  const summaryCards = useMemo(() => {
    if (!latest?.summary) {
      return [];
    }
    const { staffing, overtime, routes } = latest.summary;
    const staffingChange = pickChangeValue(staffing?.delta, staffing?.change, staffing?.changePercent, staffing?.utilizationDelta);
    const overtimeChange = pickChangeValue(overtime?.delta, overtime?.change, overtime?.changePercent, overtime?.trend);
    const routeChange = pickChangeValue(routes?.delta, routes?.change, routes?.changePercent, routes?.trend);
    return [
      {
        id: 'staffing',
        title: 'Personel Kullanımı',
        value: formatPercent(staffing?.utilizationRate),
        footer: `${staffing?.assignedWorkers || 0}/${staffing?.totalWorkers || 0} görevde`,
        trend: formatDelta(staffingChange),
        helper: 'Aktif personel verimliliği'
      },
      {
        id: 'overtime',
        title: 'Fazla Mesai',
        value: formatHours(overtime?.totalDeclaredOvertime ?? 0),
        footer: `${overtime?.overCapacityCount || 0} personel kapasite üstü`,
        trend: formatDelta(overtimeChange, ' saat'),
        helper: 'Bildirilmiş toplam fazla mesai'
      },
      {
        id: 'routes',
        title: 'Rota Tamamlanma',
        value: formatPercent(routes?.vehicleCompletionRate),
        footer: `${routes?.completedVehicleAssignments || 0}/${routes?.totalVehicleAssignments || 0} araç tamamlandı`,
        trend: formatDelta(routeChange),
        helper: 'Son raporla karşılaştırma'
      }
    ];
  }, [latest?.summary]);

  const analytics = useMemo(() => {
    const base = JSON.parse(JSON.stringify(MOCK_ANALYTICS));
    if (!latest?.summary) {
      return base;
    }

    const utilizationTrend = base.utilizationTrend.map((entry, idx) => {
      if (idx !== base.utilizationTrend.length - 1) {
        return entry;
      }
      const liveRate = Number(latest.summary?.staffing?.utilizationRate ?? entry.utilization);
      return {
        ...entry,
        utilization: Number.isFinite(liveRate) ? liveRate : entry.utilization,
        target: Number(entry.target ?? 92)
      };
    });

    const workerUtilization = latest.details?.workerUtilization || [];
    const workerHighlights = workerUtilization.length
      ? workerUtilization.slice(0, 4).map((worker) => ({
        name: worker.name || 'Personel',
        role: worker.position || worker.title || 'Görevli',
        utilization: Number(worker.utilizationPercent ?? 0),
        overtime: Number(worker.declaredOvertime ?? 0),
        shiftName: worker.shiftCount ? `${worker.shiftCount} görev` : worker.shiftName || '—'
      }))
      : base.workerHighlights;

    const overtimeByRegion = workerUtilization.length
      ? workerUtilization.reduce((acc, worker) => {
        const key = worker.region || worker.preferredRegion || 'Diğer';
        const bucket = acc.get(key) || { region: key, hours: 0 };
        bucket.hours += Number(worker.declaredOvertime || 0);
        acc.set(key, bucket);
        return acc;
      }, new Map())
      : null;

    const overtimeRegionArray = overtimeByRegion
      ? Array.from(overtimeByRegion.values())
          .filter((item) => item.hours > 0)
          .sort((a, b) => b.hours - a.hours)
          .slice(0, 4)
      : base.overtimeByRegion;

    const completionByShift = (latest.details?.routeCompletion || []).length
      ? latest.details.routeCompletion.slice(0, 5).map((route) => ({
        shift: route.shiftName || route.shiftDate || `#${route.shiftInstanceId}`,
        completion: Number(route.completionRate ?? 0)
      }))
      : base.completionByShift;

    const completionByShiftWithColor = completionByShift.map((entry, index) => ({
      ...entry,
      fill: CHART_COLORS[index % CHART_COLORS.length]
    }));

    const overCapacity = latest.details?.overCapacity || [];
    const riskSignals = overCapacity.length
      ? [
        {
          label: 'Kapasite üstü personel',
          count: overCapacity.length,
          change: overCapacity.length > 3 ? '+1' : '+0'
        },
        base.riskSignals[1],
        base.riskSignals[2]
      ]
      : base.riskSignals;

    const topRegion = overtimeRegionArray?.[0];
    const topShift = completionByShiftWithColor?.[0];
    const riskTotal = riskSignals.reduce((total, signal) => total + Number.parseFloat(signal.count || 0), 0);

    const insights = [
      {
        id: 'overtime-hotspot',
        title: 'Fazla mesai yoğunluğu',
        description: topRegion ? `${topRegion.region} bölgesi` : 'Veri yok',
        metric: topRegion ? formatHours(topRegion.hours) : '0 saat'
      },
      {
        id: 'shift-champion',
        title: 'En yüksek tamamlanma',
        description: topShift ? topShift.shift : 'Belirlenemedi',
        metric: topShift ? formatPercent(topShift.completion) : '0%'
      },
      {
        id: 'risk-index',
        title: 'Risk göstergeleri',
        description: 'Toplam açık alarm',
        metric: riskTotal ? `${riskTotal}` : '0'
      }
    ];

    return {
      ...base,
      utilizationTrend,
      workerHighlights,
      overtimeByRegion: overtimeRegionArray,
      completionByShift: completionByShiftWithColor,
      riskSignals,
      insights
    };
  }, [latest]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!isAdmin) {
      return;
    }
    setSubmitting(true);
    try {
      await actions.triggerOperationsReport({ startDate, endDate, recipients });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <div className="relative mb-8 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-950/90 via-slate-900/70 to-slate-900/60 p-6 shadow-2xl">
        <div className="absolute -right-16 top-0 h-40 w-40 rounded-full bg-sky-500/20 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-16 -left-6 h-48 w-48 rounded-full bg-indigo-500/20 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-sm text-white transition hover:border-sky-400/60 hover:bg-white/15"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="m12 19-7-7 7-7" />
                  <path d="M19 12H5" />
                </svg>
                Geri
              </button>
            )}
            <div>
              <p className="text-[11px] uppercase tracking-[0.44em] text-slate-200/80">Analitik Pano</p>
              <h2 className="mt-1 text-3xl font-semibold text-white">Operasyon Analiz Raporları</h2>
              <p className="mt-2 max-w-md text-sm text-slate-200/70">
                Operasyon performansınızı gerçek zamanlı trendler, risk uyarıları ve veri destekli önerilerle takip edin.
              </p>
            </div>
          </div>
          {latest?.generatedAt && (
            <div className="flex flex-col items-start gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-slate-100/80">
              <span className="text-[11px] uppercase tracking-[0.32em] text-slate-200/70">Son güncelleme</span>
              <span className="text-sm font-semibold text-white">{formatDate(latest.generatedAt)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {summaryCards.length ? summaryCards.map((card) => {
          const meta = SUMMARY_CARD_META[card.id] || DEFAULT_CARD_META;
          return (
            <div
              key={card.id}
              className={`relative overflow-hidden rounded-3xl border ${meta.border} bg-slate-900/70 p-5 shadow-lg transition focus-within:-translate-y-1 hover:-translate-y-1`}
            >
              <div className={`absolute -right-4 -top-6 h-28 w-28 rounded-full bg-gradient-to-br ${meta.gradient} blur-xl`} aria-hidden="true" />
              <div className="relative flex items-start justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.32em] text-slate-200/70">{card.title}</p>
                  <p className="mt-3 text-2xl font-semibold text-white">{card.value}</p>
                </div>
                <div className="flex flex-col items-end">
                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-slate-100/80">{card.trend}</span>
                  <div className="mt-3 text-slate-100/80">
                    {meta.icon({ className: 'h-9 w-9 text-slate-100/80' })}
                  </div>
                </div>
              </div>
              <p className="relative mt-4 text-xs text-slate-200/70">{card.footer}</p>
              {card.helper && (
                <p className="relative mt-2 text-[11px] uppercase tracking-[0.24em] text-slate-400/70">{card.helper}</p>
              )}
            </div>
          );
        }) : (
          <div className="rounded-3xl border border-dashed border-white/15 bg-gradient-to-br from-slate-900/80 via-slate-900/60 to-slate-900/80 p-6 text-center text-slate-300">
            Henüz rapor oluşturulmamış. Aşağıdan ilk raporu başlatın.
          </div>
        )}
      </div>

      <div className="mb-10 grid gap-4 sm:grid-cols-3">
        {analytics.insights?.map((insight) => (
          <div
            key={insight.id}
            className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/70 via-slate-900/60 to-slate-900/70 p-5 shadow-lg backdrop-blur"
          >
            <div className="absolute -left-10 top-1/2 h-24 w-24 -translate-y-1/2 rounded-full bg-sky-500/10 blur-2xl" aria-hidden="true" />
            <p className="text-[11px] uppercase tracking-[0.32em] text-slate-300/70">{insight.title}</p>
            <div className="mt-3 flex items-baseline justify-between">
              <p className="text-lg font-semibold text-white">{insight.description}</p>
              <span className="rounded-full border border-sky-300/40 bg-sky-400/10 px-3 py-1 text-sm font-semibold text-sky-200">{insight.metric}</span>
            </div>
          </div>
        ))}
      </div>

      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mb-10 space-y-6"
      >
        <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.32em] text-slate-300/70">Canlı İstatistikler</p>
            <h3 className="text-lg font-semibold text-white">Detaylı Analiz Görünümü</h3>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.32em] text-slate-300/70">Trend</p>
                <h4 className="text-base font-semibold text-white">Personel kullanım trendi</h4>
              </div>
              <span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs text-sky-200">
                Hedef: {formatPercent(analytics.utilizationTrend.at(-1)?.target)}
              </span>
            </div>
            <div className="h-64">
              {analytics.utilizationTrend.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.utilizationTrend} margin={{ top: 10, right: 24, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="period" stroke="#cbd5f5" tick={{ fontSize: 12 }} />
                    <YAxis stroke="#cbd5f5" tickFormatter={(value) => `${value}%`} tick={{ fontSize: 12 }} domain={[70, 100]} />
                    <Tooltip formatter={(value) => `${value}%`} contentStyle={{ backgroundColor: '#0f172a', borderRadius: 12, border: '1px solid rgba(148, 163, 184, 0.4)' }} />
                    <Area type="monotone" dataKey="target" stroke="#22d3ee" strokeWidth={2} fill="rgba(34,211,238,0.15)" name="Hedef" />
                    <Area type="monotone" dataKey="utilization" stroke="#6366f1" strokeWidth={3} fill="rgba(99,102,241,0.2)" name="Gerçekleşen" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartState message="Trend verisi bulunamadı." />
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-xl">
            <h4 className="text-base font-semibold text-white">Risk ve uyarı sinyalleri</h4>
            <p className="mt-1 text-xs text-slate-300/70">AI tarafından izlenen başlıca operasyonel risk göstergeleri.</p>
            <ul className="mt-4 space-y-3 text-sm text-slate-200">
              {analytics.riskSignals.map((signal, index) => {
                const meta = RISK_COLOR_META[index] || RISK_COLOR_META[RISK_COLOR_META.length - 1];
                const changeLabel = typeof signal.change === 'string' ? signal.change.trim() : String(signal.change ?? '');
                const isNegative = changeLabel.startsWith('-');
                const badgeClass = isNegative
                  ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                  : meta?.badge || 'border-rose-400/30 bg-rose-500/10 text-rose-200';
                return (
                  <li
                    key={signal.label}
                    className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 px-4 py-4"
                  >
                    <div className={`absolute inset-y-0 left-0 w-1 rounded-l-2xl ${meta?.bar || 'bg-sky-500/40'}`} aria-hidden="true" />
                    <div className={`absolute -right-8 top-0 h-20 w-20 bg-gradient-to-br ${meta?.gradient || 'from-sky-500/15 via-sky-500/5 to-transparent'} blur-2xl`} aria-hidden="true" />
                    <div className="relative flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className={`h-2.5 w-2.5 rounded-full ${meta?.dot || 'bg-sky-400'}`} />
                        <div>
                          <p className="font-semibold text-white">{signal.label}</p>
                          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-300/70">Son rapor</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-semibold text-sky-200">{signal.count}</div>
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}>
                          <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">
                            {isNegative ? (
                              <g>
                                <path d="M12 7v10" />
                                <path d="m6 13 6 6 6-6" />
                              </g>
                            ) : (
                              <g>
                                <path d="M12 17V7" />
                                <path d="m6 11 6-6 6 6" />
                              </g>
                            )}
                          </svg>
                          {changeLabel || 'Stabil'}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-xl lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-base font-semibold text-white">Bölge bazlı fazla mesai</h4>
              <span className="text-xs text-slate-300/70">Saat</span>
            </div>
            <div className="h-64">
              {analytics.overtimeByRegion.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.overtimeByRegion} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="region" stroke="#cbd5f5" tick={{ fontSize: 12 }} />
                    <YAxis stroke="#cbd5f5" tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value) => `${value} saat`} contentStyle={{ backgroundColor: '#0f172a', borderRadius: 12, border: '1px solid rgba(148, 163, 184, 0.4)' }} />
                    <Bar dataKey="hours" name="Fazla mesai" radius={[10, 10, 4, 4]} fill="#38bdf8" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartState message="Fazla mesai verisi bulunamadı." />
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-xl">
            <h4 className="text-base font-semibold text-white">Vardiya tamamlanma oranları</h4>
            <div className="mt-4 h-60">
              {analytics.completionByShift.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.completionByShift}
                      dataKey="completion"
                      nameKey="shift"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={4}
                    />
                    <Tooltip formatter={(value) => formatPercent(value)} contentStyle={{ backgroundColor: '#0f172a', borderRadius: 12, border: '1px solid rgba(148, 163, 184, 0.4)' }} />
                    <Legend verticalAlign="bottom" height={36} iconSize={10} wrapperStyle={{ fontSize: 12, color: '#e2e8f0' }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartState message="Tamamlanma verisi bulunamadı." />
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-xl lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h4 className="text-base font-semibold text-white">Araç hazır olma ve olaylar</h4>
              <span className="text-xs text-slate-300/70">Aylık görünüm</span>
            </div>
            <div className="h-64">
              {analytics.vehicleHealthTrend.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analytics.vehicleHealthTrend} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="period" stroke="#cbd5f5" tick={{ fontSize: 12 }} />
                    <YAxis yAxisId="left" stroke="#f8fafc" tickFormatter={(value) => `${value}%`} tick={{ fontSize: 12 }} domain={[60, 100]} />
                    <YAxis yAxisId="right" orientation="right" stroke="#f87171" tick={{ fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderRadius: 12, border: '1px solid rgba(148, 163, 184, 0.4)' }}
                      formatter={(value, label) => (label === 'readiness' ? `${value}%` : `${value} olay`)}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, color: '#e2e8f0' }} />
                    <Line type="monotone" yAxisId="left" dataKey="readiness" name="Hazırlık" stroke="#22d3ee" strokeWidth={3} dot={{ r: 4 }} />
                    <Line type="monotone" yAxisId="right" dataKey="incidents" name="Olay" stroke="#f97316" strokeWidth={2} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartState message="Araç verisi bulunamadı." />
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-xl">
            <h4 className="text-base font-semibold text-white">Öne çıkan ekip üyeleri</h4>
            <p className="mt-1 text-xs text-slate-300/70">Verimlilik, güvenilirlik ve kapasite kullanımı baz alınarak sıralanmıştır.</p>
            <div className="mt-4 space-y-4">
              {analytics.workerHighlights.map((worker, index) => (
                <div key={worker.name} className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/80 via-slate-900/60 to-slate-900/70 p-4">
                  <div className="absolute -right-10 top-0 h-24 w-24 rounded-full bg-emerald-500/10 blur-2xl" aria-hidden="true" />
                  <div className="relative flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white">
                        {index + 1}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">{worker.name}</p>
                        <p className="text-xs text-slate-300/70">{worker.role}</p>
                      </div>
                    </div>
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-200">
                      {formatPercent(worker.utilization)}
                    </span>
                  </div>
                  <div className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-indigo-400"
                      style={{ width: `${Math.min(100, Math.max(0, worker.utilization))}%` }}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-300/80">
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5">
                      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <path d="M12 5v14" />
                        <path d="M5 12h14" />
                      </svg>
                      {formatHours(worker.overtime)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-sky-100/90">
                      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <path d="m5 11 7-7 7 7" />
                        <path d="M5 19h14" />
                      </svg>
                      {worker.shiftName}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative mb-10 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-950/85 via-slate-900/70 to-slate-900/60 p-6 shadow-2xl"
      >
        <div className="absolute -right-20 top-1/2 h-44 w-44 -translate-y-1/2 rounded-full bg-indigo-500/15 blur-3xl" aria-hidden="true" />
        <div className="absolute -left-16 -bottom-10 h-40 w-40 rounded-full bg-sky-500/15 blur-3xl" aria-hidden="true" />
        <header className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.32em] text-slate-300/70">Planlı Üretim</p>
            <h3 className="text-lg font-semibold text-white">Yeni rapor oluştur</h3>
          </div>
          {latest?.generatedAt && (
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-slate-100/80">
              Son rapor: {formatDate(latest.generatedAt)}
            </span>
          )}
        </header>

        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-2 text-sm text-slate-200">
            <span>Dönem Başlangıç</span>
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2 text-slate-100 shadow-inner focus:outline-none focus:ring-2 focus:ring-sky-400"
              required
            />
          </label>
          <label className="flex flex-col gap-2 text-sm text-slate-200">
            <span>Dönem Bitiş</span>
            <input
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2 text-slate-100 shadow-inner focus:outline-none focus:ring-2 focus:ring-sky-400"
              required
            />
          </label>
          <label className="flex flex-col gap-2 text-sm text-slate-200 sm:col-span-1 sm:justify-end">
            <span>E-posta (opsiyonel)</span>
            <input
              type="text"
              value={recipients}
              onChange={(event) => setRecipients(event.target.value)}
              placeholder="rapor@example.com, ekip@example.com"
              className="rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </label>
          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-300/70">
              Rapor çıktıları CSV ve PDF olarak hazırlanır, belirtilen adreslere gönderilir ve geçmişe kaydedilir.
            </p>
            <button
              type="submit"
              disabled={!isAdmin || submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-500 px-4 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M21 12a9 9 0 1 1-9-9" />
                  <path d="M21 3v6h-6" />
                </svg>
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M12 5v14" />
                  <path d="M5 12h14" />
                </svg>
              )}
              {isAdmin ? 'Raporu Oluştur' : 'Yalnızca görüntüleme'}
            </button>
          </div>
        </form>
      </motion.section>

      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-950/85 via-slate-900/65 to-slate-900/55 p-6 shadow-2xl">
        <div className="absolute -right-24 top-0 h-48 w-48 rounded-full bg-sky-500/15 blur-3xl" aria-hidden="true" />
        <div className="absolute -left-16 bottom-0 h-44 w-44 rounded-full bg-emerald-500/10 blur-3xl" aria-hidden="true" />
        <header className="relative mb-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.32em] text-slate-300/70">Geçmiş Kayıtlar</p>
            <h3 className="text-lg font-semibold text-white">Oluşturulan raporlar</h3>
          </div>
          <span className="hidden rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200/75 sm:inline">
            {runs.length} kayıt
          </span>
        </header>

        <div className="relative">
          {runs.length ? (
            <div className="overflow-x-auto rounded-2xl border border-white/5 bg-slate-950/40">
              <table className="min-w-full divide-y divide-white/10 text-sm text-slate-200">
                <thead className="bg-white/5 text-xs uppercase tracking-wide text-slate-300/70">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-left">Dönem</th>
                    <th scope="col" className="px-4 py-3 text-left">Durum</th>
                    <th scope="col" className="px-4 py-3 text-left">Üretilme</th>
                    <th scope="col" className="px-4 py-3 text-left">E-posta</th>
                    <th scope="col" className="px-4 py-3 text-right">İndir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {runs.map((run) => (
                    <tr key={run.id} className="transition hover:bg-white/5">
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{run.periodStart} – {run.periodEnd}</div>
                        <div className="text-xs text-slate-300/70">#{run.id}</div>
                      </td>
                      <td className="px-4 py-3 text-sm capitalize">
                        {run.status === 'delivered'
                          ? 'E-posta gönderildi'
                          : run.status === 'ready'
                            ? 'Hazır'
                            : run.status === 'generating'
                              ? 'Hazırlanıyor'
                              : run.status === 'failed'
                                ? 'Hata'
                                : run.status}
                        {run.error && (
                          <div className="text-xs text-rose-300">{run.error}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-200/80">{formatDate(run.generatedAt)}</td>
                      <td className="px-4 py-3 text-xs text-slate-300/70">
                        {run.recipients?.length ? run.recipients.join(', ') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => actions.downloadReport({ id: run.id, type: 'pdf' })}
                            disabled={!run.pdfPath || run.status === 'generating'}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-3 py-1 text-xs text-white transition hover:border-sky-400/60 hover:bg-sky-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => actions.downloadReport({ id: run.id, type: 'csv' })}
                            disabled={!run.csvPath || run.status === 'generating'}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-3 py-1 text-xs text-white transition hover:border-emerald-400/60 hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            CSV
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex min-h-[120px] items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/5 text-sm text-slate-300/75">
              Henüz rapor geçmişi bulunmuyor.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
