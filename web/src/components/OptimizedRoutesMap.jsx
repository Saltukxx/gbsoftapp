import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleMap, Polyline, OverlayView, useJsApiLoader } from '@react-google-maps/api';

const MAP_CONTAINER_STYLE = { width: '100%', height: '100%' };
const GOOGLE_MAP_LIBRARIES = ['geometry'];
const DEFAULT_CENTER = { lat: 39.90585, lng: 41.26645 };
const ACTIVE_COLOR = '#00FF8F';
const INACTIVE_COLOR = '#00C853';
const BACKLOG_COLOR = '#facc15';
const STATUS_COPY = {
  active: 'Aktif',
  available: 'Hazır',
  rest: 'Dinleniyor',
  maintenance: 'Bakımda',
  out_of_service: 'Servis Dışı',
  cleaning: 'Temizlikte'
};

function formatDistance(distanceKm) {
  if (distanceKm == null) return '0 km';
  return `${Number(distanceKm).toFixed(1)} km`;
}

function formatDuration(totalMinutes = 0) {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours <= 0) {
    return `${remaining} dk`;
  }
  return `${hours} sa ${remaining.toString().padStart(2, '0')} dk`;
}

function normalizeStatusLabel(vehicle) {
  if (!vehicle) return 'Bilinmiyor';
  const statusKey = (vehicle.status || '').toLowerCase();
  if (vehicle.aiInsights?.statusLabel) {
    return vehicle.aiInsights.statusLabel;
  }
  return STATUS_COPY[statusKey] || vehicle.status || 'Bilinmiyor';
}

const listCardStyle = 'w-full rounded-2xl border px-4 py-3 text-left transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

function buildPathSignature(points = []) {
  if (!Array.isArray(points) || !points.length) {
    return '';
  }
  return points
    .map((point) => {
      const lat = Number(point.lat);
      const lng = Number(point.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return 'invalid';
      }
      return `${lat.toFixed(6)},${lng.toFixed(6)}`;
    })
    .join('|');
}

