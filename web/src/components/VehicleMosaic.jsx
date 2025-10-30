import { motion } from 'framer-motion';

const statusStyles = {
  active: 'bg-emerald-500/15 text-emerald-100 border border-emerald-400/40',
  maintenance: 'bg-amber-500/15 text-amber-100 border border-amber-400/40',
  rest: 'bg-indigo-500/15 text-indigo-100 border border-indigo-400/40',
  available: 'bg-sky-500/15 text-sky-100 border border-sky-400/40'
};

const statusText = {
  active: 'Aktif',
  maintenance: 'Bakımda',
  rest: 'Dinleniyor',
  available: 'Hazır'
};

const riskStyles = {
  low: 'text-emerald-200 bg-emerald-500/15 border border-emerald-400/40',
  medium: 'text-amber-200 bg-amber-500/15 border border-amber-400/40',
  high: 'text-rose-200 bg-rose-500/15 border border-rose-400/40'
};

const riskBadgeLabel = {
  low: 'AI Düşük Risk',
  medium: 'AI Orta Risk',
  high: 'AI Yüksek Risk'
};

const statusOrder = ['active', 'available', 'rest', 'maintenance'];
const defaultCounts = { active: 0, available: 0, rest: 0, maintenance: 0, other: 0 };

function percentage(value, total) {
  if (!total) return 0;
  return Math.round((value / total) * 100);
}

