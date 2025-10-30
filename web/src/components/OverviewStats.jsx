import { motion } from 'framer-motion';

const defaultStatMock = {
  staffTotal: 0,
  staffAvailable: 0,
  staffAssigned: 0,
  activeShift: null,
  vehicleSummary: { total: 0, active: 0, maintenance: 0 },
  activityIndex: 0
};

const severityBadge = (
  <svg className="w-8 h-8" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M24 8L42 40H6L24 8Z" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M24 18V26" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <circle cx="24" cy="32" r="2.5" fill="currentColor" />
  </svg>
);

const vehicleBadge = (
  <svg className="w-8 h-8" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="6" y="16" width="36" height="14" rx="4" stroke="currentColor" strokeWidth="3" />
    <path d="M10 30V35" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M38 30V35" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <rect x="16" y="12" width="16" height="6" rx="3" stroke="currentColor" strokeWidth="3" />
  </svg>
);

const shiftBadge = (
  <svg className="w-8 h-8" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="24" cy="24" r="16" stroke="currentColor" strokeWidth="3" />
    <path d="M24 14V26L32 30" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const staffBadge = (
  <svg className="w-8 h-8" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M20 16C20 11.582 23.582 8 28 8C32.418 8 36 11.582 36 16C36 20.418 32.418 24 28 24C23.582 24 20 20.418 20 16Z" stroke="currentColor" strokeWidth="3" />
    <path d="M12 37C12 31.477 16.477 27 22 27H34C39.523 27 44 31.477 44 37" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M8 21C8 17.134 11.134 14 15 14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M4 37C4 30.373 9.373 25 16 25" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export default function OverviewStats({
  stats = defaultStatMock,
  fleet = null,
  issues = { open: 0, inProgress: 0, critical: 0 },
  nextShift = null
}) {
  const total = stats.staffTotal || 0;
  const assigned = stats.staffAssigned || 0;
  const available = stats.staffAvailable || 0;
  const assignmentRate = total ? Math.round((assigned / total) * 100) : 0;

  const activeShift = stats.activeShift;
  const activeWorkers = activeShift?.currentInstance?.workers?.length || 0;
  const activeVehicles = activeShift?.currentInstance?.vehicles?.length || 0;

  const fleetReadiness = fleet?.averageReadiness ?? 0;
  const readyRate = fleet?.readyRate ?? 0;
  const fleetRisk = fleet?.riskLabel || 'düşük';

  const nextShiftLabel = nextShift ? `${(nextShift.startTime || nextShift.start || '').slice(0, 5)} - ${(nextShift.endTime || nextShift.end || '').slice(0, 5)}` : 'Planlanıyor';

  const cards = [
    {
      id: 'workforce',
      title: 'Personel Kapsaması',
      value: `${assigned}/${total}`,
      accent: 'from-sky-600/70 via-sky-500/60 to-cyan-500/60',
      details: `${available} kişi müsait • ${assignmentRate}% görevde`,
      icon: staffBadge
    },
    {
      id: 'shift',
      title: activeShift ? 'Aktif Vardiya' : 'Sonraki Vardiya',
      value: activeShift ? activeShift.name : nextShift?.name || 'Bekleniyor',
      accent: 'from-indigo-500/60 via-indigo-400/55 to-blue-500/60',
      details: activeShift
        ? `${(activeShift.startTime || activeShift.start || '').slice(0, 5)} - ${(activeShift.endTime || activeShift.end || '').slice(0, 5)} • ${activeWorkers} personel • ${activeVehicles} araç`
        : `${nextShiftLabel}${nextShift ? ` • ${nextShift.regionName || 'Genel Bölge'}` : ''}`,
      icon: shiftBadge
    },
    {
      id: 'fleet',
      title: 'Filo Hazırlığı',
      value: `${fleetReadiness}%`,
      accent: 'from-emerald-500/65 via-teal-500/60 to-cyan-500/55',
      details: `Hazır ${readyRate}% • Risk ${fleetRisk}`,
      icon: vehicleBadge
    },
    {
      id: 'issues',
      title: 'Arıza Takibi',
      value: `${issues.open + issues.inProgress}`,
      accent: 'from-rose-600/70 via-amber-500/55 to-orange-500/55',
      details: `${issues.open} açık • ${issues.inProgress} serviste • ${issues.critical} kritik`,
      icon: severityBadge
    }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
      {cards.map((card, index) => (
        <motion.article
          key={card.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.08, duration: 0.45 }}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900/70 shadow-xl"
        >
          <div className={`absolute inset-0 bg-gradient-to-br ${card.accent} opacity-60`} />
          <div className="relative flex h-full flex-col justify-between p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-[0.32em] text-white/80">{card.title}</p>
                <h3 className="text-3xl font-display font-semibold text-white drop-shadow-sm">{card.value}</h3>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white">
                {card.icon}
              </div>
            </div>
            <p className="text-sm text-white/85">{card.details}</p>
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-white/70">
              <span className="inline-flex h-1.5 w-1.5 rounded-full bg-white/90" />
              Güncel verilerle senkronize
            </div>
          </div>
        </motion.article>
      ))}
    </div>
  );
}
