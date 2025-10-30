import { useEffect, useMemo, useState } from 'react';

const STRATEGY_OPTIONS = [
  { value: 'balanced', label: 'Dengeli' },
  { value: 'priority-first', label: 'Öncelik Odaklı' },
  { value: 'shortest-first', label: 'Kısa Rota Öncelikli' }
];

const defaultSettings = {
  vehicleCount: 4,
  maxStops: 12,
  maxDistanceKm: 14,
  strategy: 'balanced'
};

function normalizeFormValue(value) {
  if (value === null || value === undefined) {
    return '';
  }
  if (Number.isFinite(value)) {
    return value;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : '';
}

export default function RouteOptimizationControls({ settings = defaultSettings, summary, optimizing = false, onApply }) {
  const [form, setForm] = useState({ ...defaultSettings });

  useEffect(() => {
    setForm({
      vehicleCount: normalizeFormValue(settings.vehicleCount),
      maxStops: normalizeFormValue(settings.maxStops),
      maxDistanceKm: normalizeFormValue(settings.maxDistanceKm),
      strategy: settings.strategy || 'balanced'
    });
  }, [settings.vehicleCount, settings.maxStops, settings.maxDistanceKm, settings.strategy]);

  const backlogMeta = useMemo(() => {
    if (!summary) {
      return null;
    }
    return {
      deferredStops: summary.deferredStops ?? 0,
      routesExceeding: summary.routesExceedingDistance ?? 0,
      averageDuration: summary.averageRouteDurationMinutes ?? null,
      strategy: summary.parameters?.strategy || settings.strategy || 'balanced'
    };
  }, [settings.strategy, summary]);

  const handleInputChange = (field) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({
      ...prev,
      [field]: value === '' ? '' : value
    }));
  };

  const handleStrategyChange = (event) => {
    setForm((prev) => ({
      ...prev,
      strategy: event.target.value
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!onApply) {
      return;
    }
    const toNumberOrNull = (value) => {
      if (value === '' || value === null || value === undefined) {
        return null;
      }
      const numeric = Number(value);
      return Number.isFinite(numeric) ? numeric : null;
    };
    const payload = {
      vehicleCount: toNumberOrNull(form.vehicleCount),
      maxStops: toNumberOrNull(form.maxStops),
      maxDistanceKm: toNumberOrNull(form.maxDistanceKm),
      strategy: form.strategy
    };
    onApply(payload);
  };

  return (
    <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 text-slate-200 shadow-xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.32em] text-slate-300/70">Optimizasyon Parametreleri</p>
          <h3 className="text-lg font-semibold text-white">Temizlik rota üretimi</h3>
          <p className="text-xs text-slate-300/70">
            Araç sayısı, durak kapasiteleri ve strateji tercihlerini güncelleyip rotaları yeniden hesaplayın.
          </p>
        </div>
        <div className="text-xs text-right text-slate-300/70">
          <p>Aktif strateji: <span className="font-semibold text-sky-200">{backlogMeta?.strategy || form.strategy}</span></p>
          <p>Bekleyen durak: <span className="font-semibold text-amber-200">{backlogMeta?.deferredStops ?? 0}</span></p>
          <p>Limit aşan rota: <span className="font-semibold text-amber-200">{backlogMeta?.routesExceeding ?? 0}</span></p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-3 md:grid-cols-5">
        <label className="flex flex-col gap-1 text-xs uppercase tracking-[0.28em] text-slate-300/70">
          Araç Sayısı
          <input
            type="number"
            min="1"
            max="24"
            value={form.vehicleCount}
            onChange={handleInputChange('vehicleCount')}
            className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
            placeholder="auto"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs uppercase tracking-[0.28em] text-slate-300/70">
          Durak Limiti
          <input
            type="number"
            min="4"
            max="60"
            value={form.maxStops}
            onChange={handleInputChange('maxStops')}
            className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
            placeholder="auto"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs uppercase tracking-[0.28em] text-slate-300/70">
          Mesafe Limiti (km)
          <input
            type="number"
            min="4"
            max="60"
            step="0.5"
            value={form.maxDistanceKm}
            onChange={handleInputChange('maxDistanceKm')}
            className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
            placeholder="auto"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs uppercase tracking-[0.28em] text-slate-300/70">
          Strateji
          <select
            value={form.strategy}
            onChange={handleStrategyChange}
            className="rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
          >
            {STRATEGY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <div className="flex items-end justify-end">
          <button
            type="submit"
            disabled={optimizing}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {optimizing ? (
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
            {optimizing ? 'Hesaplanıyor…' : 'Rotaları Güncelle'}
          </button>
        </div>
      </form>

      {backlogMeta && (backlogMeta.averageDuration != null) && (
        <p className="mt-3 text-xs text-slate-400">
          Ortalama rota süresi: <span className="text-slate-200">{backlogMeta.averageDuration} dk</span>
        </p>
      )}
    </section>
  );
}
