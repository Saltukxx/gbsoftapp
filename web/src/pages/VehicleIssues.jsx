import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useDashboard } from '../hooks/useDashboardData.jsx';
import { useAuth } from '../hooks/useAuth.jsx';

const STATUS_OPTIONS = [
  { value: 'open', label: 'Açık', tone: 'bg-rose-500/15 text-rose-100 border border-rose-400/40' },
  { value: 'in_progress', label: 'Serviste', tone: 'bg-amber-500/15 text-amber-100 border border-amber-400/40' },
  { value: 'resolved', label: 'Kapandı', tone: 'bg-emerald-500/15 text-emerald-100 border border-emerald-400/40' }
];

const STATUS_LABELS = STATUS_OPTIONS.reduce((acc, option) => {
  acc[option.value] = option;
  return acc;
}, {});

const SEVERITY_META = {
  low: { label: 'Düşük', tone: 'bg-emerald-500/15 text-emerald-100 border border-emerald-400/40' },
  medium: { label: 'Orta', tone: 'bg-amber-500/15 text-amber-100 border border-amber-400/40' },
  high: { label: 'Yüksek', tone: 'bg-rose-500/15 text-rose-100 border border-rose-400/40' },
  critical: { label: 'Kritik', tone: 'bg-rose-600/20 text-rose-100 border border-rose-500/50' }
};

const SEVERITY_FILTERS = Object.keys(SEVERITY_META).map((key) => ({
  value: key,
  label: SEVERITY_META[key].label,
  tone: SEVERITY_META[key].tone
}));

const SORT_OPTIONS = [
  { id: 'reportedAt', label: 'Son Raporlama', accessor: (issue) => new Date(issue.reportedAt || 0).getTime() },
  { id: 'severity', label: 'Öncelik', accessor: (issue) => ['low', 'medium', 'high', 'critical'].indexOf(issue.severity || 'medium') },
  { id: 'status', label: 'Durum', accessor: (issue) => ['open', 'in_progress', 'resolved'].indexOf(issue.status || 'open') }
];

function formatDate(value) {
  if (!value) {
    return '—';
  }
  try {
    return format(new Date(value), "d MMM yyyy HH:mm", { locale: tr });
  } catch (error) {
    return value;
  }
}