export default function VehicleMosaic({
  vehicles = [],
  statusFilter,
  searchTerm,
  onFilterStatus,
  onSearch,
  onSelectVehicle,
  fleetInsights
}) {
  const summary = fleetInsights && fleetInsights.total ? fleetInsights : null;
  const totalVehicles = summary?.total ?? 0;
  const statusCounts = summary?.statusCounts ?? defaultCounts;
  const watchlist = summary?.watchlist ?? [];
  const cautionList = summary?.cautionList ?? [];
  const recommendations = summary?.recommendations ?? [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="section-title">Araç Filosu</h3>
          <p className="text-xs text-slate-300/70">Araç durumu, hazır olma oranı ve risk takibini görüntüleyin.</p>
        </div>
        {summary && (
          <span className={`hidden sm:inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${riskStyles[summary.riskLevel] || 'bg-white/10 text-white/70 border-white/10'}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            Filo riski: {summary.riskLabel}
          </span>
        )}
      </div>

      {summary && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <article className="rounded-3xl border border-white/10 bg-slate-900/70 p-4 shadow-inner space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/60">AI Filo Analizi</p>
                <h4 className="mt-1 text-lg font-display text-white">Filonun anlık görünümü</h4>
              </div>
              <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${riskStyles[summary.riskLevel] || 'bg-white/10 text-white/70 border-white/10'}`}>
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {summary.riskLabel}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-slate-100/85">{summary.aiSummary}</p>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-300/70">
                <span>Hazır olma skoru</span>
                <span className="text-sm font-semibold text-white">{summary.averageReadiness}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-400/80"
                  style={{ width: `${summary.averageReadiness}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Hazır araç oranı {summary.readyRate}%</span>
                <span>Risk izlemede {summary.atRiskTotal}</span>
              </div>
            </div>
          </article>

          <article className="rounded-3xl border border-white/10 bg-slate-900/60 p-4 space-y-3">
            <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/60">Filo durumu</p>
            <div className="grid grid-cols-2 gap-3">
              {statusOrder.map((key) => {
                const label = statusText[key] || key;
                const value = statusCounts[key] ?? 0;
                const percent = percentage(value, totalVehicles);
                const isActiveFilter = statusFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onFilterStatus?.(key)}
                    className={`rounded-2xl border px-3 py-3 text-left transition hover:border-sky-400/60 hover:bg-sky-500/10 ${
                      isActiveFilter ? 'border-sky-400/60 bg-sky-500/10 text-white' : 'border-white/10 bg-slate-950/40 text-slate-200/90'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em]">
                      <span>{label}</span>
                      {isActiveFilter && <span className="text-sky-300">aktif</span>}
                    </div>
                    <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
                    <p className="text-[11px] text-slate-300/70">Filonun %{percent}</p>
                  </button>
                );
              })}
            </div>
            {statusCounts.other > 0 && (
              <p className="text-[11px] text-slate-400 border-t border-white/5 pt-2">Diğer durumlar: {statusCounts.other}</p>
            )}
          </article>

          <article className="rounded-3xl border border-white/10 bg-slate-900/60 p-4">
            <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/60">Önerilen aksiyonlar</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-100/85">
              {recommendations.map((item, index) => (
                <li key={index} className="flex items-start gap-2">
                  <span className="mt-1 inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <select
          className="px-4 py-2 rounded-xl bg-slate-900/60 border border-white/10 text-xs uppercase tracking-[0.25em]"
          value={statusFilter}
          onChange={(event) => onFilterStatus?.(event.target.value)}
        >
          <option value="tum">Tüm Durumlar</option>
          <option value="active">Aktif</option>
          <option value="maintenance">Bakımda</option>
          <option value="rest">Dinleniyor</option>
          <option value="available">Hazır</option>
        </select>
        <input
          value={searchTerm}
          onChange={(event) => onSearch?.(event.target.value)}
          placeholder="Plaka, görev veya not ara..."
          className="px-4 py-2 rounded-xl bg-slate-900/60 border border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
        />
        <button
          type="button"
          onClick={() => onFilterStatus?.('tum')}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-[11px] text-slate-300/70 hover:border-sky-400/60"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-current" />
          Filtreyi sıfırla
        </button>
        <span className="text-xs text-slate-300/60">{vehicles.length} araç listeleniyor</span>
      </div>

      {(watchlist.length > 0 || cautionList.length > 0) && (
        <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/60">Risk izleme paneli</p>
            <span className="text-[11px] text-slate-300/70">Toplam {watchlist.length + cautionList.length} araç</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {watchlist.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-white">Öncelikli müdahale</h4>
                  <span className="text-[11px] text-rose-300">{watchlist.length}</span>
                </div>
                {watchlist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectVehicle?.(vehicles.find((vehicle) => vehicle.id === item.id) || { id: item.id })}
                    className="w-full rounded-2xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-left transition hover:border-rose-300/60"
                  >
                    <div className="flex items-center justify-between text-sm text-white">
                      <span>{item.plate}</span>
                      <span>{item.readinessScore}%</span>
                    </div>
                    <p className="mt-1 text-[11px] text-rose-100/80">{item.recommendation || item.summary}</p>
                  </button>
                ))}
              </div>
            )}
            {cautionList.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-white">Gözlem altında</h4>
                  <span className="text-[11px] text-amber-300">{cautionList.length}</span>
                </div>
                {cautionList.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectVehicle?.(vehicles.find((vehicle) => vehicle.id === item.id) || { id: item.id })}
                    className="w-full rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-left transition hover:border-amber-300/60"
                  >
                    <div className="flex items-center justify-between text-sm text-white">
                      <span>{item.plate}</span>
                      <span>{item.readinessScore}%</span>
                    </div>
                    <p className="mt-1 text-[11px] text-amber-100/80">{item.recommendation || item.summary}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[380px] overflow-y-auto pr-1 scrollbar-thin">
        {vehicles.map((vehicle, idx) => (
          <motion.button
            key={vehicle.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.03 }}
            type="button"
            onClick={() => onSelectVehicle?.(vehicle)}
            className="group relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-left transition-all hover:border-sky-400/50 hover:bg-slate-900/80"
          >
            <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-br from-sky-400/15 via-transparent to-indigo-400/15" />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/60">{vehicle.type || 'Araç'}</p>
                <p className="text-xl font-display text-white">{vehicle.plate || 'Tanımsız plaka'}</p>
                {(vehicle.brand || vehicle.model) && (
                  <p className="text-xs text-slate-300/70">{[vehicle.brand, vehicle.model].filter(Boolean).join(' • ')}</p>
                )}
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className={`badge-pill ${statusStyles[(vehicle.status || '').toLowerCase()] || 'bg-white/15 text-white/80 border border-white/10'}`}>
                  {statusText[(vehicle.status || '').toLowerCase()] || 'Bilinmiyor'}
                </span>
                {vehicle.aiInsights && (
                  <span className={`inline-flex items-center gap-2 rounded-full border px-2 py-1 text-[11px] font-semibold ${riskStyles[vehicle.aiInsights.riskLevel] || 'bg-white/10 text-white/70 border-white/10'}`}>
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" />
                    {riskBadgeLabel[vehicle.aiInsights.riskLevel] || 'AI Risk'}
                  </span>
                )}
              </div>
            </div>

            {vehicle.aiInsights && (
              <div className="relative mt-3 space-y-2 text-[11px] text-slate-300/70">
                <div className="flex items-center justify-between">
                  <span>Hazır olma</span>
                  <span className="text-xs font-semibold text-white">{vehicle.aiInsights.readinessScore}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-400/80"
                    style={{ width: `${vehicle.aiInsights.readinessScore}%` }}
                  />
                </div>
                <p>{vehicle.aiInsights.summary}</p>
                <p className="text-slate-400">{vehicle.aiInsights.recommendations[0]}</p>
              </div>
            )}

            <div className="relative mt-4 space-y-3 text-xs text-slate-300/70">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-slate-950/40 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Son Görev</p>
                  <p className="mt-1 text-sm text-white/90">{vehicle.lastTask || 'Bilgi yok'}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/40 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Atama</p>
                  <p className="mt-1 text-sm text-white/90">{vehicle.assignment ? vehicle.assignment.shiftName : 'Henüz atama yok'}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-slate-950/40 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Konum</p>
                  <p className="mt-1 text-sm text-white/90">
                    {vehicle.lastKnownLatitude && vehicle.lastKnownLongitude
                      ? `${Number(vehicle.lastKnownLatitude).toFixed(3)}, ${Number(vehicle.lastKnownLongitude).toFixed(3)}`
                      : 'Konum bilgisi yok'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/40 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Durum Notu</p>
                  <p className="mt-1 text-sm text-white/90 truncate">{vehicle.notes || '—'}</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-slate-300/50">
                <span>Detay Göster</span>
                <svg className="w-3 h-3 text-slate-300/70 group-hover:text-sky-300 transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </div>
            </div>
          </motion.button>
        ))}
        {!vehicles.length && (
          <div className="col-span-full text-center text-xs text-slate-300/60 py-10">
            Kriterlere uygun araç bulunamadı.
          </div>
        )}
      </div>
    </div>
  );
}
