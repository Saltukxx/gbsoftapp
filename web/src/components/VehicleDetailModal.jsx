import { AnimatePresence, motion } from 'framer-motion';

const statusMeta = {
  active: {
    label: 'Aktif',
    tone: 'text-emerald-200 bg-emerald-500/15 border-emerald-500/40'
  },
  maintenance: {
    label: 'Bakımda',
    tone: 'text-amber-200 bg-amber-500/15 border-amber-500/40'
  },
  rest: {
    label: 'Dinleniyor',
    tone: 'text-indigo-200 bg-indigo-500/15 border-indigo-500/40'
  },
  available: {
    label: 'Hazır',
    tone: 'text-sky-200 bg-sky-500/15 border-sky-500/40'
  }
};

const riskCopy = {
  low: {
    label: 'AI Düşük Risk',
    tone: 'text-emerald-200 bg-emerald-500/15 border-emerald-500/40',
    bar: 'bg-emerald-400/80'
  },
  medium: {
    label: 'AI Orta Risk',
    tone: 'text-amber-200 bg-amber-500/15 border-amber-500/40',
    bar: 'bg-amber-400/80'
  },
  high: {
    label: 'AI Yüksek Risk',
    tone: 'text-rose-200 bg-rose-500/15 border-rose-500/40',
    bar: 'bg-rose-400/80'
  }
};

