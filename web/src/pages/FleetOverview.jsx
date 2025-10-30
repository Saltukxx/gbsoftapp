import { useMemo, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { useDashboard } from '../hooks/useDashboardData.jsx';
import VehicleMosaic from '../components/VehicleMosaic.jsx';
import VehicleDetailModal from '../components/VehicleDetailModal.jsx';
import UnifiedMapView from '../components/UnifiedMapView.jsx';
import RouteOptimizationControls from '../components/RouteOptimizationControls.jsx';
import { createSimulatorsFromRoutes } from '../utils/gpsSimulator.js';


const overviewCards = (fleet) => [
  {
    label: 'Filodaki Araç',
    value: fleet.total,
    meta: `Aktif ${fleet.statusCounts.active} • Bakımda ${fleet.statusCounts.maintenance}`,
    accent: 'from-sky-500/40 via-cyan-400/60 to-indigo-500/50',
    icon: (
      <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M3 13h18" />
        <path d="M5 16h14" />
        <path d="M6 6h12l3 5H3z" />
      </svg>
    )
  },
  {
    label: 'Hazır Olma Skoru',
    value: `${fleet.averageReadiness}%`,
    meta: `Hazır oranı ${fleet.readyRate}%`,
    accent: 'from-emerald-500/40 to-teal-400/60',
    icon: (
      <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 12h16" />
        <path d="M12 4v16" />
      </svg>
    )
  },
  {
    label: 'Risk Durumu',
    value: fleet.riskLabel,
    meta: `${fleet.atRiskTotal} araç yüksek riskte`,
    accent: 'from-amber-500/40 via-orange-400/40 to-pink-500/40',
    icon: (
      <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M12 8v4" />
        <path d="M12 16h.01" />
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3H20.5a2 2 0 0 0 1.71-3L13.75 3.86a2 2 0 0 0-3.46 0z" />
      </svg>
    )
  }
];

export default function FleetOverview({ onBack }) {
  const { state, actions } = useDashboard();
  const [detailVehicleId, setDetailVehicleId] = useState(null);
  const [simulatorRunning, setSimulatorRunning] = useState(false);
  const fleetSimulatorRef = useRef(null);
  
  const fleet = state.fleetInsights || {
    total: 0,
    statusCounts: { active: 0, maintenance: 0, rest: 0, available: 0, other: 0 },
    averageReadiness: 0,
    readyRate: 0,
    riskLabel: 'düşük',
    watchlist: [],
    cautionList: [],
    recommendations: [],
    insights: []
  };

  const optimizedRoutes = state.optimizedRoutes || { routes: [], summary: null };
  const routeSettings = state.routeSettings || { vehicleCount: 4, maxStops: 12, maxDistanceKm: 14, strategy: 'balanced' };
  const optimizingRoutes = Boolean(state.optimizingRoutes);

  // GPS Simulator control
  const handleToggleSimulator = () => {
    if (!optimizedRoutes.routes?.length) {
      alert('Önce rota optimizasyonu yapın');
      return;
    }

    if (simulatorRunning) {
      // Stop simulation
      if (fleetSimulatorRef.current) {
        fleetSimulatorRef.current.stopAll();
        fleetSimulatorRef.current = null;
      }
      setSimulatorRunning(false);
      console.log('[Fleet] GPS simulation stopped');
    } else {
      // Start simulation
      try {
        // Determine API URL based on current location
        const protocol = window.location.protocol;
        const hostname = window.location.hostname;
        const port = hostname === 'localhost' ? '3002' : window.location.port;
        const apiBaseUrl = port ? `${protocol}//${hostname}:${port}` : `${protocol}//${hostname}`;
        
        const simulator = createSimulatorsFromRoutes(
          optimizedRoutes.routes,
          state.vehicles,
          apiBaseUrl
        );
        simulator.startAll();
        fleetSimulatorRef.current = simulator;
        setSimulatorRunning(true);
        console.log('[Fleet] GPS simulation started with', simulator.simulators.size, 'vehicles');
      } catch (error) {
        console.error('[Fleet] Failed to start GPS simulation:', error);
        alert('GPS simülatörü başlatılamadı');
      }
    }
  };

  const detailVehicle = useMemo(() => {
    if (detailVehicleId == null) return null;
    return state.vehicles.find((vehicle) => vehicle.id === detailVehicleId) || null;
  }, [detailVehicleId, state.vehicles]);

  const cards = useMemo(() => overviewCards(fleet), [fleet]);

  const insights = useMemo(() => {
    const list = [];
    if (fleet.watchlist.length) {
      list.push(`${fleet.watchlist.length} araç için acil müdahale öneriliyor.`);
    }
    if (fleet.cautionList.length) {
      list.push(`${fleet.cautionList.length} araç gözlem altında tutulmalı.`);
    }
    return list.concat(fleet.recommendations || []);
  }, [fleet.watchlist, fleet.cautionList, fleet.recommendations]);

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
          className="glass-section p-6 space-y-6"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-emerald-400/60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                Panele Dön
              </button>
              <h1 className="text-3xl font-display text-white">Filo Komuta Merkezi</h1>
              <p className="text-sm text-slate-300/80">
                Araç hazır olma, risk takibi ve saha atamalarını tek ekranda yönetin.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200/90">
              <p>Toplam araç: {fleet.total}</p>
              <p className="text-xs text-slate-400">Aktif görev: {fleet.statusCounts.active}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {cards.map((card) => (
              <motion.article
                key={card.label}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900/70 p-5"
              >
                <div className={`absolute inset-0 bg-gradient-to-br ${card.accent} opacity-60`} />
                <div className="relative flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">{card.label}</p>
                    <p className="mt-1 text-3xl font-display text-white">{card.value}</p>
                    <p className="text-xs text-slate-200/75">{card.meta}</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-white">
                    {card.icon}
                  </div>
                </div>
              </motion.article>
            ))}
          </div>

          {insights.length > 0 && (
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-5">
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">AI Filo Analizi</p>
              <ul className="mt-3 space-y-2 text-sm text-slate-100/85">
                {insights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.05 }}
          className="space-y-6"
        >
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <RouteOptimizationControls
                settings={routeSettings}
                summary={optimizedRoutes.summary}
                optimizing={optimizingRoutes}
                onApply={actions.optimizeRoutes}
              />
            </div>
            {optimizedRoutes.routes?.length > 0 && (
              <button
                type="button"
                onClick={handleToggleSimulator}
                disabled={optimizingRoutes}
                className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                  simulatorRunning
                    ? 'border-red-400/40 bg-red-500/10 text-red-200 hover:bg-red-500/20'
                    : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {simulatorRunning ? (
                  <>
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                    GPS Simülasyonu Durdur
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M10 8l6 4-6 4V8z" fill="currentColor" />
                    </svg>
                    GPS Simülasyonu Başlat
                  </>
                )}
              </button>
            )}
          </div>
          <div className="h-[600px] overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50 backdrop-blur-sm">
            <UnifiedMapView
              routes={optimizedRoutes.routes}
              summary={optimizedRoutes.summary}
              vehicles={state.vehicles}
              showSegments={false}
              showVehicles={true}
              onVehicleClick={(vehicleId) => {
                const vehicle = state.vehicles.find(v => v.id === vehicleId);
                if (vehicle) setDetailVehicleId(vehicle.id);
              }}
            />
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="glass-section p-6 space-y-6"
        >
          <VehicleMosaic
            vehicles={state.filteredVehicles}
            statusFilter={state.vehicleStatus}
            searchTerm={state.vehicleQuery}
            onSearch={actions.filterVehicles}
            onFilterStatus={actions.filterVehicleStatus}
            onSelectVehicle={(vehicle) => setDetailVehicleId(vehicle.id)}
            fleetInsights={fleet}
          />
        </motion.section>
      </div>

      <VehicleDetailModal
        open={!!detailVehicle}
        vehicle={detailVehicle}
        onClose={() => setDetailVehicleId(null)}
      />
    </div>
  );
}
