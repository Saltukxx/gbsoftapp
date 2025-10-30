import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useAuth } from '../hooks/useAuth.jsx';
import { useDashboard } from '../hooks/useDashboardData.jsx';
import WorkerDetailModal from '../components/WorkerDetailModal.jsx';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

const coverageMeta = {
  full: { label: 'Tam Kadro', tone: 'text-emerald-200 bg-emerald-500/15 border-emerald-400/40' },
  partial: { label: 'Kısmi Kadro', tone: 'text-amber-200 bg-amber-500/15 border-amber-400/40' },
  critical: { label: 'Personel Gerekli', tone: 'text-rose-200 bg-rose-500/15 border-rose-400/40' }
};

const flagCopy = {
  'hours-limit': { label: 'Saat limiti', tone: 'bg-amber-500/20 text-amber-100 border-amber-400/40' },
  fatigue: { label: 'Yorgunluk', tone: 'bg-rose-500/20 text-rose-100 border-rose-400/40' },
  'skill-gap': { label: 'Yetkinlik açığı', tone: 'bg-indigo-500/20 text-indigo-100 border-indigo-400/40' },
  'currently-assigned': { label: 'Mevcut görev', tone: 'bg-slate-500/20 text-slate-100 border-slate-400/40' },
  'performance-risk': { label: 'Performans takibi', tone: 'bg-sky-500/20 text-sky-100 border-sky-400/40' },
  'multi-assignment': { label: 'Çakışma riski', tone: 'bg-amber-500/20 text-amber-100 border-amber-400/40' },
  'fixed-mismatch': { label: 'Sabit atama uyuşmazlığı', tone: 'bg-rose-600/20 text-rose-100 border-rose-500/40' },
  'region-unavailable': { label: 'Bölge uygunsuz', tone: 'bg-amber-600/20 text-amber-100 border-amber-500/40' },
  'preference-mismatch': { label: 'Tercih uyarısı', tone: 'bg-amber-400/20 text-amber-50 border-amber-300/40' },
  'rotation-risk': { label: 'Rotasyon uyarısı', tone: 'bg-violet-500/20 text-violet-100 border-violet-400/40' }
};

function PlannerMetric({ title, value, meta, icon }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900/70 p-5"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-sky-500/10 via-transparent to-indigo-500/10" />
      <div className="relative flex items-center justify-between">
        <div className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">{title}</p>
          <p className="text-3xl font-display text-white">{value}</p>
          {meta && <p className="text-xs text-slate-300/70">{meta}</p>}
        </div>
        {icon && (
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-white">
            {icon}
          </div>
        )}
      </div>
    </motion.article>
  );
}

