import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useAuth } from './useAuth.jsx';
import { useNotifications } from './useNotifications.jsx';

const DashboardContext = createContext(null);

const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002',
  timeout: 10000
});

const defaultOverview = {
  staffTotal: 0,
  staffAvailable: 0,
  staffAssigned: 0,
  activeShift: null,
  vehicleSummary: { total: 0, active: 0, maintenance: 0 },
  activityIndex: 0
};

function deriveOverview({ shifts, workers, vehicles }) {
  const staffTotal = workers.length;
  const staffAvailable = workers.filter((w) => w.status === 'available').length;
  const staffAssigned = workers.filter((w) => w.status === 'assigned').length;

  const activeShift = shifts.find((shift) => shift.currentInstance?.isActive) || null;
  const vehicleSummary = {
    total: vehicles.length,
    active: vehicles.filter((v) => (v.status || '').toLowerCase() === 'active').length,
    maintenance: vehicles.filter((v) => (v.status || '').toLowerCase() === 'maintenance').length
  };

  const activityIndex = staffAssigned + vehicleSummary.active * 1.5;

  return {
    staffTotal,
    staffAvailable,
    staffAssigned,
    activeShift,
    vehicleSummary,
    activityIndex
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

const VEHICLE_STATUS_TEXT = {
  active: 'Aktif',
  maintenance: 'Bakımda',
  rest: 'Dinleniyor',
  available: 'Hazır'
};

const VEHICLE_BASE_READINESS = {
  active: 92,
  available: 88,
  rest: 76,
  maintenance: 54
};

const RISK_LABEL = {
  low: 'düşük',
  medium: 'orta',
  high: 'yüksek'
};

const MAINTENANCE_KEYWORDS = ['bakım', 'arıza', 'onar', 'servis', 'tamir', 'problem', 'hasar'];

function generateVehicleInsights(vehicle) {
  const status = (vehicle.status || '').toLowerCase();
  const statusLabel = VEHICLE_STATUS_TEXT[status] || vehicle.status || 'Bilinmiyor';

  let readiness = VEHICLE_BASE_READINESS[status] ?? 70;
  const assignmentStatus = (vehicle.assignment?.status || '').toLowerCase();
  const noteText = (vehicle.notes || '').toLowerCase();
  const noteFlag = MAINTENANCE_KEYWORDS.some((keyword) => noteText.includes(keyword));

  if (!vehicle.lastTask) {
    readiness -= 6;
  }

  if (assignmentStatus.includes('delayed') || assignmentStatus.includes('gecik')) {
    readiness -= 18;
  } else if (assignmentStatus.includes('issue') || assignmentStatus.includes('fault') || assignmentStatus.includes('problem')) {
    readiness -= 12;
  } else if (assignmentStatus.includes('active') || assignmentStatus.includes('progress')) {
    readiness += 4;
  } else if (!assignmentStatus) {
    readiness -= 3;
  }

  if (noteFlag) {
    readiness -= 12;
  }

  const lat = Number(vehicle.lastKnownLatitude);
  const lng = Number(vehicle.lastKnownLongitude);
  const hasLocation = Number.isFinite(lat) && Number.isFinite(lng);
  if (!hasLocation) {
    readiness -= 5;
  }

  if (status === 'maintenance') {
    readiness = Math.min(readiness, 55);
  }

  readiness = clamp(Math.round(readiness), 25, 100);

  let riskLevel = 'low';
  if (readiness < 55 || status === 'maintenance') {
    riskLevel = 'high';
  } else if (readiness < 75 || noteFlag || assignmentStatus.includes('delayed')) {
    riskLevel = 'medium';
  }

  const summary = `${vehicle.plate || 'Araç'} ${statusLabel.toLowerCase()} modunda; hazır olma ${readiness}% ve risk ${RISK_LABEL[riskLevel]}.`;

  let confidence = 58;
  if (hasLocation) {
    confidence += 14;
  }
  if (vehicle.lastTask) {
    confidence += 10;
  }
  if (assignmentStatus) {
    confidence += 8;
  }
  if (noteFlag) {
    confidence -= 6;
  }
  confidence = clamp(Math.round(confidence), 45, 92);

  const recommendations = [];
  if (riskLevel === 'high') {
    recommendations.push('Yedek araç planını devreye alın ve bu aracın görev kapsamını gözden geçirin.');
  }
  if (status === 'maintenance') {
    recommendations.push('Servis ekibiyle tahmini çıkış saatini teyit edin ve vardiya planını güncelleyin.');
  }
  if (noteFlag) {
    recommendations.push('Notlarda belirtilen bakım ihtiyacını takip ederek kayıtları güncelleyin.');
  }
  if (!vehicle.assignment && readiness >= 70) {
    recommendations.push('Araç müsait; öncelikli görevlere dahil etmeyi değerlendirin.');
  }
  if (!recommendations.length) {
    recommendations.push('Mevcut planı sürdürün; düzenli durum güncellemesi yeterli.');
  }

  return {
    readinessScore: readiness,
    riskLevel,
    summary,
    confidence,
    statusLabel,
    signals: {
      assignmentStatus: assignmentStatus || null,
      hasLocation,
      noteFlag,
      lastTask: vehicle.lastTask || null
    },
    recommendations
  };
}

function deriveFleetInsights(vehicles = []) {
  if (!vehicles.length) {
    return {
      total: 0,
      statusCounts: { active: 0, maintenance: 0, rest: 0, available: 0, other: 0 },
      averageReadiness: 0,
      readyRate: 0,
      riskLevel: 'low',
      riskLabel: RISK_LABEL.low,
      aiSummary: 'Filo verisi bulunamadı.',
      recommendations: ['Araç verileri - yenileme sonrası görüntülenir.'],
      watchlist: [],
      cautionList: [],
      atRiskTotal: 0
    };
  }

  const statusCounts = { active: 0, maintenance: 0, rest: 0, available: 0, other: 0 };
  let readinessSum = 0;
  let readinessCount = 0;
  const readyVehicles = [];
  const atRisk = [];
  const caution = [];

  vehicles.forEach((vehicle) => {
    const status = (vehicle.status || '').toLowerCase();
    if (statusCounts[status] !== undefined) {
      statusCounts[status] += 1;
    } else {
      statusCounts.other += 1;
    }

    if (vehicle.aiInsights) {
      readinessSum += vehicle.aiInsights.readinessScore;
      readinessCount += 1;

      if (vehicle.aiInsights.readinessScore >= 75) {
        readyVehicles.push(vehicle);
      }

      if (vehicle.aiInsights.riskLevel === 'high') {
        atRisk.push(vehicle);
      } else if (vehicle.aiInsights.riskLevel === 'medium') {
        caution.push(vehicle);
      }
    }
  });

  const total = vehicles.length;
  const averageReadiness = readinessCount ? Math.round(readinessSum / readinessCount) : 0;
  const readyRate = total ? Math.round((readyVehicles.length / total) * 100) : 0;
  const riskRatio = total ? atRisk.length / total : 0;
  const maintenanceRatio = total ? statusCounts.maintenance / total : 0;

  let riskLevel = 'low';
  if (riskRatio >= 0.3 || (riskRatio >= 0.15 && maintenanceRatio > 0.2)) {
    riskLevel = 'high';
  } else if (riskRatio >= 0.12 || maintenanceRatio > 0.18) {
    riskLevel = 'medium';
  }

  const aiSummary = `AI filo değerlendirmesi: ${total} aracın ${statusCounts.active} tanesi sahada, ortalama hazır olma ${averageReadiness}% ve risk seviyesi ${RISK_LABEL[riskLevel]}.`;

  const recommendations = [];
  if (riskLevel !== 'low') {
    recommendations.push('Yüksek riskli veya bakımda olan araçlar için yedek rota ve ekip planlayın.');
  }
  if (maintenanceRatio > 0.2) {
    recommendations.push('Bakım süreçlerini hızlandırmak için servis önceliklerini yeniden değerlendirin.');
  }
  if (readyRate < 65) {
    recommendations.push('Hazır durumdaki araç oranını artırmak için müsait araçları planlanmış görevlere yönlendirin.');
  }
  if (!recommendations.length) {
    recommendations.push('Filo dengeli görünüyor; rutin kontrolleri sürdürün.');
  }

  const watchlist = atRisk
    .sort((a, b) => a.aiInsights.readinessScore - b.aiInsights.readinessScore)
    .slice(0, 4)
    .map((vehicle) => ({
      id: vehicle.id,
      plate: vehicle.plate,
      readinessScore: vehicle.aiInsights.readinessScore,
      summary: vehicle.aiInsights.summary,
      recommendation: vehicle.aiInsights.recommendations?.[0] || null,
      statusLabel: vehicle.aiInsights.statusLabel
    }));

  const cautionList = caution
    .sort((a, b) => a.aiInsights.readinessScore - b.aiInsights.readinessScore)
    .slice(0, 3)
    .map((vehicle) => ({
      id: vehicle.id,
      plate: vehicle.plate,
      readinessScore: vehicle.aiInsights.readinessScore,
      summary: vehicle.aiInsights.summary,
      recommendation: vehicle.aiInsights.recommendations?.[0] || null,
      statusLabel: vehicle.aiInsights.statusLabel
    }));

  return {
    total,
    statusCounts,
    averageReadiness,
    readyRate,
    riskLevel,
    riskLabel: RISK_LABEL[riskLevel],
    aiSummary,
    recommendations,
    watchlist,
    cautionList,
    atRiskTotal: atRisk.length
  };
}

export function DashboardProvider({ children }) {
  const { token, user } = useAuth();
  const [rawData, setRawData] = useState({
    shifts: [],
    workers: [],
    vehicles: [],
    vehicleIssues: [],
    regions: [],
    regionShiftConfigs: [],
    neighborhoodRatings: [],
    fleetInsights: deriveFleetInsights([]),
    optimizedRoutes: { routes: [], summary: null },
    reports: { latest: null, runs: [] }
  });
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedShiftId, setSelectedShiftId] = useState(null);
  const [workerQuery, setWorkerQuery] = useState('');
  const [vehicleQuery, setVehicleQuery] = useState('');
  const [vehicleStatus, setVehicleStatus] = useState('tum');
  const [routeSettings, setRouteSettings] = useState({
    vehicleCount: 4,
    maxStops: 12,
    maxDistanceKm: 14,
    strategy: 'balanced'
  });
  const routeSettingsRef = useRef(routeSettings);
  const [optimizingRoutes, setOptimizingRoutes] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const notificationTimers = useRef(new Map());
  const [persistentNotifications, setPersistentNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const buildRouteParamsFromSettings = useCallback((settings = {}) => {
    const params = {};
    const vehicleCount = Number(settings.vehicleCount);
    if (Number.isFinite(vehicleCount) && vehicleCount > 0) {
      params.vehicles = vehicleCount;
    }
    const maxStops = Number(settings.maxStops);
    if (Number.isFinite(maxStops) && maxStops > 0) {
      params.maxStops = maxStops;
    }
    const maxDistance = Number(settings.maxDistanceKm);
    if (Number.isFinite(maxDistance) && maxDistance > 0) {
      params.maxDistance = Number(maxDistance.toFixed(2));
    }
    const strategyValue = typeof settings.strategy === 'string' ? settings.strategy.trim() : '';
    if (strategyValue) {
      params.strategy = strategyValue;
    }
    return params;
  }, []);

  const syncRouteSettingsFromSummary = useCallback((summary) => {
    if (!summary?.parameters) {
      return;
    }
    const parameters = summary.parameters;
    setRouteSettings((prev) => {
      const candidate = {
        vehicleCount: Number.isFinite(Number(parameters.vehicleCount)) ? Number(parameters.vehicleCount) : prev.vehicleCount,
        maxStops: Number.isFinite(Number(parameters.maxStopsPerVehicle)) ? Number(parameters.maxStopsPerVehicle) : prev.maxStops,
        maxDistanceKm: parameters.maxDistanceKm != null ? Number(parameters.maxDistanceKm) : prev.maxDistanceKm,
        strategy: parameters.strategy || prev.strategy
      };

      const normalizedPrev = {
        vehicleCount: prev.vehicleCount,
        maxStops: prev.maxStops ?? null,
        maxDistanceKm: prev.maxDistanceKm ?? null,
        strategy: prev.strategy
      };
      const normalizedCandidate = {
        vehicleCount: candidate.vehicleCount,
        maxStops: candidate.maxStops ?? null,
        maxDistanceKm: candidate.maxDistanceKm ?? null,
        strategy: candidate.strategy
      };

      if (
        normalizedPrev.vehicleCount === normalizedCandidate.vehicleCount &&
        normalizedPrev.maxStops === normalizedCandidate.maxStops &&
        normalizedPrev.maxDistanceKm === normalizedCandidate.maxDistanceKm &&
        normalizedPrev.strategy === normalizedCandidate.strategy
      ) {
        return prev;
      }

      return normalizedCandidate;
    });
  }, []);

  const normalizeRouteSettings = useCallback((settings = {}) => {
    const base = routeSettingsRef.current || routeSettings;
    const merged = { ...base, ...settings };
    const normalized = {
      vehicleCount: Number.isFinite(Number(merged.vehicleCount)) && Number(merged.vehicleCount) > 0
        ? Number(merged.vehicleCount)
        : base.vehicleCount ?? 4,
      maxStops: merged.maxStops === null || merged.maxStops === ''
        ? null
        : (Number.isFinite(Number(merged.maxStops)) ? Number(merged.maxStops) : base.maxStops ?? null),
      maxDistanceKm: merged.maxDistanceKm === null || merged.maxDistanceKm === ''
        ? null
        : (Number.isFinite(Number(merged.maxDistanceKm)) ? Number(merged.maxDistanceKm) : base.maxDistanceKm ?? null),
      strategy: (merged.strategy || base.strategy || 'balanced')
    };
    return normalized;
  }, [routeSettings]);

  const dismissNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    const timer = notificationTimers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      notificationTimers.current.delete(id);
    }
  }, []);

  const pushNotification = useCallback((message, tone = 'info', options = {}) => {
    const id = crypto.randomUUID();
    const duration = typeof options.duration === 'number' ? options.duration : 4200;
    const payload = {
      id,
      message,
      tone,
      duration: duration > 0 ? duration : null
    };

    setNotifications((prev) => [...prev, payload]);

    if (payload.duration) {
      const timer = setTimeout(() => {
        dismissNotification(id);
      }, payload.duration);
      notificationTimers.current.set(id, timer);
    }

    return id;
  }, [dismissNotification]);

  useEffect(() => {
    routeSettingsRef.current = routeSettings;
  }, [routeSettings]);

  useEffect(() => () => {
    notificationTimers.current.forEach((timer) => clearTimeout(timer));
    notificationTimers.current.clear();
  }, []);

  const hydrateVehicles = useCallback((shifts, vehicles, vehicleIssues) => {
    const assignmentMap = new Map();
    shifts.forEach((shift) => {
      const instance = shift.currentInstance;
      if (!instance?.vehicles) return;
      instance.vehicles.forEach((vehicle) => {
        assignmentMap.set(vehicle.vehicleId, {
          shiftId: shift.id,
          shiftName: shift.name,
          status: vehicle.assignmentStatus || vehicle.status || 'scheduled'
        });
      });
    });

    const issuesByVehicle = new Map();
    (vehicleIssues || []).forEach((issue) => {
      if (!issuesByVehicle.has(issue.vehicleId)) {
        issuesByVehicle.set(issue.vehicleId, []);
      }
      issuesByVehicle.get(issue.vehicleId).push(issue);
    });

    return vehicles.map((vehicle) => {
      const enrichedVehicle = {
        ...vehicle,
        assignment: assignmentMap.get(vehicle.id) || null,
        issues: issuesByVehicle.get(vehicle.id) || []
      };

      return {
        ...enrichedVehicle,
        aiInsights: generateVehicleInsights(enrichedVehicle)
      };
    });
  }, []);

  const loadData = useCallback(async (opts = { silent: false }) => {
    if (!token) {
      setRawData({ shifts: [], workers: [], vehicles: [], vehicleIssues: [], fleetInsights: deriveFleetInsights([]), optimizedRoutes: { routes: [], summary: null } });
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      if (user?.role === 'supervisor') {
        const { data: vehicleIssues } = await API.get('/vehicle-issues');
        const issues = Array.isArray(vehicleIssues) ? vehicleIssues : [];
        setRawData((prev) => ({
          shifts: [],
          workers: [],
          vehicles: [],
          vehicleIssues: issues,
          regions: [],
          regionShiftConfigs: [],
          neighborhoodRatings: prev?.neighborhoodRatings ?? [],
          fleetInsights: deriveFleetInsights([]),
          optimizedRoutes: prev?.optimizedRoutes ?? { routes: [], summary: null },
          reports: prev?.reports ?? { latest: null, runs: [] }
        }));
        setLastUpdated(new Date());
        if (!opts.silent) {
          pushNotification('Arıza kayıtları yenilendi.', 'success');
        }
        setSelectedShiftId(null);
        return;
      }

      const [
        { data: shiftResponse },
        { data: workers },
        { data: vehicles },
        { data: vehicleIssues },
        { data: regions },
        { data: regionConfigs },
        { data: optimizedRoutes },
        latestReportPayload,
        reportRunsPayload
      ] = await Promise.all([
        API.get('/shifts', { params: { date: selectedDate } }),
        API.get('/workers'),
        API.get('/vehicles'),
        API.get('/vehicle-issues'),
        API.get('/regions'),
        API.get('/region-shifts'),
        API.get('/routes/optimized', { params: buildRouteParamsFromSettings(routeSettingsRef.current) }),
        API.get('/reports/runs/latest').catch((error) => {
          if (error.response?.status === 404) {
            return { data: null };
          }
          throw error;
        }),
        API.get('/reports/runs', { params: { limit: 12 } }).catch((error) => {
          if (error.response?.status === 404) {
            return { data: { runs: [] } };
          }
          throw error;
        })
      ]);

      const shifts = Array.isArray(shiftResponse?.shifts) ? shiftResponse.shifts : [];
      const issues = Array.isArray(vehicleIssues) ? vehicleIssues : [];
      const enhancedVehicles = hydrateVehicles(shifts, vehicles ?? [], issues);
      const fleetInsights = deriveFleetInsights(enhancedVehicles);
      const optimizedRoutesPayload = optimizedRoutes && typeof optimizedRoutes === 'object'
        ? optimizedRoutes
        : { routes: [], summary: null };
      syncRouteSettingsFromSummary(optimizedRoutesPayload.summary);
      const latestReport = latestReportPayload?.data || null;
      const reportRuns = Array.isArray(reportRunsPayload?.data?.runs)
        ? reportRunsPayload.data.runs
        : [];

      setRawData((prev) => ({
        shifts,
        workers: workers ?? [],
        vehicles: enhancedVehicles,
        vehicleIssues: issues,
        regions: Array.isArray(regions) ? regions : [],
        regionShiftConfigs: Array.isArray(regionConfigs) ? regionConfigs : [],
        neighborhoodRatings: prev?.neighborhoodRatings ?? [],
        fleetInsights,
        optimizedRoutes: optimizedRoutesPayload,
        reports: {
          latest: latestReport,
          runs: reportRuns
        }
      }));

      setLastUpdated(new Date());
      if (!opts.silent) {
        pushNotification('Veriler başarıyla yenilendi.', 'success');
      }

      if (!selectedShiftId && shifts.length) {
        const active = shifts.find((shift) => shift.currentInstance?.isActive);
        setSelectedShiftId(active?.id ?? shifts[0].id);
      }
    } catch (error) {
      console.error(error);
      pushNotification(
        error.response?.data?.error || 'Veriler yüklenirken bir hata oluştu. Lütfen tekrar deneyin.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [buildRouteParamsFromSettings, hydrateVehicles, pushNotification, selectedDate, selectedShiftId, syncRouteSettingsFromSummary, token, user?.role]);

  useEffect(() => {
    if (token) {
      API.defaults.headers.common.Authorization = `Bearer ${token}`;
    } else {
      delete API.defaults.headers.common.Authorization;
    }

  }, [token]);

  useEffect(() => {
    loadData({ silent: true });
  }, [loadData]);

  useEffect(() => {
    const interval = setInterval(() => loadData({ silent: true }), 60000);
    return () => clearInterval(interval);
  }, [loadData]);

  const filteredWorkers = useMemo(() => {
    const term = workerQuery.trim().toLowerCase();
    if (!term) return rawData.workers;
    return rawData.workers.filter((worker) => [
      worker.name,
      worker.position,
      worker.email,
      worker.skills?.join(' ')
    ].some((value) => value && value.toLowerCase().includes(term)));
  }, [rawData.workers, workerQuery]);

  const filteredVehicles = useMemo(() => {
    const term = vehicleQuery.trim().toLowerCase();
    return rawData.vehicles.filter((vehicle) => {
      const statusMatch = vehicleStatus === 'tum' || (vehicle.status || '').toLowerCase() === vehicleStatus;
      if (!statusMatch) return false;
      if (!term) return true;
      return [vehicle.plate, vehicle.lastTask, vehicle.assignment?.shiftName]
        .some((value) => value && value.toLowerCase().includes(term));
    });
  }, [rawData.vehicles, vehicleQuery, vehicleStatus]);

  const overview = useMemo(() => deriveOverview(rawData), [rawData]);

  const selectShift = useCallback((shiftId) => {
    setSelectedShiftId(shiftId);
  }, []);

  const activateShift = useCallback(async (shift) => {
    if (!shift) return;
    try {
      if (shift.currentInstance?.id) {
        await API.post(`/shift-instances/${shift.currentInstance.id}/activate`);
      } else {
        await API.post('/shift-instances', {
          shiftId: shift.id,
          shiftDate: selectedDate,
          status: 'planned',
          isActive: true,
          notes: 'Panel üzerinden aktifleştirildi'
        });
      }
      pushNotification(`${shift.name} vardiyası aktifleştirildi.`, 'success');
      loadData({ silent: true });
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Vardiya aktifleştirilemedi.',
        'error'
      );
    }
  }, [loadData, pushNotification, selectedDate]);

  const assignWorkersToShift = useCallback(async (shift, workerIds = []) => {
    if (!shift) return;
    try {
      let instanceId = shift.currentInstance?.id;

      if (!instanceId) {
        const { data: instance } = await API.post('/shift-instances', {
          shiftId: shift.id,
          shiftDate: selectedDate,
          status: 'planned',
          isActive: false,
          notes: 'Panel üzerinden oluşturuldu'
        });
        instanceId = instance?.id;
      }

      if (!instanceId) {
        throw new Error('Vardiya örneği oluşturulamadı.');
      }

      const assignments = workerIds.map((workerId) => ({ workerId }));
      await API.post(`/shift-instances/${instanceId}/workers`, { assignments });

      pushNotification(`${shift.name} vardiyası için personel güncellendi.`, 'success');
      await loadData({ silent: true });
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Personel güncellenemedi.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification, selectedDate]);

  const assignVehicleToOptimizedRoute = useCallback(async (routeId, vehicleId) => {
    if (!routeId) return null;
    try {
      const payload = { routeId };
      if (vehicleId !== null && vehicleId !== undefined && vehicleId !== '') {
        const numericVehicleId = Number(vehicleId);
        if (!Number.isFinite(numericVehicleId)) {
          throw new Error('Geçersiz araç seçimi.');
        }
        payload.vehicleId = numericVehicleId;
      }

      const currentSettings = routeSettingsRef.current || {};
      const routeParams = buildRouteParamsFromSettings(currentSettings);
      Object.assign(payload, routeParams);
      payload.settings = {
        vehicleCount: currentSettings.vehicleCount ?? null,
        maxStops: currentSettings.maxStops ?? null,
        maxDistance: currentSettings.maxDistanceKm ?? null,
        strategy: currentSettings.strategy || null
      };

      const { data } = await API.post('/routes/assignments', payload);
      const result = data && typeof data === 'object' ? data : { routes: [], summary: null };
      setRawData((prev) => ({
        ...prev,
        optimizedRoutes: result
      }));
      syncRouteSettingsFromSummary(result.summary);
      if (vehicleId === null || vehicleId === undefined || vehicleId === '') {
        pushNotification('Rota için araç ataması kaldırıldı.', 'success');
      } else {
        pushNotification('Araç rota ile eşleştirildi.', 'success');
      }
      return result;
    } catch (error) {
      pushNotification(error.response?.data?.error || error.message || 'Araç ataması gerçekleştirilemedi.', 'error');
      throw error;
    }
  }, [buildRouteParamsFromSettings, pushNotification, syncRouteSettingsFromSummary]);

  const optimizeRoutes = useCallback(async (overrides = {}) => {
    const nextSettings = normalizeRouteSettings(overrides);
    setRouteSettings(nextSettings);
    setOptimizingRoutes(true);
    try {
      const { data } = await API.get('/routes/optimized', { params: buildRouteParamsFromSettings(nextSettings) });
      setRawData((prev) => ({
        ...prev,
        optimizedRoutes: data
      }));
      syncRouteSettingsFromSummary(data.summary);
      pushNotification('Temizlik rotaları yeniden hesaplandı.', 'success');
      return data;
    } catch (error) {
      pushNotification(error.response?.data?.error || 'Rotalar yeniden hesaplanamadı.', 'error');
      throw error;
    } finally {
      setOptimizingRoutes(false);
    }
  }, [buildRouteParamsFromSettings, normalizeRouteSettings, pushNotification, syncRouteSettingsFromSummary]);

  const changeDate = useCallback((date) => {
    setSelectedDate(date);
    loadData({ silent: true });
  }, [loadData]);

  const createWorker = useCallback(async (payload) => {
    try {
      const { data } = await API.post('/workers', payload);
      pushNotification('Yeni personel kaydı oluşturuldu.', 'success');
      await loadData({ silent: true });
      return data;
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Personel kaydı oluşturulurken hata oluştu.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const createRegion = useCallback(async (payload) => {
    try {
      const { data } = await API.post('/regions', payload);
      pushNotification('Bölge oluşturuldu.', 'success');
      await loadData({ silent: true });
      return data;
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Bölge oluşturulamadı.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const updateRegion = useCallback(async (id, payload) => {
    try {
      const { data } = await API.put(`/regions/${id}`, payload);
      pushNotification('Bölge güncellendi.', 'success');
      await loadData({ silent: true });
      return data;
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Bölge güncellenemedi.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const deleteRegion = useCallback(async (id) => {
    try {
      await API.delete(`/regions/${id}`);
      pushNotification('Bölge silindi.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Bölge silinemedi.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const createRegionShift = useCallback(async (payload) => {
    try {
      const normalized = {
        ...payload,
        requirements: (payload.requirements || []).map((req) => ({
          role: req.role,
          requiredCount: Number(req.requiredCount) || 1,
          notes: req.notes || null
        }))
      };
      const { data } = await API.post('/region-shifts', normalized);
      pushNotification('Vardiya yapılandırması oluşturuldu.', 'success');
      await loadData({ silent: true });
      return data;
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Vardiya yapılandırması oluşturulamadı.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const updateRegionShift = useCallback(async (id, payload) => {
    try {
      const normalized = {
        ...payload,
        requirements: (payload.requirements || []).map((req) => ({
          role: req.role,
          requiredCount: Number(req.requiredCount) || 1,
          notes: req.notes || null
        }))
      };
      const { data } = await API.put(`/region-shifts/${id}`, normalized);
      pushNotification('Vardiya yapılandırması güncellendi.', 'success');
      await loadData({ silent: true });
      return data;
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Vardiya yapılandırması güncellenemedi.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const deleteRegionShift = useCallback(async (id) => {
    try {
      await API.delete(`/region-shifts/${id}`);
      pushNotification('Vardiya yapılandırması silindi.', 'success');
      await loadData({ silent: true });
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Vardiya yapılandırması silinemedi.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const createVehicleIssue = useCallback(async (payload) => {
    try {
      const { data } = await API.post('/vehicle-issues', payload);
      pushNotification('Araç arıza kaydı oluşturuldu.', 'success');
      await loadData({ silent: true });
      return data;
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Araç arıza kaydı oluşturulamadı.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const updateVehicleIssue = useCallback(async (id, payload) => {
    try {
      const { data } = await API.patch(`/vehicle-issues/${id}`, payload);
      pushNotification('Araç arıza kaydı güncellendi.', 'success');
      await loadData({ silent: true });
      return data;
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Araç arıza kaydı güncellenemedi.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const buildReportDownloadUrl = useCallback((id, type = 'pdf') => {
    const base = (API.defaults.baseURL || window.location.origin).replace(/\/$/, '');
    return `${base}/reports/runs/${id}/download?type=${type}`;
  }, []);

  const triggerOperationsReport = useCallback(async ({ startDate, endDate, recipients } = {}) => {
    try {
      const payload = {};
      if (startDate) payload.startDate = startDate;
      if (endDate) payload.endDate = endDate;
      if (Array.isArray(recipients) ? recipients.length : recipients) {
        payload.recipients = Array.isArray(recipients)
          ? recipients
          : recipients.split(',').map((value) => value.trim()).filter(Boolean);
      }

      const { data } = await API.post('/reports/runs', payload);
      pushNotification('Rapor oluşturma süreci başlatıldı.', 'success');
      await loadData({ silent: true });
      return data;
    } catch (error) {
      pushNotification(
        error.response?.data?.error || 'Rapor oluşturulamadı.',
        'error'
      );
      throw error;
    }
  }, [loadData, pushNotification]);

  const downloadReport = useCallback(({ id, type = 'pdf' }) => {
    if (!id) {
      return;
    }
    const url = buildReportDownloadUrl(id, type);
    window.open(url, '_blank', 'noopener');
  }, [buildReportDownloadUrl]);

  // Notification actions
  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    
    try {
      const { data } = await API.get('/notifications');
      setPersistentNotifications(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to fetch notifications', error);
    }
  }, [token]);

  const fetchUnreadCount = useCallback(async () => {
    if (!token) return;
    
    try {
      const { data } = await API.get('/notifications/unread-count');
      setUnreadCount(data?.count || 0);
    } catch (error) {
      console.error('Failed to fetch unread count', error);
    }
  }, [token]);

  const markNotificationRead = useCallback(async (id) => {
    if (!token || !id) return;
    
    try {
      await API.put(`/notifications/${id}/read`);
      setPersistentNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: 1, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to mark notification as read', error);
    }
  }, [token]);

  const markAllNotificationsRead = useCallback(async () => {
    if (!token) return;
    
    try {
      await API.put('/notifications/mark-all-read');
      setPersistentNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: 1, readAt: new Date().toISOString() }))
      );
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all notifications as read', error);
    }
  }, [token]);

  // Handle real-time notifications via WebSocket
  const handleNewNotification = useCallback((notification) => {
    setPersistentNotifications((prev) => [notification, ...prev]);
    
    // Also show as toast notification
    pushNotification(
      notification.title || 'Yeni Bildirim',
      notification.type === 'voice_message' ? 'info' : 'success'
    );
  }, [pushNotification]);

  const { isConnected: wsConnected } = useNotifications({
    token,
    onNotification: handleNewNotification,
    onUnreadCountUpdate: setUnreadCount
  });

  // Fallback polling if WebSocket disconnected (fetch every 60 seconds)
  useEffect(() => {
    if (!token || !user || wsConnected) return;
    
    // Initial fetch
    fetchUnreadCount();
    
    // Poll every 60 seconds if WebSocket not connected
    const interval = setInterval(() => {
      fetchUnreadCount();
    }, 60000);
    
    return () => clearInterval(interval);
  }, [token, user, wsConnected, fetchUnreadCount]);

  // Initial notification and count fetch
  useEffect(() => {
    if (token && user) {
      fetchNotifications();
      fetchUnreadCount();
    }
  }, [token, user, fetchNotifications, fetchUnreadCount]);

  const contextValue = useMemo(() => ({
    state: {
      ...rawData,
      selectedDate,
      selectedShiftId,
      workerQuery,
      vehicleQuery,
      vehicleStatus,
      filteredWorkers,
      filteredVehicles,
      overview,
      loading,
      lastUpdated,
      notifications,
      routeSettings,
      optimizingRoutes,
      regions: rawData.regions,
      regionShiftConfigs: rawData.regionShiftConfigs,
      reports: rawData.reports,
      persistentNotifications,
      unreadCount
    },
    actions: {
      refresh: () => loadData({ silent: false }),
      changeDate,
      selectShift,
      activateShift,
      assignWorkersToShift,
      assignVehicleToRoute: assignVehicleToOptimizedRoute,
      optimizeRoutes,
      filterWorkers: setWorkerQuery,
      filterVehicles: setVehicleQuery,
      filterVehicleStatus: setVehicleStatus,
      createWorker,
      createVehicleIssue,
      updateVehicleIssue,
      createRegion,
      updateRegion,
      deleteRegion,
      createRegionShift,
      updateRegionShift,
      deleteRegionShift,
      dismissNotification,
      triggerOperationsReport,
      downloadReport,
      fetchNotifications,
      fetchUnreadCount,
      markNotificationRead,
      markAllNotificationsRead
    }
  }), [
    rawData,
    selectedDate,
    selectedShiftId,
    workerQuery,
    vehicleQuery,
    vehicleStatus,
    filteredWorkers,
    filteredVehicles,
    overview,
    loading,
    lastUpdated,
    notifications,
    rawData.regions,
    rawData.regionShiftConfigs,
    loadData,
    changeDate,
    selectShift,
    activateShift,
    assignWorkersToShift,
    createWorker,
    createVehicleIssue,
    updateVehicleIssue,
    createRegion,
    updateRegion,
    deleteRegion,
    createRegionShift,
    updateRegionShift,
    deleteRegionShift,
    assignVehicleToOptimizedRoute,
    optimizeRoutes,
    routeSettings,
    optimizingRoutes,
    dismissNotification,
    triggerOperationsReport,
    downloadReport,
    persistentNotifications,
    unreadCount,
    fetchNotifications,
    fetchUnreadCount,
    markNotificationRead,
    markAllNotificationsRead
  ]);

  return (
    <DashboardContext.Provider value={contextValue}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error('useDashboard must be used within DashboardProvider');
  }
  return ctx;
}
