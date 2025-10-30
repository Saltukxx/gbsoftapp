// web/src/components/UnifiedMapView.jsx
// Unified map component combining AI routes, road segments, and vehicle tracking

import { Fragment, useState, useEffect, useMemo, useCallback } from 'react';
import { GoogleMap, Polyline, OverlayView, useJsApiLoader } from '@react-google-maps/api';
import { useVehicleTracking } from '../hooks/useVehicleTracking';
import VehicleMarker from './VehicleMarker';

const MAP_CONTAINER_STYLE = { width: '100%', height: '100%' };
const GOOGLE_MAP_LIBRARIES = ['geometry'];
const DEFAULT_CENTER = { lat: 39.90585, lng: 41.26645 };
const GOOGLE_API_KEY = 'AIzaSyCOf86kQ3PfGAnJediR0V_cGI22mNbAirE';

const COLORS = {
  activeRoute: '#00FF8F',
  inactiveRoute: '#0d9488',
  completedRoute: '#6b7280',
  cleanSegment: '#00C853',
  dirtySegment: '#9E9E9E'
};

export default function UnifiedMapView({
  routes = [],
  summary,
  vehicles = [],
  segments = [],
  onVehicleClick,
  onRouteClick,
  showSegments = true,
  showVehicles = true
}) {
  const [map, setMap] = useState(null);
  const [activeRouteId, setActiveRouteId] = useState(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState(null);

  const { vehiclePositions, connected } = useVehicleTracking();

  const { isLoaded, loadError } = useJsApiLoader({
    id: 'ebbapp-unified-map',
    googleMapsApiKey: GOOGLE_API_KEY || '',
    libraries: GOOGLE_MAP_LIBRARIES
  });

  // Process routes to ensure valid coordinates
  const processedRoutes = useMemo(() => {
    return (routes || []).map((route) => {
      const sanitizedPath = Array.isArray(route.path)
        ? route.path.filter(point => {
            const lat = Number(point.lat);
            const lng = Number(point.lng);
            return Number.isFinite(lat) && Number.isFinite(lng);
          })
        : [];

      return {
        ...route,
        path: sanitizedPath
      };
    });
  }, [routes]);

  // Set initial active route
  useEffect(() => {
    if (processedRoutes.length && !activeRouteId) {
      setActiveRouteId(processedRoutes[0].id);
    }
  }, [processedRoutes, activeRouteId]);

  // Fit map bounds to routes
  useEffect(() => {
    if (!map || !isLoaded || !processedRoutes.length || !window.google?.maps) {
      return;
    }

    const bounds = new window.google.maps.LatLngBounds();
    processedRoutes.forEach((route) => {
      route.path.forEach((point) => {
        bounds.extend({ lat: point.lat, lng: point.lng });
      });
    });

    // Also include vehicle positions
    if (showVehicles) {
      vehiclePositions.forEach((position) => {
        bounds.extend({ lat: position.lat, lng: position.lng });
      });
    }

    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, 48);
    } else if (summary?.depot) {
      map.setCenter({ lat: summary.depot.lat, lng: summary.depot.lng });
      map.setZoom(13);
    }
  }, [map, isLoaded, processedRoutes, vehiclePositions, showVehicles, summary]);

  const handleVehicleClick = useCallback((vehicleId, position) => {
    setSelectedVehicleId(vehicleId);
    if (onVehicleClick) {
      onVehicleClick(vehicleId, position);
    }
  }, [onVehicleClick]);

  const handleRouteClick = useCallback((routeId) => {
    setActiveRouteId(routeId);
    if (onRouteClick) {
      onRouteClick(routeId);
    }
  }, [onRouteClick]);

  // Render route polylines
  const renderRoutes = () => {
    return processedRoutes.map((route) => {
      const isActive = route.id === activeRouteId;
      
      // Check if there's a vehicle assigned to this route
      let vehicleOnRoute = null;
      vehiclePositions.forEach((pos) => {
        if (pos.routeId === route.id) {
          vehicleOnRoute = pos;
        }
      });

      const hasVehicle = Boolean(vehicleOnRoute);
      const strokeColor = hasVehicle
        ? COLORS.activeRoute
        : isActive
          ? COLORS.inactiveRoute
          : COLORS.completedRoute;

      if (!route.path.length) {
        return null;
      }

      return (
        <Fragment key={route.id}>
          {/* Background polyline for inactive routes */}
          {!isActive && (
            <Polyline
              path={route.path}
              options={{
                strokeColor,
                strokeOpacity: 0.3,
                strokeWeight: 3,
                geodesic: true,
                zIndex: hasVehicle ? 10 : 1,
                clickable: true
              }}
              onClick={() => handleRouteClick(route.id)}
            />
          )}

          {/* Highlighted active route */}
          {isActive && (
            <>
              <Polyline
                path={route.path}
                options={{
                  strokeColor: COLORS.activeRoute,
                  strokeOpacity: 0.26,
                  strokeWeight: 12,
                  geodesic: true,
                  zIndex: 20
                }}
              />
              <Polyline
                path={route.path}
                options={{
                  strokeColor: COLORS.activeRoute,
                  strokeOpacity: 0.94,
                  strokeWeight: 6,
                  geodesic: true,
                  zIndex: 21
                }}
              />
            </>
          )}
        </Fragment>
      );
    });
  };

  // Render road segments
  const renderSegments = () => {
    if (!showSegments || !segments.length || !window.google?.maps) {
      return null;
    }

    return segments.map((segment) => {
      if (!segment.encoded) {
        return null;
      }

      try {
        const path = window.google.maps.geometry.encoding.decodePath(segment.encoded);
        const strokeColor = segment.status === 'clean' 
          ? COLORS.cleanSegment 
          : COLORS.dirtySegment;

        return (
          <Polyline
            key={segment.id}
            path={path}
            options={{
              strokeColor,
              strokeOpacity: 0.6,
              strokeWeight: 4,
              geodesic: true,
              zIndex: 5
            }}
          />
        );
      } catch (error) {
        console.warn(`Failed to decode segment ${segment.id}:`, error);
        return null;
      }
    });
  };

  // Render stop markers for active route
  const renderStopMarkers = () => {
    if (!activeRouteId) {
      return null;
    }

    const activeRoute = processedRoutes.find(r => r.id === activeRouteId);
    if (!activeRoute || !activeRoute.stops) {
      return null;
    }

    return activeRoute.stops.map((stop) => {
      const isDeferred = Boolean(stop.deferred);
      const content = (
        <div style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: isDeferred ? '#facc15' : '#34d399',
          border: isDeferred ? '3px solid #d97706' : '2px solid #065f46',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 11,
          fontWeight: 700,
          color: isDeferred ? '#92400e' : '#022c22',
          boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
        }}>
          {stop.sequence}
        </div>
      );

      return (
        <OverlayView
          key={`stop-${activeRoute.id}-${stop.id}`}
          position={{ lat: stop.lat, lng: stop.lng }}
          mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
        >
          {content}
        </OverlayView>
      );
    });
  };

  // Render vehicle markers
  const renderVehicles = () => {
    if (!showVehicles) {
      return null;
    }

    const markers = [];
    vehiclePositions.forEach((position, vehicleId) => {
      const vehicle = vehicles.find(v => String(v.id) === String(vehicleId));
      const isSelected = selectedVehicleId === vehicleId;

      markers.push(
        <VehicleMarker
          key={`vehicle-${vehicleId}`}
          position={position}
          vehicle={vehicle}
          heading={position.heading}
          cleaning={position.cleaning}
          active={isSelected}
          onClick={() => handleVehicleClick(vehicleId, position)}
        />
      );
    });

    return markers;
  };

  if (loadError) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-red-400">
        Harita yüklenemedi: {loadError.message}
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-900/50 text-sm text-slate-400">
        <div className="text-center">
          <svg className="mx-auto mb-2 h-8 w-8 animate-spin text-slate-400" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          Harita yükleniyor...
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      {/* No routes message */}
      {!processedRoutes.length && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm">
          <div className="text-center px-6">
            <svg className="mx-auto mb-4 h-16 w-16 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
            <h3 className="text-lg font-semibold text-white mb-2">Henüz rota oluşturulmamış</h3>
            <p className="text-sm text-slate-400">
              Yukarıdaki kontrolleri kullanarak rota optimizasyonu yapın
            </p>
          </div>
        </div>
      )}

      <GoogleMap
        mapContainerStyle={MAP_CONTAINER_STYLE}
        center={summary?.depot || DEFAULT_CENTER}
        zoom={13}
        onLoad={setMap}
        onUnmount={() => setMap(null)}
        options={{
          mapId: 'ebbapp-unified-map',
          disableDefaultUI: false,
          zoomControl: true,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true
        }}
      >
        {renderSegments()}
        {renderRoutes()}
        {renderStopMarkers()}
        {renderVehicles()}
      </GoogleMap>

      {/* Connection status indicator */}
      {showVehicles && (
        <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg border border-white/10 bg-slate-900/90 px-3 py-2 text-xs backdrop-blur-sm">
          <div className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-red-400'}`} />
          <span className="text-slate-300">
            {connected ? 'Canlı Takip Aktif' : 'Bağlantı Kesildi'}
          </span>
        </div>
      )}

      {/* Vehicle count indicator */}
      {showVehicles && vehiclePositions.size > 0 && (
        <div className="absolute bottom-4 right-4 rounded-lg border border-white/10 bg-slate-900/90 px-3 py-2 text-xs backdrop-blur-sm">
          <span className="text-slate-300">
            {vehiclePositions.size} araç takip ediliyor
          </span>
        </div>
      )}
    </div>
  );
}

