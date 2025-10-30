import { AnimatePresence, motion } from 'framer-motion';

const statusCopy = {
  assigned: { label: 'Görevde', tone: 'text-sky-200 bg-sky-500/20 border-sky-500/40' },
  available: { label: 'Müsait', tone: 'text-emerald-200 bg-emerald-500/20 border-emerald-500/40' },
  unavailable: { label: 'Müsait Değil', tone: 'text-amber-200 bg-amber-500/20 border-amber-500/40' }
};

const riskCopy = {
  low: { label: 'Düşük Risk', tone: 'text-emerald-200 bg-emerald-500/15 border-emerald-400/40' },
  medium: { label: 'Orta Risk', tone: 'text-amber-200 bg-amber-500/15 border-amber-400/40' },
  high: { label: 'Yüksek Risk', tone: 'text-rose-200 bg-rose-500/15 border-rose-400/40' }
};

export default function WorkerDetailModal({ open, worker, onClose }) {
  const status = statusCopy[worker?.status] || { label: worker?.status || 'Bilinmiyor', tone: 'text-white/80 bg-white/10 border-white/20' };
  const aiInsights = worker?.aiInsights || null;
  const risk = aiInsights ? riskCopy[aiInsights.riskLevel] || riskCopy.medium : null;
  const availabilityEntries = Object.entries(worker?.availability || {});
  const rosterItems = (() => {
    const items = [
      worker?.nationalId ? { label: 'T.C. Kimlik', value: worker.nationalId } : null,
      worker?.education ? { label: 'Mezuniyet', value: worker.education } : null,
      worker?.company ? { label: 'Şirket', value: worker.company } : null,
      worker?.regionLabel ? { label: 'Çalıştığı Bölge', value: worker.regionLabel } : null,
      worker?.shiftLabel ? { label: 'Vardiya', value: worker.shiftLabel } : null,
      worker?.shiftPreference ? { label: 'Vardiya Tercihi', value: worker.shiftPreference } : null,
      worker?.reciprocalShift ? { label: 'Karşılıklı Vardiya', value: worker.reciprocalShift } : null,
      worker?.reciprocalWith ? { label: 'Karşılık Vardiya Kim', value: worker.reciprocalWith } : null,
      worker?.operatorCertificate ? { label: 'Operatörlük Belgesi', value: worker.operatorCertificate } : null,
      worker?.licenseStatus ? { label: 'Belge/Ehliyet Durumu', value: worker.licenseStatus } : null
    ].filter(Boolean);

    if (items.length || !worker?.notes) {
      return items;
    }

    const noteParts = worker.notes.split('•').map((part) => part.trim()).filter(Boolean);
    return noteParts.map((part, index) => {
      const [rawLabel, ...rest] = part.split(':');
      if (rest.length) {
        return {
          label: rawLabel.trim(),
          value: rest.join(':').trim()
        };
      }
      return {
        label: `Not ${index + 1}`,
        value: part
      };
    });
  })();

  return (
    <AnimatePresence>
      {open && worker && (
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
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-[0.28em] text-slate-300/70">Personel Detayı</p>
                <h2 className="text-xl font-display text-white">{worker.name}</h2>
                <p className="text-xs text-slate-300/80">{worker.position}</p>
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
                  <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${status.tone}`}>
                    <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    {status.label}
                  </div>
                  <span className="text-xs text-slate-300/70">ID #{worker.id}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/70">E-posta</p>
                    <p className="mt-1 text-sm text-white/90">{worker.email}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/70">Telefon</p>
                    <p className="mt-1 text-sm text-white/90">{worker.phone || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/70">Başlangıç Tarihi</p>
                    <p className="mt-1 text-sm text-white/90">{worker.startDate || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/70">Son Çalışma</p>
                    <p className="mt-1 text-sm text-white/90">{worker.lastWorkDate || '—'}</p>
                  </div>
                </div>
                {rosterItems.length > 0 && (
                  <div className="pt-2 border-t border-white/5">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/70">Personel Bilgileri</p>
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {rosterItems.map((item) => (
                        <div key={item.label}>
                          <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">{item.label}</p>
                          <p className="mt-1 text-sm text-white/90 whitespace-pre-line">{item.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {worker.notes && (
                  <div className="pt-2 border-t border-white/5">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/70">Notlar</p>
                    <p className="mt-1 text-sm text-slate-200/85">{worker.notes}</p>
                  </div>
                )}
              </section>

              <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3">
                <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70">Performans Görünümü</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-900/60 border border-white/10 p-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Verimlilik</p>
                    <p className="mt-2 text-lg font-semibold text-white">{worker.performance?.efficiency ? `${worker.performance.efficiency}%` : '—'}</p>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 border border-white/10 p-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Güvenilirlik</p>
                    <p className="mt-2 text-lg font-semibold text-white">{worker.performance?.reliability ? `${worker.performance.reliability}%` : '—'}</p>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 border border-white/10 p-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Puan</p>
                    <p className="mt-2 text-lg font-semibold text-white">{worker.performance?.rating ? `${worker.performance.rating.toFixed(1)} / 5` : '—'}</p>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 border border-white/10 p-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Bu Hafta</p>
                    <p className="mt-2 text-lg font-semibold text-white">{worker.hoursWorkedThisWeek ?? '—'} saat</p>
                  </div>
                </div>
              </section>

              {aiInsights && (
                <section className="mt-4 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/80 via-slate-900/60 to-slate-800/50 p-4 space-y-4 shadow-inner">
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="space-y-2">
                        <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70">AI Destekli Analiz</p>
                        <p className="text-sm leading-relaxed text-slate-100/85">{aiInsights.summary}</p>
                      </div>
                      <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${risk?.tone || 'text-slate-200 bg-white/10 border-white/10'}`}>
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {risk?.label || 'Risk Analizi'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl bg-slate-900/70 border border-white/10 p-3">
                        <p className="text-[11px] uppercase tracking-[0.18em] text-slate-300/60">Genel Skor</p>
                        <p className="mt-2 text-lg font-semibold text-white">{aiInsights.overallScore} / 100</p>
                        <p className="text-[11px] text-slate-400 mt-1">Verimlilik {aiInsights.scoreBreakdown.efficiency}%</p>
                      </div>
                      <div className="rounded-xl bg-slate-900/70 border border-white/10 p-3">
                        <p className="text-[11px] uppercase tracking-[0.18em] text-slate-300/60">Güven</p>
                        <p className="mt-2 text-lg font-semibold text-white">{aiInsights.confidence}%</p>
                        <p className="text-[11px] text-slate-400 mt-1">Veri kapsamı</p>
                      </div>
                      <div className="rounded-xl bg-slate-900/70 border border-white/10 p-3">
                        <p className="text-[11px] uppercase tracking-[0.18em] text-slate-300/60">İş Yükü</p>
                        <p className="mt-2 text-lg font-semibold text-white">{aiInsights.signals.loadPercent !== null ? `${aiInsights.signals.loadPercent}%` : '—'}</p>
                        <p className="text-[11px] text-slate-400 mt-1">Fazla Mesai {aiInsights.signals.overtimeHours ?? 0} saat</p>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Önerilen Aksiyonlar</p>
                      <ul className="mt-2 space-y-1.5 text-sm text-slate-100/85">
                        {aiInsights.recommendations.map((recommendation, index) => (
                          <li key={index} className="flex items-start gap-2">
                            <span className="mt-1 inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
                            <span>{recommendation}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              )}

              <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3">
                <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70">Yetenek & Tercihler</p>
                <div className="flex flex-wrap gap-1.5 text-[12px]">
                  {(worker.skills || []).length
                    ? worker.skills.map((skill) => (
                        <span key={skill} className="px-3 py-1 rounded-full border border-white/15 bg-slate-900/60 text-slate-100/90">
                          {skill}
                        </span>
                      ))
                    : <span className="text-slate-400">Tanımlı yetenek bulunmuyor.</span>}
                </div>
                {worker.preferences && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-300/75">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Tercih Edilen Vardiyalar</p>
                      <p className="mt-1 text-sm text-white/90">
                        {(worker.preferences.preferredShifts || []).length
                          ? worker.preferences.preferredShifts.join(', ')
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Maksimum Saat</p>
                      <p className="mt-1 text-sm text-white/90">{worker.preferences.maxHoursPerWeek ? `${worker.preferences.maxHoursPerWeek} saat/hafta` : '—'}</p>
                    </div>
                    {worker.preferences.shiftPreferences?.length > 0 && (
                      <div className="sm:col-span-2">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Detaylı Tercihler</p>
                        <div className="mt-2 space-y-2">
                          {worker.preferences.shiftPreferences.map((pref) => (
                            <div key={pref.shiftId} className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2">
                              <div className="text-sm text-white/90">
                                {pref.shiftName || `Vardiya ${pref.shiftId}`}
                              </div>
                              <div className="text-[11px] text-slate-300/70 flex items-center gap-3">
                                <span>Seviye {pref.preferenceLevel}</span>
                                <span>Öncelik {pref.priority}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {worker.preferences.notes && (
                      <div className="sm:col-span-2">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Not</p>
                        <p className="mt-1 text-sm text-white/90">{worker.preferences.notes}</p>
                      </div>
                    )}
                  </div>
                )}
              </section>

              <section className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3">
                <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70">Müsaitlik & Acil Durum</p>
                <div className="space-y-2 text-xs text-slate-200/80">
                  {availabilityEntries.length
                    ? availabilityEntries.map(([day, info]) => (
                        <div key={day} className="flex items-center justify-between rounded-xl bg-slate-900/60 border border-white/10 px-3 py-2">
                          <span className="text-[11px] uppercase tracking-[0.2em] text-slate-300/70">{day}</span>
                          <div className="text-right">
                            <p className="text-sm font-semibold text-white">{info?.available ? 'Müsait' : 'Müsait Değil'}</p>
                            <p className="text-[11px] text-slate-400">{info?.shifts?.length ? `Slotlar: ${info.shifts.join(', ')}` : 'Slot bilgisi yok'}</p>
                          </div>
                        </div>
                      ))
                    : <p className="text-sm text-slate-400">Müsaitlik bilgisi bulunmuyor.</p>}
                </div>
                {worker.emergencyContact && (
                  <div className="rounded-xl bg-slate-900/60 border border-white/10 px-3 py-2 text-xs text-slate-200/85">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-slate-300/60">Acil Durum İrtibatı</p>
                    <p className="mt-1 text-sm text-white/90">{worker.emergencyContact.name} ({worker.emergencyContact.relation})</p>
                    <p className="text-[11px] text-slate-300/70">{worker.emergencyContact.phone}</p>
                  </div>
                )}
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
