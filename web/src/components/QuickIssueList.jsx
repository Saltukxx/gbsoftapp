import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import { tr } from 'date-fns/locale';

const severityTone = {
  critical: 'border-rose-500/50 bg-rose-500/10 text-rose-100',
  high: 'border-rose-400/40 bg-rose-500/10 text-rose-100',
  medium: 'border-amber-400/40 bg-amber-500/10 text-amber-100',
  low: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
};

const statusTone = {
  open: 'bg-rose-500/20 text-rose-100',
  in_progress: 'bg-amber-500/20 text-amber-100',
  resolved: 'bg-emerald-500/20 text-emerald-100'
};

function formatRelative(value) {
  if (!value) {
    return '—';
  }
  try {
    return formatDistanceToNow(new Date(value), { addSuffix: true, locale: tr });
  } catch (error) {
    return value;
  }
}

export default function QuickIssueList({ issues = [], onViewAll }) {
  const [severityFilter, setSeverityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return issues.filter((issue) => {
      if (severityFilter !== 'all' && issue.severity !== severityFilter) {
        return false;
      }
      if (statusFilter !== 'all' && issue.status !== statusFilter) {
        return false;
      }
      if (!term) {
        return true;
      }
      return [issue.title, issue.description, issue.plate, issue.reportedBy]
        .some((value) => value && value.toLowerCase().includes(term));
    });
  }, [issues, severityFilter, statusFilter, searchTerm]);

  const items = useMemo(() => {
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    return [...filtered]
      .sort((a, b) => {
        const severityDiff = (severityOrder[a.severity] ?? 99) - (severityOrder[b.severity] ?? 99);
        if (severityDiff !== 0) {
          return severityDiff;
        }
        const timeA = a.reportedAt ? new Date(a.reportedAt).getTime() : 0;
        const timeB = b.reportedAt ? new Date(b.reportedAt).getTime() : 0;
        return timeB - timeA;
      })
      .slice(0, 3);
  }, [filtered]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Arıza Öncelikleri</p>
          <p className="text-sm text-slate-200/90">Servisteki kritik kayıtları gözden geçirin.</p>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200 transition hover:border-sky-400/60"
        >
          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M5 12h14" />
            <path d="M12 5l7 7-7 7" />
          </svg>
          Tümünü Gör
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr),auto,auto]">
        <input
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Araç, başlık veya raporlayan ara"
          className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
        />
        <div className="flex flex-wrap items-center gap-2">
          {[['all', 'Seviye'], ['critical', 'Kritik'], ['high', 'Yüksek'], ['medium', 'Orta'], ['low', 'Düşük']].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setSeverityFilter(value)}
              className={`rounded-xl px-3 py-1 text-[11px] uppercase tracking-[0.2em] transition ${
                severityFilter === value
                  ? 'border border-rose-400/60 bg-rose-500/20 text-rose-100'
                  : 'border border-white/10 bg-white/5 text-slate-300/75 hover:border-rose-400/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {[['all', 'Durum'], ['open', 'Açık'], ['in_progress', 'Serviste'], ['resolved', 'Kapandı']].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              className={`rounded-xl px-3 py-1 text-[11px] uppercase tracking-[0.2em] transition ${
                statusFilter === value
                  ? 'border border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                  : 'border border-white/10 bg-white/5 text-slate-300/75 hover:border-emerald-400/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {items.map((issue) => {
          const severityClass = severityTone[issue.severity] || severityTone.medium;
          const statusClass = statusTone[issue.status] || statusTone.open;
          return (
            <div
              key={issue.id}
              className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-200/90"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-white">{issue.title}</p>
                  <p className="text-xs text-slate-300/70">{issue.plate || issue.vehicleId ? `Araç ${issue.plate || issue.vehicleId}` : 'Araç bilgisi yok'}</p>
                </div>
                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold ${severityClass}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {issue.severity?.toUpperCase() || 'SEVİYE'}
                </span>
              </div>

              {issue.description && (
                <p className="mt-2 text-xs text-slate-300/80 line-clamp-2">{issue.description}</p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-300/70">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${statusClass}`}>
                  {issue.status === 'in_progress' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}
                  {issue.status === 'open' && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  {issue.status === 'resolved' && (
                    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="m5 13 4 4L19 7" />
                    </svg>
                  )}
                  {issue.status === 'open' ? 'Açık' : issue.status === 'in_progress' ? 'Serviste' : 'Kapandı'}
                </span>
                <span>Raporlayan: {issue.reportedBy || '—'}</span>
                <span>{formatRelative(issue.reportedAt)}</span>
              </div>
            </div>
          );
        })}
        {!items.length && (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/5 p-4 text-xs text-slate-300/70">
            Görüntülenecek aktif arıza bulunmuyor. Yeni kayıtlar burada listelenir.
          </div>
        )}
      </div>
    </motion.section>
  );
}