function IssueSummaryCards({ issues }) {
  const summary = useMemo(() => {
    const countsByStatus = { open: 0, in_progress: 0, resolved: 0 };
    const countsBySeverity = { low: 0, medium: 0, high: 0, critical: 0 };
    const vehicleSet = new Set();

    issues.forEach((issue) => {
      const status = issue.status || 'open';
      const severity = issue.severity || 'medium';
      if (countsByStatus[status] !== undefined) {
        countsByStatus[status] += 1;
      }
      if (countsBySeverity[severity] !== undefined) {
        countsBySeverity[severity] += 1;
      }
      if (status !== 'resolved') {
        vehicleSet.add(issue.vehicleId);
      }
    });

    const total = issues.length;
    return {
      total,
      countsByStatus,
      countsBySeverity,
      activeVehicles: vehicleSet.size
    };
  }, [issues]);

  const cards = [
    {
      title: 'Toplam Arıza',
      value: summary.total,
      meta: `${summary.countsByStatus.open} açık, ${summary.countsByStatus.in_progress} serviste`,
      gradient: 'from-rose-500/40 to-amber-500/40'
    },
    {
      title: 'Servisteki Araç',
      value: summary.activeVehicles,
      meta: `${summary.countsByStatus.resolved} kayıt kapandı`,
      gradient: 'from-amber-500/40 to-emerald-500/40'
    },
    {
      title: 'Kritik Seviyeler',
      value: summary.countsBySeverity.critical + summary.countsBySeverity.high,
      meta: `Yüksek ${summary.countsBySeverity.high}, kritik ${summary.countsBySeverity.critical}`,
      gradient: 'from-rose-600/40 to-rose-500/30'
    }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {cards.map((card, index) => (
        <motion.article
          key={card.title}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.08, duration: 0.4 }}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900/70 p-5"
        >
          <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} opacity-50`} />
          <div className="relative space-y-2">
            <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">{card.title}</p>
            <p className="text-3xl font-display text-white">{card.value}</p>
            <p className="text-xs text-slate-300/70">{card.meta}</p>
          </div>
        </motion.article>
      ))}
    </div>
  );
}

export default function VehicleIssues({ onBack, onReport }) {
  const { state, actions } = useDashboard();
  const { user, logout } = useAuth();
  const [statusFilters, setStatusFilters] = useState(() => new Set());
  const [severityFilters, setSeverityFilters] = useState(() => new Set());
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: 'reportedAt', direction: 'desc' });

  const issues = state.vehicleIssues || [];

  const sortMeta = useMemo(() => SORT_OPTIONS.reduce((acc, option) => {
    acc[option.id] = option;
    return acc;
  }, {}), []);

  const toggleStatusFilter = (value) => {
    setStatusFilters((prev) => {
      const next = new Set(prev);
      if (next.has(value)) {
        next.delete(value);
      } else {
        next.add(value);
      }
      return next;
    });
  };

  const toggleSeverityFilter = (value) => {
    setSeverityFilters((prev) => {
      const next = new Set(prev);
      if (next.has(value)) {
        next.delete(value);
      } else {
        next.add(value);
      }
      return next;
    });
  };

  const handleSortChange = (key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'desc' };
    });
  };

  const filteredIssues = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const statusList = Array.from(statusFilters);
    const severityList = Array.from(severityFilters);
    const sortOption = sortMeta[sortConfig.key] || sortMeta.reportedAt;
    const direction = sortConfig.direction === 'desc' ? -1 : 1;

    const filtered = issues.filter((issue) => {
      if (statusList.length && !statusList.includes(issue.status)) {
        return false;
      }
      if (severityList.length && !severityList.includes(issue.severity)) {
        return false;
      }
      if (!term) {
        return true;
      }
      return [
        issue.title,
        issue.description,
        issue.reportedBy,
        issue.plate,
        issue.type
      ].some((value) => value && value.toLowerCase().includes(term));
    });

    return filtered.sort((a, b) => {
      const valueA = sortOption.accessor(a);
      const valueB = sortOption.accessor(b);
      if (valueA < valueB) return -1 * direction;
      if (valueA > valueB) return 1 * direction;
      return 0;
    });
  }, [issues, statusFilters, severityFilters, searchTerm, sortConfig, sortMeta]);

  const activeIssueIds = useMemo(() => new Set(
    issues.filter((issue) => issue.status !== 'resolved').map((issue) => issue.id)
  ), [issues]);

  const vehicleMap = useMemo(() => {
    const map = new Map();
    (state.vehicles || []).forEach((vehicle) => {
      map.set(vehicle.id, vehicle);
    });
    return map;
  }, [state.vehicles]);

  const handleStatusChange = async (issue, nextStatus) => {
    if (issue.status === nextStatus) {
      return;
    }

    const payload = { status: nextStatus };

    if (nextStatus === 'resolved') {
      const promptLabel = 'Kapanış notu girin (zorunlu)';
      const noteInput = window.prompt(promptLabel, issue.resolutionNotes || '');
      if (noteInput == null) {
        return;
      }
      const trimmedNote = noteInput.trim();
      if (!trimmedNote) {
        window.alert('Kapanış notu zorunludur.');
        return;
      }
      payload.resolutionNotes = trimmedNote;
      if (!issue.resolvedAt) {
        payload.resolvedAt = new Date().toISOString();
      }
    } else {
      payload.resolvedAt = null;
    }

    setUpdatingId(issue.id);
    try {
      await actions.updateVehicleIssue(issue.id, payload);
    } catch (error) {
      console.error(error);
    } finally {
      setUpdatingId(null);
    }
  };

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
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-section p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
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
            <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-slate-200/80">
              {user?.username || 'Kullanıcı'} • {(user?.role || 'supervisor') === 'admin' ? 'Admin' : 'Saha Şefi'}
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:-translate-y-0.5 hover:border-rose-400/60 hover:bg-rose-500/10"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
              <path d="M13 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8" />
            </svg>
            Çıkış Yap
          </button>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-section p-6 space-y-6"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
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
              <h1 className="text-3xl font-display text-white">Araç Arıza Takip Merkezi</h1>
              <p className="text-sm text-slate-300/80">
                Arızalı araçların durumlarını, müdahale seviyelerini ve güncel aksiyonlarını takip edin.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200/90">
                <p>Aktif arıza: {activeIssueIds.size}</p>
                <p className="text-xs text-slate-400">Arıza kaydı toplamı: {issues.length}</p>
              </div>
              <button
                type="button"
                onClick={onReport}
                className="mt-3 sm:mt-0 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M12 5v14" />
                  <path d="M5 12h14" />
                </svg>
                Yeni Arıza Kaydı
              </button>
            </div>
          </div>

          <IssueSummaryCards issues={issues} />

          <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {STATUS_OPTIONS.map((status) => {
                  const isActive = statusFilters.has(status.value);
                  return (
                    <button
                      key={status.value}
                      type="button"
                      onClick={() => toggleStatusFilter(status.value)}
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 ${
                        isActive ? 'border-rose-400/60 bg-rose-500/20 text-white' : 'border-white/10 bg-white/5 text-slate-200/80 hover:border-rose-400/40 hover:text-white'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {status.label}
                    </button>
                  );
                })}
                {SEVERITY_FILTERS.map((severity) => {
                  const isActive = severityFilters.has(severity.value);
                  return (
                    <button
                      key={severity.value}
                      type="button"
                      onClick={() => toggleSeverityFilter(severity.value)}
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 ${
                        isActive ? 'border-amber-400/60 bg-amber-500/20 text-white' : 'border-white/10 bg-white/5 text-slate-200/80 hover:border-amber-400/40 hover:text-white'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {severity.label}
                    </button>
                  );
                })}
                {(statusFilters.size > 0 || severityFilters.size > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilters(new Set());
                      setSeverityFilters(new Set());
                    }}
                    className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300/80 hover:border-sky-300/40 hover:text-white"
                  >
                    Filtreleri Sıfırla
                  </button>
                )}
              </div>
              <div className="relative w-full lg:w-72">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300/60">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-3.5-3.5" />
                  </svg>
                </span>
                <input
                  className="w-full rounded-xl border border-white/10 bg-slate-950/60 pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-400"
                  placeholder="Araç, arıza veya raporlayan..."
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300/70">
              {SORT_OPTIONS.map((option) => {
                const isActive = sortConfig.key === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleSortChange(option.id)}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 ${
                      isActive ? 'border-rose-400/60 bg-rose-500/20 text-white' : 'border-white/10 bg-white/5 text-slate-200/80 hover:border-rose-400/40 hover:text-white'
                    }`}
                  >
                    {option.label}
                    {isActive && (
                      <svg className={`h-3 w-3 transition ${sortConfig.direction === 'asc' ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/10">
              <table className="min-w-full divide-y divide-white/10">
                <thead className="bg-white/5 text-xs uppercase tracking-[0.25em] text-slate-300/60">
                  <tr>
                    <th className="px-5 py-3 text-left">Araç</th>
                    <th className="px-5 py-3 text-left">Başlık</th>
                    <th className="px-5 py-3 text-left">Durum</th>
                    <th className="px-5 py-3 text-left">Seviye</th>
                    <th className="px-5 py-3 text-left">Raporlayan</th>
                    <th className="px-5 py-3 text-left">Zaman</th>
                    <th className="px-5 py-3 text-left">Güncelle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-sm text-slate-200">
                  {filteredIssues.map((issue, index) => {
                    const statusMeta = STATUS_LABELS[issue.status] || STATUS_LABELS.open;
                    const severityMeta = SEVERITY_META[issue.severity] || SEVERITY_META.medium;
                    const vehicle = vehicleMap.get(issue.vehicleId);
                    return (
                      <motion.tr
                        key={issue.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.03 }}
                        className="bg-slate-900/40"
                      >
                        <td className="px-5 py-4">
                          <div className="flex flex-col">
                            <span className="font-medium text-white">{issue.plate || vehicle?.plate || 'Bilinmiyor'}</span>
                            <span className="text-xs text-slate-300/70">{issue.type || vehicle?.type || 'Araç'}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="space-y-1">
                            <p className="font-medium text-white">{issue.title}</p>
                            {issue.description && <p className="text-xs text-slate-400 line-clamp-2">{issue.description}</p>}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${statusMeta.tone}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${severityMeta.tone}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            {severityMeta.label}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-col text-xs text-slate-300/70">
                            <span>{issue.reportedBy || 'Bilinmiyor'}</span>
                            {issue.resolutionNotes && <span className="text-[11px] text-slate-400">Not: {issue.resolutionNotes}</span>}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-300/70">
                          <div className="flex flex-col">
                            <span>{formatDate(issue.reportedAt)}</span>
                            {issue.resolvedAt && <span className="text-[11px] text-emerald-200/80">{formatDate(issue.resolvedAt)}</span>}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleStatusChange(issue, issue.status === 'open' ? 'in_progress' : 'open')}
                              disabled={updatingId === issue.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-100 transition hover:border-amber-400/70 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                                <path d="M4 4v6h6" />
                                <path d="M20 20v-6h-6" />
                                <path d="M20 4h-6l6 6V4Z" />
                                <path d="M4 20h6l-6-6v6Z" />
                              </svg>
                              {issue.status === 'open' ? 'Servise Al' : 'Aç'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(issue, 'resolved')}
                              disabled={updatingId === issue.id || issue.status === 'resolved'}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-100 transition hover:border-emerald-400/70 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                                <path d="m5 13 4 4L19 7" />
                              </svg>
                              Kapat
                            </button>
                            <select
                              className="rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-rose-400"
                              value={issue.status}
                              onChange={(event) => handleStatusChange(issue, event.target.value)}
                              disabled={updatingId === issue.id}
                            >
                              {STATUS_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                              ))}
                            </select>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                  {!filteredIssues.length && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-400">
                        Filtrelere uygun arıza kaydı bulunamadı.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