export default function OptimizedRoutesMap({ routes = [], summary, vehicles = [], onAssignVehicle }) {
  const apiKey = 'AIzaSyCOf86kQ3PfGAnJediR0V_cGI22mNbAirE';
  const [map, setMap] = useState(null);
  const [activeRouteId, setActiveRouteId] = useState(null);
  const [pendingAssignments, setPendingAssignments] = useState({});
  const [routeGeometryCache, setRouteGeometryCache] = useState({});
  const directionsPendingRef = useRef(new Set());

  const { isLoaded, loadError } = useJsApiLoader({
    id: 'ebbapp-optimized-routes-map',
    googleMapsApiKey: apiKey || '',
    libraries: GOOGLE_MAP_LIBRARIES
  });

  const processedRoutes = useMemo(() => {
    return (routes || []).map((route) => {
      const backlogIds = Array.isArray(route.backlogStopIds)
        ? route.backlogStopIds.map((id) => String(id))
        : Array.isArray(route.backlogStops)
          ? route.backlogStops.map((stop) => String(stop.id))
          : [];
      const backlogStopIdsSet = new Set(backlogIds);
      const stops = (route.stops || []).map((stop) => {
        const lat = Number(stop.lat);
        const lng = Number(stop.lng);
        return {
          ...stop,
          lat: Number.isFinite(lat) ? lat : stop.lat,
          lng: Number.isFinite(lng) ? lng : stop.lng,
          deferred: stop?.deferred ?? backlogStopIdsSet.has(String(stop.id))
        };
      });
      const sanitizedPath = Array.isArray(route.path)
        ? route.path.reduce((acc, point) => {
          const lat = Number(point.lat);
          const lng = Number(point.lng);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            return acc;
          }
          acc.push({ ...point, lat, lng });
          return acc;
        }, [])
        : [];
      const pathSignature = buildPathSignature(sanitizedPath);
      return {
        ...route,
        stops,
        backlogStopIdsSet,
        path: sanitizedPath,
        pathSignature
      };
    });
  }, [routes]);

  useEffect(() => {
    setRouteGeometryCache((prev) => {
      const next = {};
      processedRoutes.forEach((route) => {
        const cached = prev[route.id];
        if (cached && cached.signature === route.pathSignature) {
          next[route.id] = cached;
        }
      });
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (prevKeys.length === nextKeys.length) {
        let identical = true;
        for (let i = 0; i < nextKeys.length; i += 1) {
          const key = nextKeys[i];
          if (prev[key] !== next[key]) {
            identical = false;
            break;
          }
        }
        if (identical) {
          return prev;
        }
      }
      return next;
    });
  }, [processedRoutes]);

  const ensureRouteGeometry = useCallback((route) => {
    if (!route) {
      return;
    }
    const cached = routeGeometryCache[route.id];
    if (cached && cached.signature === route.pathSignature) {
      return;
    }
    const coords = route.path || [];
    if (!coords.length) {
      setRouteGeometryCache((prev) => {
        const existing = prev[route.id];
        if (existing && existing.signature === route.pathSignature) {
          return prev;
        }
        return {
          ...prev,
          [route.id]: {
            path: coords,
            signature: route.pathSignature
          }
        };
      });
      return;
    }

    if (!window.google?.maps?.DirectionsService) {
      setRouteGeometryCache((prev) => {
        const existing = prev[route.id];
        if (existing && existing.signature === route.pathSignature) {
          return prev;
        }
        return {
          ...prev,
          [route.id]: {
            path: coords,
            signature: route.pathSignature
          }
        };
      });
      return;
    }

    if (directionsPendingRef.current.has(route.id)) {
      return;
    }

    const origin = coords[0];
    const destination = coords[coords.length - 1];
    const waypoints = coords.slice(1, -1).slice(0, 23).map((point) => ({
      location: { lat: point.lat, lng: point.lng },
      stopover: true
    }));

    directionsPendingRef.current.add(route.id);
    const service = new window.google.maps.DirectionsService();

    service.route({
      origin: { lat: origin.lat, lng: origin.lng },
      destination: { lat: destination.lat, lng: destination.lng },
      waypoints,
      travelMode: window.google.maps.TravelMode.DRIVING,
      optimizeWaypoints: false
    }, (result, status) => {
      directionsPendingRef.current.delete(route.id);
      const statusOk = status === 'OK' || status === window.google?.maps?.DirectionsStatus?.OK;
      if (statusOk && result?.routes?.[0]?.overview_path?.length) {
        const pathPoints = result.routes[0].overview_path.map((latLng) => ({
          lat: latLng.lat(),
          lng: latLng.lng()
        }));
        setRouteGeometryCache((prev) => ({
          ...prev,
          [route.id]: {
            path: pathPoints,
            signature: route.pathSignature
          }
        }));
      } else {
        setRouteGeometryCache((prev) => {
          const existing = prev[route.id];
          if (existing && existing.signature === route.pathSignature) {
            return prev;
          }
          return {
            ...prev,
            [route.id]: {
              path: coords,
              signature: route.pathSignature
            }
          };
        });
      }
    });
  }, [routeGeometryCache]);

  const selectableVehicles = useMemo(() => {
    return (vehicles || []).map((vehicle) => {
      const statusKey = (vehicle.status || '').toLowerCase();
      const statusLabel = normalizeStatusLabel(vehicle);
      const typeLabel = vehicle.type || vehicle.category || 'Araç';
      const isAssignable = statusKey !== 'maintenance' && statusKey !== 'out_of_service';
      return {
        id: vehicle.id,
        plate: vehicle.plate,
        status: vehicle.status,
        statusLabel,
        type: typeLabel,
        isAssignable
      };
    }).sort((a, b) => `${a.plate}`.localeCompare(`${b.plate}`, 'tr'));
  }, [vehicles]);

  const vehicleOptionMap = useMemo(() => {
    const mapRef = new Map();
    selectableVehicles.forEach((option) => {
      mapRef.set(String(option.id), option);
    });
    return mapRef;
  }, [selectableVehicles]);

  const availableVehicleOptions = useMemo(() => selectableVehicles.filter((option) => option.isAssignable), [selectableVehicles]);

  useEffect(() => {
    if (!processedRoutes.length) {
      setActiveRouteId(null);
      return;
    }
    if (!activeRouteId || !processedRoutes.some((route) => route.id === activeRouteId)) {
      setActiveRouteId(processedRoutes[0].id);
    }
  }, [processedRoutes, activeRouteId]);

  useEffect(() => {
    if (!map || !isLoaded || !processedRoutes.length) {
      return;
    }
    const googleInstance = window.google?.maps;
    if (!googleInstance) {
      return;
    }
    const bounds = new googleInstance.LatLngBounds();
    processedRoutes.forEach((route) => {
      const cached = routeGeometryCache[route.id];
      const pathPoints = (cached?.path || route.path || []);
      pathPoints.forEach((point) => {
        bounds.extend({ lat: point.lat, lng: point.lng });
      });
    });
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, 48);
    } else if (summary?.depot) {
      map.setCenter({ lat: summary.depot.lat, lng: summary.depot.lng });
      map.setZoom(13);
    }
  }, [map, isLoaded, processedRoutes, summary, routeGeometryCache]);

  useEffect(() => {
    if (!map || !isLoaded || !activeRouteId) {
      return;
    }
    const googleInstance = window.google?.maps;
    if (!googleInstance) {
      return;
    }
    const activeRoute = processedRoutes.find((route) => route.id === activeRouteId);
    const cached = routeGeometryCache[activeRouteId];
    const activePath = cached?.path || activeRoute?.path;
    if (!activePath?.length) {
      return;
    }
    const focusBounds = new googleInstance.LatLngBounds();
    activePath.forEach((point) => focusBounds.extend({ lat: point.lat, lng: point.lng }));
    if (!focusBounds.isEmpty()) {
      map.fitBounds(focusBounds, 64);
    }
  }, [activeRouteId, isLoaded, map, processedRoutes, routeGeometryCache]);

  useEffect(() => {
    if (!activeRouteId) {
      return;
    }
    const activeRoute = processedRoutes.find((route) => route.id === activeRouteId);
    if (activeRoute) {
      ensureRouteGeometry(activeRoute);
    }
  }, [activeRouteId, ensureRouteGeometry, processedRoutes]);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }
    processedRoutes.forEach((route) => {
      ensureRouteGeometry(route);
    });
  }, [ensureRouteGeometry, isLoaded, processedRoutes]);

  const totalDistanceText = summary ? formatDistance(summary.totalDistanceKm) : null;
  const totalDurationText = summary ? formatDuration(summary.totalDurationMinutes) : null;
  const assignedVehicleCount = summary?.vehicleAssignments?.filter((entry) => entry.vehicle).length || 0;
  const waitingRouteCount = summary?.unassignedRoutes || 0;
  const backlogStopCount = summary?.deferredStops ?? 0;
  const routesOverLimit = summary?.routesExceedingDistance ?? 0;
  const strategyLabel = summary?.parameters?.strategy || 'balanced';

  const renderMarkers = () => {
    if (!isLoaded || !window.google?.maps) {
      return null;
    }

    const markers = [];

    processedRoutes.forEach((route, routeIndex) => {
      const startPoint = route.path?.[0];
      if (!startPoint) {
        return;
      }

      const isActive = route.id === activeRouteId;
      const startContent = (
        <div style={{
          background: isActive ? 'linear-gradient(135deg, #22d3ee, #10b981)' : '#0f766e',
          color: '#ecfdf5',
          borderRadius: '9999px',
          padding: '4px 10px',
          fontWeight: 700,
          fontSize: '12px',
          boxShadow: '0 6px 18px rgba(16, 185, 129, 0.35)',
          border: '2px solid rgba(236, 253, 245, 0.6)'
        }}>{routeIndex + 1}</div>
      );

      markers.push(
        <OverlayView
          key={`${route.id}-start`}
          position={{ lat: startPoint.lat, lng: startPoint.lng }}
          mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
        >
          {startContent}
        </OverlayView>
      );

      (route.stops || []).forEach((stop) => {
        const isDeferred = Boolean(stop.deferred);
        const stopContent = (
          <div style={{
            width: isActive ? 20 : 16,
            height: isActive ? 20 : 16,
            borderRadius: '9999px',
            background: isDeferred ? '#facc15' : '#34d399',
            border: isDeferred ? '3px solid #d97706' : '2px solid #065f46',
            color: isDeferred ? '#92400e' : '#022c22',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '11px',
            fontWeight: 700,
            boxShadow: isActive ? '0 5px 14px rgba(14,165,233,0.25)' : '0 3px 10px rgba(15,118,110,0.2)'
          }}>{stop.sequence}</div>
        );

        markers.push(
          <OverlayView
            key={`${route.id}-${stop.id}`}
            position={{ lat: stop.lat, lng: stop.lng }}
            mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
          >
            {stopContent}
          </OverlayView>
        );
      });
    });

    return markers;
  };

  const handleAssignVehicle = useCallback(async (routeId, vehicleId) => {
    if (!onAssignVehicle) {
      return;
    }
    setPendingAssignments((prev) => ({ ...prev, [routeId]: true }));
    try {
      await onAssignVehicle(routeId, vehicleId);
    } finally {
      setPendingAssignments((prev) => {
        const next = { ...prev };
        delete next[routeId];
        return next;
      });
    }
  }, [onAssignVehicle]);

  if (!apiKey) {
    return (
      <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-6 text-slate-200">
        <header className="mb-3">
          <p className="text-[11px] uppercase tracking-[0.35em] text-slate-300/70">Temizlik Rota Optimizasyonu</p>
          <h2 className="mt-1 text-2xl font-display text-white">Harita için API anahtarı gerekli</h2>
        </header>
        <p className="text-sm text-slate-300/80">
          Optimizasyon sonuçları hazır, fakat haritayı görüntüleyebilmek için <code className="rounded bg-slate-800 px-1">VITE_GOOGLE_MAPS_API_KEY</code> değerini Vite ortam değişkenlerine ekleyin.
        </p>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="rounded-3xl border border-rose-400/30 bg-rose-950/40 p-6 text-rose-100">
        <h2 className="text-2xl font-display">Harita yüklenemedi</h2>
        <p className="mt-2 text-sm">Google Maps API yanıt vermedi veya anahtar geçersiz. Lütfen tekrar deneyin.</p>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-6 text-slate-200">
      <header className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.35em] text-slate-300/70">Temizlik Rota Optimizasyonu</p>
          <h2 className="mt-1 text-2xl font-display text-white">Optimizasyon Haritası</h2>
          <p className="text-sm text-slate-300/80">
            Araç kapasiteleri, öncelikli bölgeler ve mesafeler dikkate alınarak oluşturulan güzergahlar. Aktif rota yeşil ışıkla vurgulanır.
          </p>
        </div>
        {summary && (
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-right text-sm">
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-emerald-200/70">Toplam Mesafe</p>
              <p className="text-lg font-semibold text-emerald-100">{totalDistanceText}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-emerald-200/70">Tahmini Süre</p>
              <p className="text-lg font-semibold text-emerald-100">{totalDurationText}</p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-emerald-200/70">Görevde Araç</p>
              <p className="text-lg font-semibold text-emerald-100">{assignedVehicleCount}/{summary.vehicleCount}</p>
              <p className="text-[11px] tracking-[0.2em] text-emerald-200/60">Bekleyen rota: {waitingRouteCount}</p>
              <p className="text-[11px] tracking-[0.2em] text-emerald-200/60">Bekleyen durak: {backlogStopCount}</p>
              <p className="text-[11px] tracking-[0.2em] text-emerald-200/60">Strateji: {strategyLabel}</p>
              {routesOverLimit > 0 && (
                <p className="text-[11px] tracking-[0.2em] text-amber-200/80">Limit aşımı: {routesOverLimit}</p>
              )}
            </div>
          </div>
        )}
      </header>

      {!processedRoutes.length ? (
        <div className="rounded-2xl border border-dashed border-slate-700/60 bg-slate-900/40 p-8 text-center text-sm text-slate-300/70">
          Henüz optimize edilmiş rota bulunamadı. Sistem yeni temizlik talepleri geldiğinde güncellenecek.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="h-[420px] overflow-hidden rounded-2xl border border-white/5">
            {isLoaded ? (
              <GoogleMap
                options={{
                  disableDefaultUI: true,
                  styles: [
                    { elementType: 'geometry', stylers: [{ color: '#0b1f1a' }] },
                    { elementType: 'labels.text.stroke', stylers: [{ color: '#0b1f1a' }] },
                    { elementType: 'labels.text.fill', stylers: [{ color: '#A5D6A7' }] },
                    {
                      featureType: 'road',
                      elementType: 'geometry',
                      stylers: [{ color: '#0f2c22' }]
                    },
                    {
                      featureType: 'road.highway',
                      elementType: 'geometry',
                      stylers: [{ color: '#174a38' }]
                    },
                    {
                      featureType: 'water',
                      stylers: [{ color: '#031512' }]
                    }
                  ]
                }}
                mapContainerStyle={MAP_CONTAINER_STYLE}
                center={summary?.depot ? { lat: summary.depot.lat, lng: summary.depot.lng } : DEFAULT_CENTER}
                zoom={13}
                onLoad={(instance) => setMap(instance)}
                onUnmount={() => setMap(null)}
              >
                {processedRoutes.map((route) => {
                  const isActiveRoute = route.id === activeRouteId;
                  const isOverLimit = Boolean(route.distanceLimitExceeded);
                  const strokeColor = isOverLimit ? '#f97316' : isActiveRoute ? ACTIVE_COLOR : '#0d9488';
                  const cachedGeometry = routeGeometryCache[route.id];
                  const displayPath = (cachedGeometry?.path && cachedGeometry.path.length)
                    ? cachedGeometry.path
                    : route.path;

                  if (!displayPath.length) {
                    return null;
                  }

                  if (!isActiveRoute) {
                    return (
                      <Polyline
                        key={`${route.id}-line`}
                        path={displayPath.map((point) => ({ lat: point.lat, lng: point.lng }))}
                        options={{
                          strokeColor,
                          strokeOpacity: 0.16,
                          strokeWeight: 2,
                          geodesic: true,
                          zIndex: 1
                        }}
                      />
                    );
                  }

                  return (
                    <Fragment key={route.id}>
                      <Polyline
                        path={displayPath.map((point) => ({ lat: point.lat, lng: point.lng }))}
                        options={{
                          strokeColor: isOverLimit ? '#fb923c' : '#22d3ee',
                          strokeOpacity: 0.26,
                          strokeWeight: 11,
                          geodesic: true,
                          zIndex: 2
                        }}
                      />
                      <Polyline
                        path={displayPath.map((point) => ({ lat: point.lat, lng: point.lng }))}
                        options={{
                          strokeColor,
                          strokeOpacity: 0.94,
                          strokeWeight: 6,
                          geodesic: true,
                          zIndex: 4
                        }}
                      />
                    </Fragment>
                  );
                })}
                {renderMarkers()}
              </GoogleMap>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-300/70">Harita yükleniyor…</div>
            )}
          </div>

          <div className="space-y-3">
            {processedRoutes.map((route) => {
              const isActive = route.id === activeRouteId;
              const assignedVehicleId = route.assignedVehicle?.id != null ? String(route.assignedVehicle.id) : '';
              const isPending = Boolean(pendingAssignments[route.id]);
              const backlogCount = Array.isArray(route.backlogStops) ? route.backlogStops.length : 0;
              const backlogPreview = backlogCount ? route.backlogStops.slice(0, 3) : [];
              const backlogListText = backlogPreview
                .map((stop) => stop?.name || (stop?.sequence ? `#${stop.sequence}` : null))
                .filter(Boolean)
                .join(', ');
              const baseBadgeClass = isActive
                ? 'border-emerald-400/80 bg-emerald-500/15 text-emerald-50 shadow-[0_0_25px_rgba(16,185,129,0.25)]'
                : 'border-white/10 bg-slate-900/50 text-slate-100 hover:border-emerald-400/60 hover:bg-emerald-500/10';
              const badgeClass = route.distanceLimitExceeded
                ? `${baseBadgeClass} border-amber-400/60`
                : baseBadgeClass;
              const manualBadge = route.isManualAssignment ? (
                <span className="ml-2 inline-flex items-center rounded-full border border-emerald-400/60 bg-emerald-500/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.28em] text-emerald-200">
                  Manuel
                </span>
              ) : null;
              const warningBadge = route.distanceLimitExceeded ? (
                <span className="inline-flex items-center rounded-full border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[10px] uppercase tracking-[0.28em] text-amber-200">
                  +{route.overDistanceKm} km
                </span>
              ) : null;
              const backlogBadge = backlogCount > 0 ? (
                <span className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] uppercase tracking-[0.28em] text-amber-200">
                  {backlogCount} beklemede
                </span>
              ) : null;

              const selectOptions = (() => {
                const base = [...availableVehicleOptions];
                if (assignedVehicleId && !base.some((option) => String(option.id) === assignedVehicleId)) {
                  const existing = vehicleOptionMap.get(assignedVehicleId);
                  if (existing) {
                    base.unshift(existing);
                  }
                }
                return base;
              })();

              return (
                <div
                  key={route.id}
                  className={`${listCardStyle} ${badgeClass}`}
                  onMouseEnter={() => { setActiveRouteId(route.id); ensureRouteGeometry(route); }}
                  onFocus={() => { setActiveRouteId(route.id); ensureRouteGeometry(route); }}
                  onClick={() => { setActiveRouteId(route.id); ensureRouteGeometry(route); }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <p className="truncate text-xs uppercase tracking-[0.28em] text-slate-300/70">{route.vehicleLabel}</p>
                        {route.dispatchSequence != null && (
                          <span className="inline-flex items-center rounded-full border border-sky-400/40 bg-sky-500/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.28em] text-sky-200">
                            Sıra #{route.dispatchSequence}
                          </span>
                        )}
                        {manualBadge}
                        {warningBadge}
                        {backlogBadge}
                        {route.assignmentScore != null && (
                          <span className="inline-flex items-center rounded-full border border-emerald-400/60 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-100">
                            Skor {route.assignmentScore}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-emerald-200/80">
                        {route.assignedVehicle ? (route.assignedVehicle.type || route.assignedVehicle.category || 'Araç') : 'Araç ataması bekleniyor'}
                      </p>
                      <p className="mt-1 text-xs text-slate-300/70">
                        {route.estimatedStartTime ? `Başlangıç ${route.estimatedStartTime} • Bitiş ${route.estimatedCompletionTime}` : 'Zamanlama hesaplanıyor'}
                      </p>
                      <p className="mt-1 text-lg font-semibold text-white">{formatDistance(route.distanceKm)} • {formatDuration(route.durationMinutes)}</p>
                      <p className="mt-1 text-xs text-slate-300/80">
                        Aktif {route.stopCount}/{route.totalStops} durak • Öncelik: {route.prioritySummary.high} yüksek / {route.prioritySummary.medium} orta / {route.prioritySummary.low} düşük
                      </p>
                      {backlogCount > 0 && (
                        <p className="mt-1 text-xs text-amber-200/80">
                          Beklemede {backlogCount} durak{route.recommendedSplit ? ` • Önerilen: ${route.recommendedSplit} rota` : ''}{backlogListText ? ` — ${backlogListText}` : ''}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <label className="text-[11px] uppercase tracking-[0.25em] text-slate-300/70" htmlFor={`route-select-${route.id}`}>
                          Araç Ata
                        </label>
                        <select
                          id={`route-select-${route.id}`}
                          value={assignedVehicleId}
                          disabled={isPending}
                          onChange={(event) => {
                            const nextValue = event.target.value;
                            let numeric = null;
                            if (nextValue !== '') {
                              const candidate = Number(nextValue);
                              numeric = Number.isFinite(candidate) ? candidate : null;
                            }
                            setActiveRouteId(route.id);
                            void handleAssignVehicle(route.id, numeric);
                          }}
                          className="rounded-full border border-white/20 bg-slate-800/70 px-3 py-1 text-xs text-white focus:border-emerald-400 focus:outline-none"
                        >
                          <option value="">AI önerisi</option>
                          {selectOptions.map((option) => (
                            <option key={option.id} value={option.id} disabled={!option.isAssignable}>
                              {option.plate} • {option.statusLabel}
                            </option>
                          ))}
                        </select>
                        {isPending && (
                          <span className="text-[11px] uppercase tracking-[0.28em] text-emerald-200/70">Gönderiliyor…</span>
                        )}
                      </div>
                      {route.suggestedVehicles?.length ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-emerald-200/80">
                          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 uppercase tracking-[0.25em]">Önerilen</span>
                          {route.suggestedVehicles.map((suggestion) => (
                            <button
                              key={suggestion.id}
                              type="button"
                              disabled={isPending}
                              onClick={() => {
                                setActiveRouteId(route.id);
                                void handleAssignVehicle(route.id, suggestion.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-100 hover:border-emerald-300/60 hover:bg-emerald-400/20"
                            >
                              {suggestion.plate}
                              <span className="text-[10px] text-emerald-200/70">({suggestion.score})</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <span className="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-emerald-400/60 bg-emerald-500/20 text-sm font-semibold text-emerald-100">
                      {route.id.split('-').pop()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
