import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useDashboard } from '../hooks/useDashboardData.jsx';
import { FeatureIcon } from '../components/icons/featureIcons.jsx';
import ShiftAssignmentModal from '../components/ShiftAssignmentModal.jsx';
import VehicleDetailModal from '../components/VehicleDetailModal.jsx';

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: (i) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: i * 0.08,
      duration: 0.4,
      ease: [0.25, 0.46, 0.45, 0.94]
    }
  })
};

const pulseVariants = {
  initial: { scale: 1, opacity: 1 },
  pulse: {
    scale: [1, 1.05, 1],
    opacity: [1, 0.8, 1],
    transition: {
      duration: 2,
      repeat: Infinity,
      ease: 'easeInOut'
    }
  }
};

export default function Dashboard({ onNavigate }) {
  const { state, actions } = useDashboard();
  const [assignmentTarget, setAssignmentTarget] = useState(null);
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [detailVehicleId, setDetailVehicleId] = useState(null);
  const [selectedMetric, setSelectedMetric] = useState(null);

  // Data processing
  const summary = state.overview || {};
  const fleetSummary = state.fleetInsights || {};

  const activeShift = useMemo(
    () => state.shifts.find((shift) => shift.currentInstance?.isActive) || null,
    [state.shifts]
  );

  const nextShift = useMemo(() => {
    if (!state.shifts?.length) return null;
    const orderValue = (shift) => {
      const value = shift.startTime || shift.start || '00:00';
      const [hour = '0', minute = '0'] = value.split(':');
      return Number(hour) * 60 + Number(minute);
    };
    const sorted = [...state.shifts].sort((a, b) => orderValue(a) - orderValue(b));
    if (!activeShift) return sorted[0] || null;
    const currentOrder = orderValue(activeShift);
    const upcoming = sorted.find((shift) => orderValue(shift) > currentOrder && shift.id !== activeShift.id);
    return upcoming || sorted.find((shift) => shift.id !== activeShift.id) || null;
  }, [state.shifts, activeShift]);

  const openIssues = useMemo(
    () => (state.vehicleIssues || []).filter((issue) => issue.status !== 'resolved'),
    [state.vehicleIssues]
  );

  const issueStats = useMemo(() => ({
    open: openIssues.filter((issue) => issue.status === 'open').length,
    inProgress: openIssues.filter((issue) => issue.status === 'in_progress').length,
    critical: openIssues.filter((issue) => issue.severity === 'critical').length
  }), [openIssues]);

  const assignmentShift = useMemo(() => {
    if (!assignmentTarget) return null;
    return state.shifts.find((shift) => shift.id === assignmentTarget.id) || assignmentTarget;
  }, [assignmentTarget, state.shifts]);

  const detailVehicle = useMemo(() => {
    if (detailVehicleId == null) return null;
    return state.vehicles.find((vehicle) => vehicle.id === detailVehicleId) || null;
  }, [detailVehicleId, state.vehicles]);

  const handleSaveAssignments = async (workerIds) => {
    if (!assignmentShift) return;
    try {
      setAssignmentSaving(true);
      await actions.assignWorkersToShift(assignmentShift, workerIds);
      setAssignmentTarget(null);
    } catch (error) {
      console.error(error);
    } finally {
      setAssignmentSaving(false);
    }
  };

  // Top metrics with trends
  const topMetrics = [
    {
      id: 'personnel',
      label: 'Personel Kapasitesi',
      value: `${summary.staffAssigned || 0}/${summary.staffTotal || 0}`,
      subtext: `${summary.staffAvailable || 0} müsait`,
      icon: 'personnel',
      gradient: 'from-sky-500/20 via-cyan-500/20 to-blue-500/20',
      glowColor: 'shadow-sky-500/20',
      iconColor: 'text-sky-300',
      borderColor: 'border-sky-400/40',
      progress: summary.staffTotal ? Math.round((summary.staffAssigned / summary.staffTotal) * 100) : 0,
      trend: { value: '+12%', isPositive: true },
      sparkline: [65, 70, 68, 75, 80, 78, summary.staffTotal ? Math.round((summary.staffAssigned / summary.staffTotal) * 100) : 0]
    },
    {
      id: 'fleet',
      label: 'Filo Sağlığı',
      value: `${fleetSummary.averageReadiness ?? 0}%`,
      subtext: `${fleetSummary.statusCounts?.active || 0}/${fleetSummary.statusCounts?.total || 0} aktif`,
      icon: 'fleet',
      gradient: 'from-emerald-500/20 via-teal-500/20 to-green-500/20',
      glowColor: 'shadow-emerald-500/20',
      iconColor: 'text-emerald-300',
      borderColor: 'border-emerald-400/40',
      progress: fleetSummary.averageReadiness ?? 0,
      trend: { value: '+5%', isPositive: true },
      sparkline: [82, 85, 83, 88, 90, 87, fleetSummary.averageReadiness ?? 0]
    },
    {
      id: 'shift',
      label: activeShift ? 'Aktif Vardiya' : 'Sonraki Vardiya',
      value: activeShift?.name || nextShift?.name || 'Bekleniyor',
      subtext: activeShift 
        ? `${activeShift.currentInstance?.workers?.length || 0} personel` 
        : nextShift ? `${(nextShift.startTime || '').slice(0, 5)}` : 'Planlanacak',
      icon: 'planner',
      gradient: 'from-indigo-500/20 via-purple-500/20 to-violet-500/20',
      glowColor: 'shadow-indigo-500/20',
      iconColor: 'text-indigo-300',
      borderColor: 'border-indigo-400/40',
      badge: activeShift ? 'Aktif' : null,
      isPulse: !!activeShift
    },
    {
      id: 'issues',
      label: 'Arıza Durumu',
      value: `${openIssues.length}`,
      subtext: `${issueStats.critical} kritik`,
      icon: 'vehicle-issues',
      gradient: 'from-rose-500/20 via-red-500/20 to-orange-500/20',
      glowColor: 'shadow-rose-500/20',
      iconColor: 'text-rose-300',
      borderColor: 'border-rose-400/40',
      alert: issueStats.critical > 0,
      trend: { value: '-8%', isPositive: true },
      sparkline: [15, 18, 16, 12, 10, 8, openIssues.length]
    }
  ];

  // Quick actions with enhanced styling
  const quickActions = [
    {
      id: 'planner',
      label: 'Vardiya Planla',
      description: 'AI destekli akıllı planlama',
      icon: 'planner',
      color: 'from-sky-500 to-indigo-500',
      bgGradient: 'from-sky-500/10 to-indigo-500/10',
      onClick: () => onNavigate?.('planner')
    },
    {
      id: 'voice-command-center',
      label: 'Sesli Komut',
      description: 'Sesli asistan ile hızlı işlem',
      icon: 'voice-command-center',
      color: 'from-purple-500 to-pink-500',
      bgGradient: 'from-purple-500/10 to-pink-500/10',
      onClick: () => onNavigate?.('voice-command-center')
    },
    {
      id: 'personnel',
      label: 'Personel',
      description: 'Kadro ve performans yönetimi',
      icon: 'personnel',
      color: 'from-emerald-500 to-teal-500',
      bgGradient: 'from-emerald-500/10 to-teal-500/10',
      onClick: () => onNavigate?.('personnel')
    },
    {
      id: 'fleet',
      label: 'Filo',
      description: 'Araç takip ve bakım sistemi',
      icon: 'fleet',
      color: 'from-amber-500 to-orange-500',
      bgGradient: 'from-amber-500/10 to-orange-500/10',
      onClick: () => onNavigate?.('fleet')
    },
    {
      id: 'operations-reports',
      label: 'Raporlar',
      description: 'Detaylı analiz ve raporlama',
      icon: 'operations-reports',
      color: 'from-blue-500 to-cyan-500',
      bgGradient: 'from-blue-500/10 to-cyan-500/10',
      onClick: () => onNavigate?.('operations-reports')
    },
    {
      id: 'voice-inbox',
      label: 'Sesli Talimatlar',
      description: 'Gelen mesaj ve talimatlar',
      icon: 'voice-inbox',
      color: 'from-violet-500 to-purple-500',
      bgGradient: 'from-violet-500/10 to-purple-500/10',
      onClick: () => onNavigate?.('voice-inbox'),
      badge: state.unreadCount > 0 ? state.unreadCount : null
    }
  ];

  // Recent activity / issues
  const recentIssues = useMemo(() => {
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    return [...openIssues]
      .sort((a, b) => {
        const severityDiff = (severityOrder[a.severity] ?? 99) - (severityOrder[b.severity] ?? 99);
        if (severityDiff !== 0) return severityDiff;
        const timeA = a.reportedAt ? new Date(a.reportedAt).getTime() : 0;
        const timeB = b.reportedAt ? new Date(b.reportedAt).getTime() : 0;
        return timeB - timeA;
      })
      .slice(0, 6);
  }, [openIssues]);

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'critical': return 'text-rose-400 bg-rose-500/10 border-rose-500/30';
      case 'high': return 'text-orange-400 bg-orange-500/10 border-orange-500/30';
      case 'medium': return 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30';
      default: return 'text-blue-400 bg-blue-500/10 border-blue-500/30';
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity) {
      case 'critical': return (
        <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01" />
        </svg>
      );
      case 'high': return (
        <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      );
      default: return (
        <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      );
    }
  };

  // Recent activity timeline
  const recentActivity = useMemo(() => {
    const activities = [];
    
    if (activeShift) {
      activities.push({
        id: 'shift-active',
        type: 'shift',
        title: 'Vardiya Başladı',
        description: `${activeShift.name} vardiyası aktif`,
        time: 'Şimdi',
        icon: 'planner',
        color: 'text-emerald-400'
      });
    }

    openIssues.slice(0, 3).forEach((issue, i) => {
      activities.push({
        id: `issue-${issue.id}`,
        type: 'issue',
        title: 'Yeni Arıza Raporu',
        description: `${issue.vehiclePlate || 'Araç'} - ${issue.severity}`,
        time: issue.reportedAt ? new Date(issue.reportedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : 'Bilinmiyor',
        icon: 'vehicle-issues',
        color: issue.severity === 'critical' ? 'text-rose-400' : 'text-amber-400'
      });
    });

    return activities.slice(0, 5);
  }, [activeShift, openIssues]);

  return (
    <div className="relative w-full">
      {/* Background Effects */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 h-80 w-80 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="absolute top-1/2 -left-40 h-80 w-80 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute -bottom-40 right-1/3 h-80 w-80 rounded-full bg-purple-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Page Header with real-time indicator */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="absolute -inset-3 rounded-2xl bg-gradient-to-r from-sky-500/20 to-indigo-500/20 blur-xl" />
              <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-800 shadow-2xl">
                <FeatureIcon name="dashboard" className="h-7 w-7 text-sky-300" />
              </div>
            </div>
            <div>
              <h1 className="text-3xl font-display font-bold text-white">
                Ana Panel
              </h1>
              <div className="mt-1 flex items-center gap-2">
                <motion.span
                  animate={{ opacity: [1, 0.5, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                />
                <p className="text-sm text-slate-400">Canlı veri akışı aktif</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={actions.refresh}
              disabled={state.loading}
              className="group inline-flex items-center gap-2 rounded-xl border border-white/10 bg-gradient-to-r from-white/5 to-white/10 px-4 py-2.5 text-sm font-medium text-slate-200 shadow-lg transition hover:border-sky-400/40 hover:from-sky-500/10 hover:to-indigo-500/10 disabled:opacity-50"
            >
              <svg className={`h-4 w-4 transition-transform group-hover:rotate-180 ${state.loading ? 'animate-spin' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 12a9 9 0 1 1-9-9" />
              </svg>
              Yenile
            </button>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-gradient-to-r from-white/5 to-white/10 px-4 py-2.5 shadow-lg">
              <svg className="h-4 w-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span className="text-sm font-medium text-slate-300">
                {state.selectedDate || new Date().toLocaleDateString('tr-TR')}
              </span>
            </div>
          </div>
        </motion.div>

        {/* Top Metrics Grid - Enhanced */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {topMetrics.map((metric, index) => (
            <motion.div
              key={metric.id}
              custom={index}
              initial="hidden"
              animate="visible"
              variants={cardVariants}
              onClick={() => setSelectedMetric(metric.id === selectedMetric ? null : metric.id)}
              className={`group relative cursor-pointer overflow-hidden rounded-2xl border ${metric.borderColor} bg-gradient-to-br from-slate-900/90 to-slate-800/70 p-6 shadow-2xl backdrop-blur-sm transition-all duration-300 hover:scale-[1.02] hover:${metric.glowColor} hover:shadow-3xl`}
            >
              {/* Animated gradient background */}
              <motion.div
                className={`absolute inset-0 bg-gradient-to-br ${metric.gradient} opacity-40`}
                animate={{
                  scale: selectedMetric === metric.id ? 1.1 : 1,
                  opacity: selectedMetric === metric.id ? 0.6 : 0.4
                }}
                transition={{ duration: 0.3 }}
              />
              
              {/* Glow effect on hover */}
              <div className={`absolute inset-0 bg-gradient-to-br ${metric.gradient} opacity-0 blur-xl transition-opacity group-hover:opacity-30`} />

              <div className="relative z-10 space-y-4">
                <div className="flex items-start justify-between">
                  <motion.div
                    variants={metric.isPulse ? pulseVariants : {}}
                    initial="initial"
                    animate={metric.isPulse ? "pulse" : "initial"}
                    className={`flex h-14 w-14 items-center justify-center rounded-xl border ${metric.borderColor} bg-gradient-to-br ${metric.gradient} ${metric.iconColor} shadow-lg`}
                  >
                    <FeatureIcon name={metric.icon} className="h-7 w-7" />
                  </motion.div>
                  <div className="flex flex-col items-end gap-2">
                    {metric.badge && (
                      <motion.span
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-200"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                        {metric.badge}
                      </motion.span>
                    )}
                    {metric.trend && (
                      <div className={`flex items-center gap-1 text-xs font-semibold ${metric.trend.isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {metric.trend.isPositive ? (
                          <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M12 19V5M5 12l7-7 7 7" />
                          </svg>
                        ) : (
                          <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M12 5v14M19 12l-7 7-7-7" />
                          </svg>
                        )}
                        {metric.trend.value}
                      </div>
                    )}
                    {metric.alert && (
                      <motion.span
                        animate={{ scale: [1, 1.2, 1] }}
                        transition={{ duration: 1, repeat: Infinity }}
                        className="flex h-3 w-3 rounded-full bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.8)]"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    {metric.label}
                  </p>
                  <p className="mt-2 text-3xl font-display font-bold text-white">
                    {metric.value}
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    {metric.subtext}
                  </p>
                </div>

                {/* Progress bar or sparkline */}
                {metric.progress !== undefined && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Doluluk</span>
                      <span className="font-semibold text-white">{metric.progress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${metric.progress}%` }}
                        transition={{ delay: index * 0.1 + 0.3, duration: 1, ease: 'easeOut' }}
                        className={`h-full rounded-full bg-gradient-to-r ${metric.gradient.replace(/\/20/g, '')}`}
                      />
                    </div>
                  </div>
                )}

                {/* Mini sparkline */}
                {metric.sparkline && (
                  <div className="flex items-end gap-0.5 opacity-50">
                    {metric.sparkline.map((value, i) => (
                      <motion.div
                        key={i}
                        initial={{ height: 0 }}
                        animate={{ height: `${(value / 100) * 24}px` }}
                        transition={{ delay: index * 0.1 + 0.1 * i, duration: 0.3 }}
                        className={`w-full rounded-t bg-gradient-to-t ${metric.gradient.replace(/\/20/g, '/60')}`}
                        style={{ minHeight: '2px' }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Quick Actions - Enhanced Grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/70 to-slate-800/50 p-6 shadow-2xl backdrop-blur-sm"
        >
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-white">Hızlı Erişim</h2>
              <p className="mt-1 text-sm text-slate-400">En çok kullanılan modüller</p>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-400">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
              </svg>
              6 modül
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {quickActions.map((action, index) => (
              <motion.button
                key={action.id}
                type="button"
                onClick={action.onClick}
                custom={index}
                initial="hidden"
                animate="visible"
                variants={cardVariants}
                whileHover={{ scale: 1.05, y: -4 }}
                whileTap={{ scale: 0.98 }}
                className="group relative overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-800/80 to-slate-900/80 p-4 text-left shadow-lg backdrop-blur-sm transition-all duration-300 hover:border-white/20 hover:shadow-2xl"
              >
                {/* Background gradient on hover */}
                <motion.div
                  className={`absolute inset-0 bg-gradient-to-br ${action.bgGradient} opacity-0 transition-opacity`}
                  whileHover={{ opacity: 1 }}
                />

                <div className="relative z-10 flex flex-col items-center gap-3 text-center">
                  <div className="relative">
                    <motion.div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${action.color} text-white shadow-lg`}
                      whileHover={{ rotate: [0, -10, 10, -10, 0] }}
                      transition={{ duration: 0.5 }}
                    >
                      <FeatureIcon name={action.icon} className="h-6 w-6" />
                    </motion.div>
                    {action.badge && (
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-lg"
                      >
                        {action.badge}
                      </motion.span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{action.label}</p>
                    <p className="mt-1 truncate text-xs text-slate-400 opacity-0 transition-opacity group-hover:opacity-100">
                      {action.description}
                    </p>
                  </div>
                  <svg className="h-4 w-4 text-slate-400 opacity-0 transition-all group-hover:translate-x-1 group-hover:opacity-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </div>
              </motion.button>
            ))}
          </div>
        </motion.div>

        {/* Two Column Layout - Enhanced */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Active Shift Card - 2 columns */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="lg:col-span-2 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-slate-800/60 p-6 shadow-2xl backdrop-blur-sm"
          >
            <div className="mb-6 flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/40 bg-indigo-500/20">
                  <svg className="h-5 w-5 text-indigo-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-white">
                    {activeShift ? 'Aktif Vardiya' : 'Sonraki Vardiya'}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-400">
                    Vardiya yönetimi ve atamaları
                  </p>
                </div>
              </div>
              {(activeShift || nextShift) && (
                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${activeShift ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40' : 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/40'}`}>
                  {activeShift && (
                    <motion.span
                      animate={{ scale: [1, 1.3, 1] }}
                      transition={{ duration: 1.5, repeat: Infinity }}
                      className="h-2 w-2 rounded-full bg-emerald-400"
                    />
                  )}
                  {activeShift ? 'Çalışıyor' : 'Bekliyor'}
                </span>
              )}
            </div>

            {(activeShift || nextShift) ? (
              <>
                <div className="mb-6 rounded-xl border border-white/10 bg-gradient-to-br from-white/5 to-white/[0.02] p-6 backdrop-blur-sm">
                  <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex-1">
                      <div className="mb-2 flex items-center gap-2">
                        <h3 className="text-2xl font-display font-bold text-white">
                          {activeShift?.name || nextShift?.name}
                        </h3>
                        {activeShift && (
                          <motion.span
                            animate={{ opacity: [0.5, 1, 0.5] }}
                            transition={{ duration: 2, repeat: Infinity }}
                            className="inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-slate-300">
                        <div className="flex items-center gap-1.5">
                          <svg className="h-4 w-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          <span className="font-medium">
                            {activeShift
                              ? `${(activeShift.startTime || '').slice(0, 5)} - ${(activeShift.endTime || '').slice(0, 5)}`
                              : `${(nextShift.startTime || '').slice(0, 5)} - ${(nextShift.endTime || '').slice(0, 5)}`
                            }
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <svg className="h-4 w-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                            <circle cx="12" cy="10" r="3" />
                          </svg>
                          <span>{activeShift?.regionName || nextShift?.regionName || 'Genel Bölge'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex h-24 w-24 flex-shrink-0 items-center justify-center rounded-full border-4 border-sky-400/30 bg-gradient-to-br from-sky-500/20 to-indigo-500/20 shadow-lg">
                      <div className="text-center">
                        <p className="text-3xl font-bold text-white">
                          {activeShift?.currentInstance?.workers?.length || 0}
                        </p>
                        <p className="text-xs text-slate-400">personel</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {[
                    { label: 'Personel', value: activeShift?.currentInstance?.workers?.length || 0, icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' },
                    { label: 'Araç', value: activeShift?.currentInstance?.vehicles?.length || 0, icon: 'M3 18h18M5 21h14' },
                    { label: 'Bölge', value: activeShift?.regionName?.split(' ')[0] || '-', icon: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z', isText: true },
                    { label: 'Durum', value: activeShift ? '✓' : '⏱', icon: 'M22 11.08V12a10 10 0 1 1-5.93-9.14', isText: true }
                  ].map((stat, i) => (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.6 + i * 0.05 }}
                      className="rounded-xl border border-white/10 bg-gradient-to-br from-white/5 to-transparent p-4 text-center backdrop-blur-sm"
                    >
                      <svg className="mx-auto mb-2 h-4 w-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d={stat.icon} />
                      </svg>
                      <p className="text-xs text-slate-400">{stat.label}</p>
                      <p className={`mt-1 font-semibold text-white ${stat.isText ? 'text-base' : 'text-xl'}`}>
                        {stat.value}
                      </p>
                    </motion.div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setAssignmentTarget(activeShift || nextShift)}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-gradient-to-r from-white/10 to-white/5 px-4 py-2.5 text-sm font-medium text-white shadow-lg transition hover:border-sky-400/60 hover:from-sky-500/20 hover:to-indigo-500/20"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M20 8v6M23 11h-6" />
                    </svg>
                    Personel Ata
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('planner')}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-gradient-to-r from-white/10 to-white/5 px-4 py-2.5 text-sm font-medium text-white shadow-lg transition hover:border-indigo-400/60 hover:from-indigo-500/20 hover:to-purple-500/20"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                    Planlayıcı
                  </button>
                </div>
              </>
            ) : (
              <div className="py-16 text-center">
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-transparent"
                >
                  <svg className="h-10 w-10 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </motion.div>
                <p className="text-lg font-medium text-slate-300">Henüz planlanmış vardiya yok</p>
                <p className="mt-2 text-sm text-slate-400">Vardiya planlayıcıdan yeni vardiya oluşturun</p>
                <button
                  type="button"
                  onClick={() => onNavigate?.('planner')}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:shadow-xl hover:scale-105"
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Vardiya Planla
                </button>
              </div>
            )}
          </motion.div>

          {/* Right Column - Activity & Issues */}
          <div className="space-y-6">
            {/* Recent Activity Timeline */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/80 to-slate-800/60 p-6 shadow-2xl backdrop-blur-sm"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-400/40 bg-purple-500/20">
                    <svg className="h-4 w-4 text-purple-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                    </svg>
                  </div>
                  <h3 className="font-semibold text-white">Son Aktiviteler</h3>
                </div>
                <span className="text-xs text-slate-400">Canlı</span>
              </div>

              <div className="space-y-3">
                <AnimatePresence>
                  {recentActivity.map((activity, index) => (
                    <motion.div
                      key={activity.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      transition={{ delay: index * 0.05 }}
                      className="flex items-start gap-3 rounded-lg border border-white/5 bg-white/[0.02] p-3 backdrop-blur-sm transition hover:bg-white/5"
                    >
                      <div className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 ${activity.color}`}>
                        <FeatureIcon name={activity.icon} className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="truncate text-sm font-medium text-white">{activity.title}</p>
                        <p className="mt-0.5 truncate text-xs text-slate-400">{activity.description}</p>
                        <p className="mt-1 text-xs text-slate-500">{activity.time}</p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Recent Issues */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
              className="rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/80 to-slate-800/60 p-6 shadow-2xl backdrop-blur-sm"
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/40 bg-rose-500/20">
                    <svg className="h-4 w-4 text-rose-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                  </div>
                  <h3 className="font-semibold text-white">Aktif Arızalar</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate?.('vehicle-issues')}
                  className="text-xs text-sky-300 transition hover:text-sky-200"
                >
                  Tümünü Gör →
                </button>
              </div>

              {recentIssues.length > 0 ? (
                <div className="space-y-2">
                  {recentIssues.map((issue, index) => (
                    <motion.div
                      key={issue.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.7 + index * 0.03 }}
                      whileHover={{ scale: 1.02, x: 4 }}
                      className="group cursor-pointer rounded-lg border border-white/5 bg-white/[0.02] p-3 backdrop-blur-sm transition hover:border-white/10 hover:bg-white/5"
                    >
                      <div className="flex items-start gap-3">
                        <span className={`mt-0.5 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold uppercase ${getSeverityColor(issue.severity)}`}>
                          {getSeverityIcon(issue.severity)}
                          {issue.severity || 'low'}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="truncate text-sm font-medium text-white group-hover:text-sky-300">
                            {issue.vehiclePlate || `Araç #${issue.vehicleId}`}
                          </p>
                          <p className="mt-1 truncate text-xs text-slate-400">
                            {issue.description || 'Açıklama yok'}
                          </p>
                        </div>
                        <svg className="h-4 w-4 flex-shrink-0 text-slate-500 opacity-0 transition group-hover:translate-x-1 group-hover:opacity-100" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center">
                  <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-emerald-500/20 to-teal-500/20">
                    <svg className="h-8 w-8 text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  </div>
                  <p className="font-medium text-slate-300">Açık arıza yok</p>
                  <p className="mt-1 text-xs text-slate-400">Tüm araçlar hazır durumda</p>
                </div>
              )}
            </motion.div>
          </div>
        </div>

        {/* Bottom Section - Fleet Stats - Enhanced */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
          className="rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-slate-800/60 p-6 shadow-2xl backdrop-blur-sm"
        >
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-400/40 bg-gradient-to-br from-emerald-500/20 to-teal-500/20">
                <FeatureIcon name="fleet" className="h-6 w-6 text-emerald-300" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-white">Filo Sağlık Durumu</h2>
                <p className="mt-0.5 text-sm text-slate-400">Araç filosunun detaylı analizi</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('fleet')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-gradient-to-r from-white/10 to-white/5 px-4 py-2.5 text-sm font-medium text-white shadow-lg transition hover:border-emerald-400/60 hover:from-emerald-500/20 hover:to-teal-500/20"
            >
              <FeatureIcon name="fleet" className="h-4 w-4" />
              Detaylı Panel
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Genel Hazırlık', value: `${fleetSummary.averageReadiness ?? 0}%`, color: 'emerald', icon: 'M9 12l2 2 4-4' },
              { label: 'Hazır Oran', value: `${fleetSummary.readyRate ?? 0}%`, color: 'sky', icon: 'M5 13l4 4L19 7' },
              { label: 'Toplam Araç', value: fleetSummary.statusCounts?.total || 0, color: 'slate', icon: 'M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2' },
              { label: 'Aktif Görevde', value: fleetSummary.statusCounts?.active || 0, color: 'blue', icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
              { label: 'Bakımda', value: fleetSummary.statusCounts?.maintenance || 0, color: 'amber', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' },
              { label: 'Risk Seviyesi', value: (fleetSummary.riskLabel || 'düşük').toUpperCase(), color: 'rose', icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z', isText: true }
            ].map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 + index * 0.05 }}
                whileHover={{ scale: 1.05, y: -4 }}
                className={`group relative overflow-hidden rounded-xl border border-${stat.color}-400/30 bg-gradient-to-br from-${stat.color}-500/10 to-transparent p-5 shadow-lg backdrop-blur-sm transition-all hover:border-${stat.color}-400/50 hover:shadow-xl`}
              >
                <div className={`absolute inset-0 bg-gradient-to-br from-${stat.color}-500/5 to-transparent opacity-0 transition-opacity group-hover:opacity-100`} />
                <div className="relative z-10 text-center">
                  <svg className={`mx-auto mb-2 h-5 w-5 text-${stat.color}-400`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d={stat.icon} />
                  </svg>
                  <p className="mb-2 text-xs text-slate-400">{stat.label}</p>
                  <motion.p
                    initial={{ scale: 0.9 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.8 + index * 0.05 + 0.2 }}
                    className={`font-bold text-white ${stat.isText ? 'text-lg' : 'text-2xl'}`}
                  >
                    {stat.value}
                  </motion.p>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Modals */}
      <ShiftAssignmentModal
        open={!!assignmentShift}
        shift={assignmentShift}
        workers={state.workers}
        assignedWorkerIds={assignmentShift?.currentInstance?.workers?.map((w) => w.workerId) || []}
        onClose={() => setAssignmentTarget(null)}
        onSave={handleSaveAssignments}
        saving={assignmentSaving}
      />

      <VehicleDetailModal
        open={!!detailVehicle}
        vehicle={detailVehicle}
        onClose={() => setDetailVehicleId(null)}
      />
    </div>
  );
}