export default function SmartShiftPlanner({ onBack }) {
  const { state, actions } = useDashboard();
  const { token } = useAuth();
  const [planningDate, setPlanningDate] = useState(state.selectedDate);
  const [teamSize, setTeamSize] = useState(3);
  const [strategy, setStrategy] = useState('balanced');
  const [allowAssigned, setAllowAssigned] = useState(false);
  const [includeFatigue, setIncludeFatigue] = useState(true);
  const [preferenceBias, setPreferenceBias] = useState(1);
  const [minRestDays, setMinRestDays] = useState(1);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastGeneratedAt, setLastGeneratedAt] = useState(null);
  const [loadingSavedPlan, setLoadingSavedPlan] = useState(false);
  const [selectedWorker, setSelectedWorker] = useState(null);

  const readableDate = useMemo(() => {
    try {
      return format(new Date(`${planningDate}T00:00:00`), 'd MMMM yyyy, EEEE', { locale: tr });
    } catch (err) {
      return planningDate;
    }
  }, [planningDate]);

  const summaryCards = useMemo(() => {
    if (!plan?.summary) {
      return [];
    }

    return [
      {
        title: 'Toplam Vardiya',
        value: plan.summary.totalShifts,
        meta: `${plan.summary.totalAssignments} personel önerisi`,
        icon: (
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M4 5h16" />
            <path d="M4 12h16" />
            <path d="M4 19h16" />
          </svg>
        )
      },
      {
        title: 'Kapsama Oranı',
        value: `${plan.summary.coverageRate}%`,
        meta: `${plan.summary.fullyCovered} tam, ${plan.summary.partiallyCovered} kısmi, ${plan.summary.uncovered} eksik`,
        icon: (
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 3v18" />
            <path d="M5 12l7-7 7 7" />
          </svg>
        )
      },
      {
        title: 'Plan Güveni',
        value: `${plan.summary.averageConfidence}%`,
        meta: `${plan.summary.reusedWorkers} çoklu atama, ${plan.summary.flaggedFatigue} yorgunluk uyarısı`,
        icon: (
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 6v6l4 2" />
            <circle cx="12" cy="12" r="9" />
          </svg>
        )
      }
    ];
  }, [plan]);

  const shiftPlans = plan?.plan ?? [];

  const selectedWorkerDetail = useMemo(() => {
    if (!selectedWorker) {
      return null;
    }

    const workerId = selectedWorker.workerId ?? selectedWorker.id;
    if (workerId == null) {
      return selectedWorker;
    }

    const fromStore = state.workers.find((worker) => worker.id === workerId);
    if (fromStore) {
      return fromStore;
    }

    return {
      id: workerId,
      name: selectedWorker.name,
      position: selectedWorker.position,
      status: selectedWorker.status,
      skills: selectedWorker.skills,
      regionPreferences: selectedWorker.regionPreferences,
      remainingHours: selectedWorker.remainingHours,
      maxHours: selectedWorker.maxHours
    };
  }, [selectedWorker, state.workers]);

  const handleSelectWorker = useCallback((assignment) => {
    setSelectedWorker(assignment);
  }, []);

  const fetchSavedPlan = useCallback(async () => {
    if (!token) {
      setPlan(null);
      setLastGeneratedAt(null);
      setPreferenceBias(1);
      return;
    }

    setLoadingSavedPlan(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/ai/shift-plan?date=${planningDate}`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (response.status === 404) {
        setPlan(null);
        setLastGeneratedAt(null);
        setPreferenceBias(1);
        return;
      }

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error('Bu özellik için yetkili bir oturum gerekir. Lütfen tekrar giriş yapın.');
        }
        throw new Error(payload?.error || 'Kayıtlı plan getirilemedi.');
      }

      setPlan(payload || null);
      setLastGeneratedAt(payload?.generatedAt ? new Date(payload.generatedAt) : null);
      const nextBias = Number(payload?.options?.preferenceBias);
      setPreferenceBias(Number.isFinite(nextBias) ? nextBias : 1);
      const nextRest = Number(payload?.options?.minRestDays);
      setMinRestDays(Number.isFinite(nextRest) ? nextRest : 1);
    } catch (err) {
      setError(err.message || 'Kayıtlı plan getirilemedi.');
    } finally {
      setLoadingSavedPlan(false);
    }
  }, [planningDate, token]);

  const generatePlan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!token) {
        throw new Error('Bu özelliği kullanmak için oturum açmalısınız.');
      }

      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      };

      const response = await fetch(`${API_BASE_URL}/ai/shift-plan`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          date: planningDate,
          options: {
            teamSize,
            allowAssigned,
            strategy,
            includeFatigue,
            preferenceBias,
            minRestDays
          },
          save: true
        })
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch (parseError) {
        payload = null;
      }

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error('Bu özellik için yetkili bir oturum gerekir. Lütfen tekrar giriş yapın.');
        }
        throw new Error(payload?.error || 'AI vardiya planı oluşturulamadı.');
      }

      setPlan(payload || null);
      setLastGeneratedAt(payload?.generatedAt ? new Date(payload.generatedAt) : new Date());
      const nextBias = Number(payload?.options?.preferenceBias);
      setPreferenceBias(Number.isFinite(nextBias) ? nextBias : preferenceBias);
      const nextRest = Number(payload?.options?.minRestDays);
      setMinRestDays(Number.isFinite(nextRest) ? nextRest : minRestDays);
      if (actions?.refresh) {
        actions.refresh();
      }
      await fetchSavedPlan();
    } catch (err) {
      setError(err.message || 'AI vardiya planı oluşturulamadı.');
    } finally {
      setLoading(false);
    }
  }, [planningDate, teamSize, allowAssigned, strategy, includeFatigue, preferenceBias, minRestDays, token, actions, fetchSavedPlan]);

  const downloadPlanReport = useCallback(async () => {
    setError(null);
    try {
      if (!token) {
        throw new Error('Bu özelliği kullanmak için oturum açmalısınız.');
      }

      const response = await fetch(`${API_BASE_URL}/ai/shift-plan/report?date=${planningDate}`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const payload = await response.text();
      if (!response.ok) {
        throw new Error(payload || 'Vardiya raporu indirilemedi.');
      }

      const blob = new Blob([payload], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `vardiya-raporu-${planningDate}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Vardiya raporu indirilemedi.');
    }
  }, [planningDate, token]);

  useEffect(() => {
    if (token) {
      fetchSavedPlan();
    } else {
      setPlan(null);
      setLastGeneratedAt(null);
    }
  }, [token, planningDate, fetchSavedPlan]);

  const isBusy = loading || loadingSavedPlan || state.loading;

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
          className="glass-section p-6 flex flex-col gap-6"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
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
              <h1 className="text-3xl font-display text-white">AI Vardiya Tasarımcısı</h1>
              <p className="text-sm text-slate-300/80">
                Personel tercihlerine, uygunluğa ve performans verilerine göre vardiya önerileri oluşturur.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200/90">
              <p>{readableDate}</p>
              <p className="text-xs text-slate-400">
                {lastGeneratedAt ? `Son oluşturma: ${format(lastGeneratedAt, 'HH:mm:ss', { locale: tr })}` : 'Plan henüz hazırlanmadı'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            <label className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-sm text-slate-200/90">
              <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Planlanacak Tarih</span>
              <input
                type="date"
                value={planningDate}
                onChange={(event) => setPlanningDate(event.target.value)}
                className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </label>

            <label className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-sm text-slate-200/90">
              <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Hedef Kadro</span>
              <input
                type="range"
                min="2"
                max="5"
                value={teamSize}
                onChange={(event) => setTeamSize(Number(event.target.value))}
                className="accent-sky-400"
              />
              <span>{teamSize} kişi / vardiya</span>
            </label>

            <label className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-sm text-slate-200/90">
              <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Strateji</span>
              <select
                value={strategy}
                onChange={(event) => setStrategy(event.target.value)}
                className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                <option value="balanced">Dengeli</option>
                <option value="preference-heavy">Tercih Odaklı</option>
                <option value="skill-priority">Yetkinlik Öncelikli</option>
                <option value="fatigue-safe">Yorgunluk Güvenli</option>
              </select>
            </label>

            <label className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-sm text-slate-200/90">
              <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Tercih Etkisi</span>
              <input
                type="range"
                min="0"
                max="3"
                step="0.1"
                value={preferenceBias}
                onChange={(event) => setPreferenceBias(Number(event.target.value))}
                className="accent-emerald-400"
              />
              <span>{preferenceBias.toFixed(1)}x ağırlık</span>
            </label>

            <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-sm text-slate-200/90">
              <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Kurallar</span>
              <label className="flex items-center justify-between gap-2">
                <span>Mevcut atamaları dahil et</span>
                <input
                  type="checkbox"
                  checked={allowAssigned}
                  onChange={(event) => setAllowAssigned(event.target.checked)}
                  className="h-4 w-4 accent-sky-400"
                />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span>Yorgunluk kontrolleri</span>
                <input
                  type="checkbox"
                  checked={includeFatigue}
                  onChange={(event) => setIncludeFatigue(event.target.checked)}
                  className="h-4 w-4 accent-sky-400"
                />
              </label>
              <label className="flex flex-col gap-2 text-xs text-slate-300/80">
                <span>Minimum dinlenme süresi</span>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="0"
                    max="4"
                    step="1"
                    value={minRestDays}
                    onChange={(event) => setMinRestDays(Number(event.target.value))}
                    className="accent-emerald-400 flex-1"
                  />
                  <span className="text-[11px] text-slate-200/80">{minRestDays} gün</span>
                </div>
              </label>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-400">
              {state.workers.length} personel ve {state.shifts.length} vardiya verisi değerlendirilecek.
            </div>
            <button
              type="button"
              onClick={generatePlan}
              disabled={isBusy || !token}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBusy ? (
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
              {token ? 'Planı Oluştur' : 'Giriş Gerekli'}
            </button>
            <button
              type="button"
              onClick={downloadPlanReport}
              disabled={isBusy || !token}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M12 5v11" />
                <path d="M8 12l4 4 4-4" />
                <path d="M5 19h14" />
              </svg>
              Raporu İndir
            </button>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
              {error}
            </div>
          )}
        </motion.section>

        {plan && (
          <motion.section
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="space-y-6"
          >
            {summaryCards.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {summaryCards.map((card) => (
                  <PlannerMetric key={card.title} {...card} />
                ))}
              </div>
            )}

            <div className="rounded-3xl border border-white/10 bg-slate-900/50 p-4 text-xs text-slate-200/80 space-y-2">
              <p className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70">Vardiya Politikası</p>
              <ul className="space-y-1">
                <li>• Gündüz vardiyası dört bölgenin tamamını kapsar, her bölgede bir amir gerektirir.</li>
                <li>• Ara vardiyası tek bölgeye atanır; bölge seçimi öncelik sıralamasına göre yapılır ve bir amir zorunludur.</li>
                <li>• Gece vardiyası tek bölgeye odaklanır ve bir amir ile çekirdek ekip planlanır.</li>
              </ul>
            </div>

            <div className="space-y-5">
              {shiftPlans.map((shiftPlan, index) => {
                const coverage = coverageMeta[shiftPlan.coverageStatus] || coverageMeta.partial;
                return (
                  <motion.article
                    key={shiftPlan.regionShiftId ?? `${shiftPlan.shift.id}-${index}`}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.05 }}
                    className="glass-section p-6 space-y-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Vardiya</p>
                        <h2 className="text-2xl font-display text-white">{shiftPlan.shift.name}</h2>
                        <p className="text-sm text-slate-300/80">
                          Bölge: {shiftPlan.region?.name || 'Genel'} • Öncelik {shiftPlan.priority}
                        </p>
                        <p className="text-sm text-slate-300/60">
                          {shiftPlan.shift.startTime} - {shiftPlan.shift.endTime}
                        </p>
                        {shiftPlan.shift.description && (
                          <p className="mt-1 text-xs text-slate-400">{shiftPlan.shift.description}</p>
                        )}
                        {shiftPlan.region?.description && (
                          <p className="mt-1 text-xs text-slate-400">{shiftPlan.region.description}</p>
                        )}
                        {shiftPlan.requirements?.length > 0 && (
                          <div className="mt-2 text-xs text-slate-300/70">
                            <span className="font-medium uppercase tracking-[0.2em]">Rol Gereksinimleri:</span>
                            <span className="ml-1 text-slate-200/80">
                              {shiftPlan.requirements.map((req) => `${req.role} (${req.requiredCount})`).join(', ')}
                            </span>
                          </div>
                        )}
                        <p className="mt-2 text-xs text-slate-400">Hedef kadro: {shiftPlan.targetTeamSize} kişi • {shiftPlan.summaryText}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className={`inline-flex items-center gap-2 rounded-full border px-4 py-1 text-[11px] font-semibold ${coverage.tone}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {coverage.label}
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-slate-200/80">
                          Güven {shiftPlan.confidence}%
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {shiftPlan.assigned.map((item) => (
                        <button
                          key={item.workerId}
                          type="button"
                          onClick={() => handleSelectWorker(item)}
                          className="rounded-3xl border border-white/10 bg-slate-900/70 p-4 space-y-3 text-left transition hover:border-sky-400/60 focus:outline-none focus:ring-2 focus:ring-sky-400"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-base font-medium text-white">{item.name}</p>
                              <p className="text-xs text-slate-300/70">{item.position}</p>
                            </div>
                            <div className="text-right text-[11px] text-slate-400">
                              <p>Skor {item.score}</p>
                              <p>Güven {item.confidence}%</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {item.flags.map((flag) => {
                              const copy = flagCopy[flag];
                              if (!copy) return null;
                              return (
                                <span key={flag} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${copy.tone}`}>
                                  {copy.label}
                                </span>
                              );
                            })}
                          </div>
                          {item.shiftPreference && (
                            <div className="text-[11px] text-slate-300/70">
                              Tercih seviyesi {item.shiftPreference.preferenceLevel} • Öncelik {item.shiftPreference.priority}
                            </div>
                          )}
                          <div className="space-y-1 text-[11px] text-slate-300/70">
                            {item.reasons.map((reason, idx) => (
                              <p key={idx}>• {reason}</p>
                            ))}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Ev bölge: {item.homeRegionId ?? 'Belirtilmedi'} • Kalan saat: {item.remainingHours ?? '—'} / {item.maxHours ?? '—'}
                          </div>
                        </button>
                      ))}
                      {!shiftPlan.assigned.length && (
                        <div className="rounded-3xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100">
                          Bu vardiya için uygun personel bulunamadı. Tercihleri gözden geçirip yeniden deneyin.
                        </div>
                      )}
                    </div>

                    {shiftPlan.alternates.length > 0 && (
                      <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                        <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Alternatif Öneriler</p>
                        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                          {shiftPlan.alternates.map((alt) => (
                            <div key={alt.workerId} className="rounded-2xl border border-white/10 bg-slate-900/50 p-3 text-xs text-slate-200/85">
                              <div className="flex items-center justify-between">
                                <span className="font-medium text-white">{alt.name}</span>
                                <span className="text-[10px] text-slate-400">Skor {alt.score}</span>
                              </div>
                              <p className="text-[10px] text-slate-400">{alt.position}</p>
                              <ul className="mt-2 space-y-1 text-[10px] text-slate-400">
                                {alt.reasons.map((reason, idx) => (
                                  <li key={idx}>• {reason}</li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {shiftPlan.notes.length > 0 && (
                      <div className="text-xs text-amber-200/80">
                        <p className="font-medium uppercase tracking-[0.2em]">Notlar</p>
                        <ul className="mt-1 space-y-1 text-amber-100/80">
                          {shiftPlan.notes.map((note, idx) => (
                            <li key={idx}>• {note}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </motion.article>
                );
              })}
            </div>

            {plan.insights?.length > 0 && (
              <motion.article
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.15 }}
                className="rounded-3xl border border-white/10 bg-slate-900/60 p-5"
              >
                <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">AI Analiz Notları</p>
                <ul className="mt-3 space-y-2 text-sm text-slate-100/85">
                  {plan.insights.map((insight, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
                      <span>{insight}</span>
                    </li>
                  ))}
                </ul>
              </motion.article>
            )}
          </motion.section>
        )}

        {!plan && !isBusy && !error && (
          <motion.section
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="rounded-3xl border border-dashed border-white/10 bg-white/5 p-6 text-center text-sm text-slate-300/70"
          >
            Ayarları belirleyip "Planı Oluştur" tuşuna basarak AI destekli vardiya planı oluşturabilirsiniz.
          </motion.section>
        )}
      </div>
      <WorkerDetailModal
        open={!!selectedWorkerDetail}
        worker={selectedWorkerDetail}
        onClose={() => setSelectedWorker(null)}
      />
    </div>
  );
}