export default function VehicleDetailModal({ open, vehicle, onClose }) {
  const status = statusMeta[(vehicle?.status || '').toLowerCase()] || {
    label: vehicle?.status || 'Bilinmiyor',
    tone: 'text-white/80 bg-white/10 border-white/20'
  };

  const aiInsights = vehicle?.aiInsights || null;
  const risk = aiInsights ? riskCopy[aiInsights.riskLevel] || riskCopy.medium : null;
  const headerSubtitle = [vehicle?.brand, vehicle?.type].filter(Boolean).join(' • ') || vehicle?.type || 'Araç';
  const specItems = [
    vehicle?.brand ? { label: 'Marka', value: vehicle.brand } : null,
    vehicle?.model ? { label: 'Model', value: vehicle.model } : null,
    vehicle?.category ? { label: 'Cinsi', value: vehicle.category } : null,
    vehicle?.productionYear ? { label: 'Model Yılı', value: vehicle.productionYear } : null,
    vehicle?.usageLocation ? { label: 'Kullanılan Yer', value: vehicle.usageLocation } : null,
    vehicle?.fuelType ? { label: 'Yakıt Türü', value: vehicle.fuelType } : null
  ].filter(Boolean);
  const formattedAssignment = aiInsights?.signals?.assignmentStatus
    ? aiInsights.signals.assignmentStatus.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
    : 'Belirtilmedi';
  const locationSignal = aiInsights?.signals?.hasLocation ? 'Paylaşılıyor' : 'Eksik';
  const noteSignal = aiInsights?.signals?.noteFlag ? 'Bakım işareti var' : 'Normal';
  const readinessBar = risk?.bar || 'bg-emerald-400/80';

  const lat = vehicle?.lastKnownLatitude ? Number(vehicle.lastKnownLatitude) : null;
  const lng = vehicle?.lastKnownLongitude ? Number(vehicle.lastKnownLongitude) : null;
  const hasCoordinates = Number.isFinite(lat) && Number.isFinite(lng);

  return (
    <AnimatePresence>
      {open && vehicle && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur"
        >
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-xl sm:max-w-2xl rounded-3xl border border-white/15 bg-slate-900/95 p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-[0.28em] text-slate-300/70">Araç Detayı</p>
                <h2 className="text-xl font-display text-white">{vehicle?.plate || 'Tanımlı Değil'}</h2>
                <p className="text-xs text-slate-300/80">{headerSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-white/10 p-1.5 text-slate-300/70 hover:text-white hover:border-white/30"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M18 6L6 18" />
                  <path d="M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mt-4 max-h-[70vh] overflow-y-auto pr-1 text-sm text-slate-200/90">
              <section className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${status.tone}`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    {status.label}
                  </span>
                  <span className="text-xs text-slate-300/70">ID #{vehicle?.id}</span>
                  {vehicle?.assignment && (
                    <span className="inline-flex items-center gap-2 rounded-full border border-sky-500/40 bg-sky-500/10 px-3 py-1 text-[11px] text-sky-100">
                      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M4 17V7c0-1.1.9-2 2-2h12c1.1 0 2 .9 2 2v10" />
                        <path d="M9 19h6" />
                        <path d="M12 12h.01" />
                      </svg>
                      {vehicle.assignment.shiftName}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Son Görev</p>
                    <p className="mt-1 text-sm text-white/90">{vehicle?.lastTask || 'Bilgi yok'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Notlar</p>
                    <p className="mt-1 text-sm text-white/90">{vehicle?.notes || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Atama Durumu</p>
                    <p className="mt-1 text-sm text-white/90">{vehicle?.assignment ? (vehicle.assignment.status || 'Planlı') : 'Atama yok'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Güncelleme</p>
                    <p className="mt-1 text-sm text-white/90">{vehicle?.updatedAt || '—'}</p>
                  </div>
                </div>
                {specItems.length > 0 && (
                  <div className="pt-2 border-t border-white/5">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/70">Araç Bilgileri</p>
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {specItems.map((item) => (
                        <div key={item.label}>
                          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">{item.label}</p>
                          <p className="mt-1 text-sm text-white/90 whitespace-pre-line">{item.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {aiInsights && (
                <section className="mt-4 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/80 via-slate-900/60 to-slate-800/50 p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-2">
                      <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70">AI Filo Analizi</p>
                      <p className="text-sm leading-relaxed text-slate-100/85">{aiInsights.summary}</p>
                    </div>
                    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${risk?.tone || 'text-slate-200 bg-white/10 border-white/10'}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                      {risk?.label || 'AI Risk'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl bg-slate-900/70 border border-white/10 p-3 space-y-2">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-slate-300/60">Hazır Olma</p>
                      <p className="text-lg font-semibold text-white">{aiInsights.readinessScore}%</p>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full rounded-full ${readinessBar}`} style={{ width: `${aiInsights.readinessScore}%` }} />
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-900/70 border border-white/10 p-3 space-y-1.5">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-slate-300/60">Güven Skoru</p>
                      <p className="text-lg font-semibold text-white">{aiInsights.confidence}%</p>
                      <p className="text-[11px] text-slate-400">Veri kapsamı</p>
                    </div>
                    <div className="rounded-xl bg-slate-900/70 border border-white/10 p-3 space-y-1.5">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-slate-300/60">Durumsal Sinyaller</p>
                      <ul className="space-y-1 text-[11px] text-slate-300/70">
                        <li>Atama: {formattedAssignment}</li>
                        <li>Konum: {locationSignal}</li>
                        <li>Not: {noteSignal}</li>
                      </ul>
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Önerilen aksiyonlar</p>
                    <ul className="mt-2 space-y-1.5 text-sm text-slate-100/85">
                      {aiInsights.recommendations.map((recommendation, index) => (
                        <li key={index} className="flex items-start gap-2">
                          <span className="mt-1 inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
                          <span>{recommendation}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}

              <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3">
                <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70">Konum Bilgisi</p>
                {hasCoordinates ? (
                  <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-300/70">
                      <span>Enlem</span>
                      <span className="text-sm text-white/90">{lat.toFixed(5)}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-300/70">
                      <span>Boylam</span>
                      <span className="text-sm text-white/90">{lng.toFixed(5)}</span>
                    </div>
                    <div className="mt-4 h-40 rounded-xl border border-white/10 bg-gradient-to-br from-sky-500/10 to-indigo-500/10 flex items-center justify-center text-xs text-slate-300/60">
                      Canlı harita entegrasyonu için hazır.
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">Konum bilgisi mevcut değil.</p>
                )}
              </section>

              <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3">
                <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70">Bakım ve Kayıtlar</p>
                <div className="rounded-xl bg-slate-900/60 border border-white/10 px-3 py-2 text-xs text-slate-200/80">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Durum</p>
                  <p className="mt-1 text-sm text-white/90">{status.label}</p>
                  {vehicle?.maintenanceHistory && vehicle.maintenanceHistory.length ? (
                    <ul className="mt-3 space-y-2 text-xs text-slate-300/70">
                      {vehicle.maintenanceHistory.slice(0, 4).map((entry, idx) => (
                        <li key={idx} className="rounded-lg border border-white/10 bg-slate-950/50 px-3 py-2">
                          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">{entry.date}</p>
                          <p className="text-sm text-white/90">{entry.summary}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-slate-400">Bakım kaydı bulunmuyor.</p>
                  )}
                </div>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
