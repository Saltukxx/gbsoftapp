const fs = require('fs');
const path = require('path');
const { buildDistanceMatrix, getFullRouteDirections } = require('./directionsCache');

const DATA_PATH = path.join(__dirname, '../database/cleaning_stops.json');
const PRIORITY_WEIGHTS = {
  high: 3,
  medium: 2,
  low: 1
};
const STATUS_LABELS = {
  active: 'Aktif',
  available: 'Hazır',
  rest: 'Dinleniyor',
  maintenance: 'Bakımda',
  out_of_service: 'Servis Dışı',
  cleaning: 'Temizlikte'
};
const STATUS_BASE_SCORE = {
  active: 42,
  cleaning: 45,
  available: 36,
  rest: 28,
  maintenance: -120,
  out_of_service: -140
};
const AVERAGE_SPEED_KMH = 18;
const MAX_CLUSTER_ITERATIONS = 6;
const MAX_SUGGESTIONS_PER_ROUTE = 5;
const DEFAULT_DISPATCH_START_MINUTES = 8 * 60;
const DISPATCH_BUFFER_MINUTES = 12;

let cachedDataset = null;
let cachedMtime = 0;

function readDataset() {
  try {
    const stats = fs.statSync(DATA_PATH);
    if (!cachedDataset || stats.mtimeMs !== cachedMtime) {
      const raw = fs.readFileSync(DATA_PATH, 'utf8');
      cachedDataset = JSON.parse(raw);
      cachedMtime = stats.mtimeMs;
    }
  } catch (error) {
    console.warn('[routeOptimization] Failed to read dataset, falling back to defaults:', error.message);
    cachedDataset = cachedDataset || { depot: null, stops: [] };
  }
  const depot = cachedDataset?.depot;
  const stops = Array.isArray(cachedDataset?.stops) ? cachedDataset.stops : [];
  if (!depot) {
    throw new Error('Cleaning depot metadata missing from dataset.');
  }
  return { depot, stops };
}

function toRad(degrees) {
  return (degrees * Math.PI) / 180;
}

function haversineDistance(a, b) {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));

  return R * c;
}

function formatMinutesToClock(totalMinutes) {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(minutes / 60) % 24;
  const rest = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function seedCentroids(stops, clusterCount, depot) {
  if (!stops.length) {
    return Array.from({ length: clusterCount }, () => ({ lat: depot.lat, lng: depot.lng }));
  }

  const sorted = [...stops].sort((a, b) => {
    const weightDiff = (PRIORITY_WEIGHTS[b.priority] || 1) - (PRIORITY_WEIGHTS[a.priority] || 1);
    if (weightDiff !== 0) return weightDiff;
    return (a.id || '').localeCompare(b.id || '');
  });

  return Array.from({ length: clusterCount }, (_, index) => {
    const stop = sorted[index % sorted.length];
    return { lat: stop.lat, lng: stop.lng };
  });
}

function clusterStops(stops, clusterCount, depot) {
  if (clusterCount <= 1 || stops.length <= clusterCount) {
    return stops.map((stop) => [stop]);
  }

  let centroids = seedCentroids(stops, clusterCount, depot);
  let assignments = new Array(stops.length).fill(0);

  for (let iteration = 0; iteration < MAX_CLUSTER_ITERATIONS; iteration += 1) {
    const clusters = Array.from({ length: clusterCount }, () => []);

    for (let idx = 0; idx < stops.length; idx += 1) {
      const stop = stops[idx];
      let bestCluster = 0;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (let clusterIdx = 0; clusterIdx < centroids.length; clusterIdx += 1) {
        const centroid = centroids[clusterIdx];
        const distance = haversineDistance(stop, centroid);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestCluster = clusterIdx;
        }
      }

      assignments[idx] = bestCluster;
      clusters[bestCluster].push(stop);
    }

    let stable = true;
    const nextCentroids = centroids.map((centroid, idx) => {
      const cluster = clusters[idx];
      if (!cluster.length) {
        stable = false;
        return { lat: centroid.lat, lng: centroid.lng };
      }
      const avgLat = cluster.reduce((sum, stop) => sum + stop.lat, 0) / cluster.length;
      const avgLng = cluster.reduce((sum, stop) => sum + stop.lng, 0) / cluster.length;
      if (Math.abs(avgLat - centroid.lat) > 0.0005 || Math.abs(avgLng - centroid.lng) > 0.0005) {
        stable = false;
      }
      return { lat: avgLat, lng: avgLng };
    });

    centroids = nextCentroids;
    if (stable) break;
  }

  const finalClusters = Array.from({ length: clusterCount }, () => []);
  assignments.forEach((clusterIdx, stopIdx) => {
    finalClusters[clusterIdx].push(stops[stopIdx]);
  });

  const nonEmpty = finalClusters.filter((cluster) => cluster.length > 0);
  return nonEmpty.length ? nonEmpty : [stops];
}

function enforceMaxStops(clusters, maxStopsPerVehicle) {
  if (!maxStopsPerVehicle || maxStopsPerVehicle <= 0) {
    return clusters;
  }
  const result = [];
  clusters.forEach((cluster) => {
    if (cluster.length <= maxStopsPerVehicle) {
      result.push(cluster);
      return;
    }
    for (let idx = 0; idx < cluster.length; idx += maxStopsPerVehicle) {
      result.push(cluster.slice(idx, idx + maxStopsPerVehicle));
    }
  });
  return result;
}

function nearestNeighbourRoute(stops, depot, distanceMatrix) {
  if (!stops.length) {
    return [depot, depot];
  }

  // If no distance matrix provided, fall back to haversine
  if (!distanceMatrix) {
    return nearestNeighbourRouteFallback(stops, depot);
  }

  const allPoints = [depot, ...stops];
  const remaining = [...stops];
  const ordered = [];
  let currentIndex = 0; // depot is index 0

  while (remaining.length) {
    let bestIndex = -1;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let idx = 0; idx < remaining.length; idx += 1) {
      const stop = remaining[idx];
      const stopIndex = allPoints.findIndex(p => p.id === stop.id);
      
      const distanceInfo = distanceMatrix[currentIndex][stopIndex];
      const distance = distanceInfo?.distanceKm ?? haversineDistance(allPoints[currentIndex], stop);
      
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = idx;
      }
    }

    const next = remaining.splice(bestIndex, 1)[0];
    ordered.push(next);
    currentIndex = allPoints.findIndex(p => p.id === next.id);
  }

  return [depot, ...ordered, depot];
}

function nearestNeighbourRouteFallback(stops, depot) {
  const remaining = [...stops];
  const ordered = [];
  let current = depot;

  while (remaining.length) {
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let idx = 0; idx < remaining.length; idx += 1) {
      const distance = haversineDistance(current, remaining[idx]);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = idx;
      }
    }

    const next = remaining.splice(bestIndex, 1)[0];
    ordered.push(next);
    current = next;
  }

  return [depot, ...ordered, depot];
}

function accumulateMetrics(path, distanceMatrix, allPoints) {
  let totalDistance = 0;
  let totalDuration = 0;
  const legDistances = [];
  const priorityCounts = { high: 0, medium: 0, low: 0 };

  for (let idx = 0; idx < path.length - 1; idx += 1) {
    let legDistance = 0;
    let legDuration = 0;

    if (distanceMatrix && allPoints) {
      const currentIdx = allPoints.findIndex(p => p.id === path[idx].id);
      const nextIdx = allPoints.findIndex(p => p.id === path[idx + 1].id);
      
      if (currentIdx !== -1 && nextIdx !== -1 && distanceMatrix[currentIdx]?.[nextIdx]) {
        const distInfo = distanceMatrix[currentIdx][nextIdx];
        legDistance = distInfo.distanceKm;
        legDuration = distInfo.durationMinutes || Math.round((legDistance / AVERAGE_SPEED_KMH) * 60);
      } else {
        legDistance = haversineDistance(path[idx], path[idx + 1]);
        legDuration = Math.round((legDistance / AVERAGE_SPEED_KMH) * 60);
      }
    } else {
      legDistance = haversineDistance(path[idx], path[idx + 1]);
      legDuration = Math.round((legDistance / AVERAGE_SPEED_KMH) * 60);
    }

    totalDistance += legDistance;
    totalDuration += legDuration;
    legDistances.push(legDistance);
  }

  path.forEach((point) => {
    if (point.type === 'stop' && point.priority && priorityCounts[point.priority] !== undefined) {
      priorityCounts[point.priority] += 1;
    }
  });

  const averageLegDistanceKm = legDistances.length ? totalDistance / legDistances.length : 0;

  return {
    distanceKm: Number(totalDistance.toFixed(2)),
    durationMinutes: Math.round(totalDuration),
    priorityCounts,
    legDistances: legDistances.map((value) => Number(value.toFixed(3))),
    averageLegDistanceKm: Number(averageLegDistanceKm.toFixed(3))
  };
}

function normalizeWaypoint(point, typeOverride) {
  const effectiveType = typeOverride || point.type || (point.priority === 'depot' ? 'depot' : 'stop');
  return {
    id: point.id,
    name: point.name,
    lat: point.lat,
    lng: point.lng,
    type: effectiveType,
    priority: effectiveType === 'stop' && point.priority && PRIORITY_WEIGHTS[point.priority] ? point.priority : null,
    window: point.window || null
  };
}

function computeRouteStats(cluster, path, depot) {
  const stopCount = cluster.length;
  const priorityWeight = cluster.reduce((sum, stop) => sum + (PRIORITY_WEIGHTS[stop.priority] || 1), 0);
  const highPriorityStops = cluster.filter((stop) => stop.priority === 'high').length;
  const centroidLat = stopCount ? cluster.reduce((sum, stop) => sum + stop.lat, 0) / stopCount : depot.lat;
  const centroidLng = stopCount ? cluster.reduce((sum, stop) => sum + stop.lng, 0) / stopCount : depot.lng;
  const firstStop = path.find((point) => point.type === 'stop') || { lat: depot.lat, lng: depot.lng };

  return {
    stopCount,
    priorityWeight,
    highPriorityStops,
    centroid: { lat: centroidLat, lng: centroidLng },
    start: { lat: firstStop.lat, lng: firstStop.lng }
  };
}

function statusLabel(status) {
  const key = (status || '').toLowerCase();
  return STATUS_LABELS[key] || status || 'Araç';
}

function normalizeVehicle(vehicle) {
  if (!vehicle) {
    return null;
  }
  return {
    ...vehicle,
    status: vehicle.status || 'available',
    lastKnownLatitude: vehicle.lastKnownLatitude != null ? Number(vehicle.lastKnownLatitude) : null,
    lastKnownLongitude: vehicle.lastKnownLongitude != null ? Number(vehicle.lastKnownLongitude) : null
  };
}

function distancePenalty(vehicle, target) {
  if (!vehicle || vehicle.lastKnownLatitude == null || vehicle.lastKnownLongitude == null) {
    return 8;
  }
  const distance = haversineDistance(
    { lat: vehicle.lastKnownLatitude, lng: vehicle.lastKnownLongitude },
    target
  );
  return Math.min(distance * 1.8, 36);
}

function scoreVehicleForRoute(vehicle, route) {
  if (!vehicle) {
    return -Infinity;
  }
  const status = (vehicle.status || '').toLowerCase();
  if (status === 'maintenance' || status === 'out_of_service') {
    return -Infinity;
  }

  let score = STATUS_BASE_SCORE[status] ?? 24;
  const category = ((vehicle.category || vehicle.type || '') + '').toLowerCase();

  if (route.stats.highPriorityStops > 0 && /süpür|supur|temizlik|clean/.test(category)) {
    score += 12;
  }
  if (route.stats.stopCount >= 6 && /kamyon|truck|çöp|damper|çop/.test(category)) {
    score += 8;
  }
  if (route.stats.priorityWeight >= 12) {
    score += 6;
  }

  score -= distancePenalty(vehicle, route.stats.start);

  if (vehicle.notes && /arıza|ariza|bakım|bakim|fault|maintenance/i.test(vehicle.notes)) {
    score -= 8;
  }

  return score;
}

function formatVehicleForRoute(vehicle, score) {
  const position = (vehicle.lastKnownLatitude != null && vehicle.lastKnownLongitude != null)
    ? { lat: vehicle.lastKnownLatitude, lng: vehicle.lastKnownLongitude }
    : null;

  return {
    id: vehicle.id,
    plate: vehicle.plate,
    status: vehicle.status,
    statusLabel: statusLabel(vehicle.status),
    type: vehicle.type || null,
    category: vehicle.category || null,
    usageLocation: vehicle.usageLocation || null,
    lastKnownPosition: position,
    score: Number(score.toFixed(1))
  };
}

function buildSuggestionList(route, vehicles) {
  return vehicles
    .map((vehicle) => ({ vehicle, score: scoreVehicleForRoute(vehicle, route) }))
    .filter(({ score }) => score > -Infinity)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SUGGESTIONS_PER_ROUTE)
    .map(({ vehicle, score }) => formatVehicleForRoute(vehicle, score));
}

function normalizeOverrides(overrides) {
  if (!overrides) {
    return new Map();
  }
  if (overrides instanceof Map) {
    return new Map(overrides);
  }
  const map = new Map();
  Object.entries(overrides).forEach(([routeId, vehicleId]) => {
    if (routeId != null && vehicleId != null) {
      map.set(String(routeId), vehicleId);
    }
  });
  return map;
}

function planDispatchOrder(routes, strategy = 'balanced') {
  const normalizedStrategy = (strategy || 'balanced').toLowerCase();
  const sorted = [...routes].sort((a, b) => {
    if (a.assignedVehicle && !b.assignedVehicle) return -1;
    if (!a.assignedVehicle && b.assignedVehicle) return 1;

    if (normalizedStrategy === 'priority-first') {
      const priorityDiff = (b.stats.priorityWeight || 0) - (a.stats.priorityWeight || 0);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
    } else if (normalizedStrategy === 'shortest-first') {
      const durationDiff = (a.durationMinutes || 0) - (b.durationMinutes || 0);
      if (durationDiff !== 0) {
        return durationDiff;
      }
    }

    const highPriorityDiff = (b.stats.highPriorityStops || 0) - (a.stats.highPriorityStops || 0);
    if (highPriorityDiff !== 0) {
      return highPriorityDiff;
    }

    const durationDiff = (a.durationMinutes || 0) - (b.durationMinutes || 0);
    if (durationDiff !== 0) {
      return durationDiff;
    }

    return a.id.localeCompare(b.id);
  });

  let cursor = DEFAULT_DISPATCH_START_MINUTES;
  const plan = [];

  sorted.forEach((route, index) => {
    route.dispatchSequence = index + 1;
    route.estimatedStartMinutes = cursor;
    route.estimatedStartTime = formatMinutesToClock(cursor);
    cursor += route.durationMinutes;
    route.estimatedCompletionMinutes = cursor;
    route.estimatedCompletionTime = formatMinutesToClock(cursor);
    plan.push({
      routeId: route.id,
      sequence: route.dispatchSequence,
      vehicle: route.assignedVehicle,
      estimatedStartTime: route.estimatedStartTime,
      estimatedCompletionTime: route.estimatedCompletionTime,
      durationMinutes: route.durationMinutes
    });
    cursor += DISPATCH_BUFFER_MINUTES;
  });

  return plan;
}

function assignVehiclesToRoutes(routes, vehicles, overrides = new Map()) {
  if (!vehicles || !vehicles.length) {
    routes.forEach((route) => {
      route.vehicleLabel = route.fallbackLabel;
      route.assignedVehicle = null;
      route.assignmentScore = null;
      route.isManualAssignment = false;
      route.suggestedVehicles = [];
    });
    return { normalizedVehicles: [], availableVehicles: [], manualAssignments: 0 };
  }

  const normalizedVehicles = vehicles.map(normalizeVehicle).filter(Boolean);
  const suggestionPool = normalizedVehicles.filter((vehicle) => {
    const status = (vehicle.status || '').toLowerCase();
    return status !== 'maintenance' && status !== 'out_of_service';
  });

  if (!suggestionPool.length) {
    routes.forEach((route) => {
      route.vehicleLabel = route.fallbackLabel;
      route.assignedVehicle = null;
      route.assignmentScore = null;
      route.isManualAssignment = false;
      route.suggestedVehicles = [];
    });
    return { normalizedVehicles, availableVehicles: [], manualAssignments: 0 };
  }

  const overrideMap = normalizeOverrides(overrides);
  const manualAssignments = new Set();

  const availableVehicles = [...suggestionPool];
  const indexByVehicleId = new Map();
  availableVehicles.forEach((vehicle, index) => {
    indexByVehicleId.set(String(vehicle.id), index);
  });
  const usedVehicleFlags = new Array(availableVehicles.length).fill(false);

  const assignVehicle = (route, vehicle, score, isManual) => {
    const formatted = formatVehicleForRoute(vehicle, score);
    route.assignedVehicle = formatted;
    route.assignmentScore = formatted.score;
    route.vehicleLabel = `${formatted.plate}${formatted.statusLabel ? ` • ${formatted.statusLabel}` : ''}`;
    route.isManualAssignment = Boolean(isManual);
  };

  routes.forEach((route) => {
    const overrideVehicleId = overrideMap.get(route.id);
    if (overrideVehicleId == null) {
      route.isManualAssignment = false;
      return;
    }
    const index = indexByVehicleId.get(String(overrideVehicleId));
    if (index == null || usedVehicleFlags[index]) {
      route.isManualAssignment = false;
      return;
    }
    const vehicle = availableVehicles[index];
    const score = scoreVehicleForRoute(vehicle, route);
    if (score === -Infinity) {
      route.isManualAssignment = false;
      return;
    }
    usedVehicleFlags[index] = true;
    assignVehicle(route, vehicle, score, true);
    manualAssignments.add(route.id);
  });

  const sortedRoutes = routes
    .filter((route) => !route.assignedVehicle)
    .map((route) => route)
    .sort((a, b) => {
      const weightDiff = b.stats.priorityWeight - a.stats.priorityWeight;
      if (weightDiff !== 0) {
        return weightDiff;
      }
      return b.stats.stopCount - a.stats.stopCount;
    });

  sortedRoutes.forEach((route) => {
    let bestIndex = -1;
    let bestScore = -Infinity;

    availableVehicles.forEach((vehicle, index) => {
      if (usedVehicleFlags[index]) {
        return;
      }
      const score = scoreVehicleForRoute(vehicle, route);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    });

    if (bestIndex === -1) {
      route.vehicleLabel = route.fallbackLabel;
      route.assignedVehicle = null;
      route.assignmentScore = null;
      route.isManualAssignment = false;
      return;
    }

    usedVehicleFlags[bestIndex] = true;
    assignVehicle(route, availableVehicles[bestIndex], bestScore, false);
  });

  routes.forEach((route) => {
    if (!route.assignedVehicle) {
      route.vehicleLabel = route.fallbackLabel;
      route.assignmentScore = null;
      route.isManualAssignment = false;
    }
    route.suggestedVehicles = buildSuggestionList(route, suggestionPool);
  });

  return {
    normalizedVehicles,
    availableVehicles: suggestionPool,
    manualAssignments: manualAssignments.size
  };
}

async function optimizeRoutes({ vehicleCount, maxStopsPerVehicle, maxDistanceKm, strategy, vehicles, overrides } = {}) {
  const effectiveMaxDistanceKm = Number.isFinite(Number(maxDistanceKm)) ? Number(maxDistanceKm) : null;
  const strategyKey = typeof strategy === 'string' ? strategy.toLowerCase() : 'balanced';
  const routeStrategy = ['priority-first', 'shortest-first', 'balanced'].includes(strategyKey) ? strategyKey : 'balanced';

  const { depot, stops } = readDataset();
  const normalizedDepot = {
    id: depot.id,
    name: depot.name,
    lat: depot.lat,
    lng: depot.lng,
    type: 'depot'
  };

  if (!stops.length) {
    return {
      routes: [],
      summary: {
        depot: normalizedDepot,
        vehicleCount: 0,
        totalStops: 0,
        totalDistanceKm: 0,
        totalDurationMinutes: 0,
        priorityBreakdown: { high: 0, medium: 0, low: 0 },
        vehicleAssignments: [],
        unassignedRoutes: 0,
        manualAssignments: 0
      }
    };
  }

  const suppliedVehicles = Array.isArray(vehicles) ? vehicles : [];
  const availableVehicleCount = suppliedVehicles.filter((vehicle) => {
    const status = (vehicle.status || '').toLowerCase();
    return status !== 'maintenance' && status !== 'out_of_service';
  }).length;

  const requestedVehicleCount = Number.isFinite(Number(vehicleCount)) && Number(vehicleCount) > 0
    ? Math.floor(Number(vehicleCount))
    : (availableVehicleCount || 2);

  const clusterCount = Math.max(1, Math.min(requestedVehicleCount, stops.length));
  let clusters = clusterStops(stops, clusterCount, normalizedDepot);
  clusters = enforceMaxStops(clusters, maxStopsPerVehicle);

  // Build distance matrix for road-aware routing
  console.log('[routeOptimization] Building distance matrix for road-aware routing...');
  const distanceMatrix = await buildDistanceMatrix(stops, normalizedDepot);
  const allPoints = [normalizedDepot, ...stops];
  console.log('[routeOptimization] Distance matrix built successfully');

  // Process routes with road-aware distances
  const routes = await Promise.all(clusters.map(async (cluster, index) => {
    const rawPath = nearestNeighbourRoute(cluster, normalizedDepot, distanceMatrix);
    const normalizedPath = rawPath.map((point, pointIdx) =>
      normalizeWaypoint(point, pointIdx === 0 || pointIdx === rawPath.length - 1 ? 'depot' : undefined)
    );
    const metrics = accumulateMetrics(normalizedPath, distanceMatrix, allPoints);
    const stats = computeRouteStats(cluster, normalizedPath, normalizedDepot);

    // Get full route geometry from Google Directions API
    const waypoints = normalizedPath.filter(p => p.type === 'stop');
    let fullRouteGeometry = null;
    if (waypoints.length > 0) {
      try {
        fullRouteGeometry = await getFullRouteDirections(
          normalizedDepot,
          waypoints,
          normalizedDepot
        );
      } catch (error) {
        console.warn(`[routeOptimization] Failed to get full route geometry for route ${index + 1}:`, error.message);
      }
    }

    const baseStops = normalizedPath
      .filter((point) => point.type === 'stop')
      .map((point, orderIdx) => ({
        id: point.id,
        name: point.name,
        lat: point.lat,
        lng: point.lng,
        priority: point.priority,
        window: point.window,
        sequence: orderIdx + 1
      }));

    const effectiveMaxDistance = Number.isFinite(effectiveMaxDistanceKm) ? effectiveMaxDistanceKm : null;
    let backlogSet = new Set();

    if (effectiveMaxDistance && metrics.distanceKm > effectiveMaxDistance && baseStops.length > 1) {
      const averageLeg = metrics.averageLegDistanceKm || (metrics.distanceKm / Math.max(1, baseStops.length + 1));
      const capacity = Math.max(1, Math.floor(effectiveMaxDistance / Math.max(averageLeg, 0.25)));
      if (capacity < baseStops.length) {
        const sortedByPriority = [...baseStops]
          .sort((a, b) => {
            const weightDiff = (PRIORITY_WEIGHTS[a.priority] || 1) - (PRIORITY_WEIGHTS[b.priority] || 1);
            if (weightDiff !== 0) {
              return weightDiff;
            }
            return a.sequence - b.sequence;
          });

        const deferred = sortedByPriority.slice(capacity);
        backlogSet = new Set(deferred.map((stop) => stop.id));
      }
    }

    const enrichedStops = baseStops.map((stop) => ({ ...stop, deferred: backlogSet.has(stop.id) }));
    const activeStops = enrichedStops.filter((stop) => !stop.deferred);
    const backlogStops = enrichedStops.filter((stop) => stop.deferred);

    const prioritySummary = { high: 0, medium: 0, low: 0 };
    const deferredPrioritySummary = { high: 0, medium: 0, low: 0 };

    enrichedStops.forEach((stop) => {
      const target = stop.deferred ? deferredPrioritySummary : prioritySummary;
      if (stop.priority && target[stop.priority] !== undefined) {
        target[stop.priority] += 1;
      }
    });

    const distanceLimitExceeded = Boolean(effectiveMaxDistance && metrics.distanceKm > effectiveMaxDistance);
    const overDistanceKm = distanceLimitExceeded
      ? Number((metrics.distanceKm - effectiveMaxDistance).toFixed(2))
      : 0;
    const recommendedSplit = distanceLimitExceeded
      ? Math.max(2, Math.round(metrics.distanceKm / effectiveMaxDistance))
      : null;

    // Use Google Directions API path if available, otherwise use simple path
    const routePath = fullRouteGeometry && !fullRouteGeometry.fallback
      ? fullRouteGeometry.path
      : normalizedPath;

    // Override metrics with real road data if available
    const finalMetrics = fullRouteGeometry && !fullRouteGeometry.fallback && fullRouteGeometry.distanceKm > 0
      ? {
          distanceKm: fullRouteGeometry.distanceKm,
          durationMinutes: fullRouteGeometry.durationMinutes,
          priorityCounts: metrics.priorityCounts,
          legDistances: metrics.legDistances,
          averageLegDistanceKm: metrics.averageLegDistanceKm
        }
      : metrics;

    return {
      id: `optimized-route-${index + 1}`,
      fallbackLabel: `Temizlik Aracı ${index + 1}`,
      vehicleLabel: `Temizlik Aracı ${index + 1}`,
      assignedVehicle: null,
      assignmentScore: null,
      isManualAssignment: false,
      suggestedVehicles: [],
      path: routePath,
      stops: enrichedStops,
      totalStops: enrichedStops.length,
      activeStopCount: activeStops.length,
      distanceKm: finalMetrics.distanceKm,
      durationMinutes: finalMetrics.durationMinutes,
      prioritySummary,
      deferredPrioritySummary,
      backloggedStops: backlogStops,
      backlogStopIds: backlogStops.map((stop) => stop.id),
      stats: {
        ...stats,
        stopCount: enrichedStops.length,
        activeStopCount: activeStops.length,
        backlogCount: backlogStops.length,
        averageLegDistanceKm: finalMetrics.averageLegDistanceKm
      },
      depot: normalizedDepot,
      distanceLimitExceeded,
      distanceLimitKm: distanceLimitExceeded ? Number(effectiveMaxDistance.toFixed(2)) : null,
      overDistanceKm,
      recommendedSplit,
      usesRoadNetwork: Boolean(fullRouteGeometry && !fullRouteGeometry.fallback)
    };
  }));

  const assignmentMeta = assignVehiclesToRoutes(routes, suppliedVehicles, overrides);
  const dispatchPlan = planDispatchOrder(routes, routeStrategy);

  const summary = routes.reduce(
    (acc, route) => {
      acc.totalStops += route.activeStopCount;
      acc.totalStopsPlanned += route.totalStops;
      acc.deferredStops += route.totalStops - route.activeStopCount;
      acc.totalDistanceKm += route.distanceKm;
      acc.totalDurationMinutes += route.durationMinutes;
      acc.priorityBreakdown.high += route.prioritySummary.high;
      acc.priorityBreakdown.medium += route.prioritySummary.medium;
      acc.priorityBreakdown.low += route.prioritySummary.low;
      acc.deferredPriorityBreakdown.high += route.deferredPrioritySummary.high;
      acc.deferredPriorityBreakdown.medium += route.deferredPrioritySummary.medium;
      acc.deferredPriorityBreakdown.low += route.deferredPrioritySummary.low;

      if (route.backloggedStops.length) {
        acc.backlogStops.push(
          ...route.backloggedStops.map((stop) => ({
            routeId: route.id,
            id: stop.id,
            name: stop.name,
            priority: stop.priority,
            sequence: stop.sequence
          }))
        );
      }

      if (route.distanceLimitExceeded) {
        acc.routesExceedingDistance += 1;
      }

      acc.vehicleAssignments.push({
        routeId: route.id,
        vehicle: route.assignedVehicle,
        distanceKm: route.distanceKm,
        durationMinutes: route.durationMinutes,
        stops: route.activeStopCount,
        plannedStops: route.totalStops,
        backlogStops: route.backloggedStops.length,
        manual: route.isManualAssignment,
        estimatedStartTime: route.estimatedStartTime,
        estimatedCompletionTime: route.estimatedCompletionTime
      });

      if (!route.assignedVehicle) {
        acc.unassignedRoutes += 1;
      }
      if (route.isManualAssignment) {
        acc.manualAssignments += 1;
      }

      return acc;
    },
    {
      depot: normalizedDepot,
      vehicleCount: routes.length,
      totalStops: 0,
      totalStopsPlanned: 0,
      deferredStops: 0,
      totalDistanceKm: 0,
      totalDurationMinutes: 0,
      priorityBreakdown: { high: 0, medium: 0, low: 0 },
      deferredPriorityBreakdown: { high: 0, medium: 0, low: 0 },
      vehicleAssignments: [],
      backlogStops: [],
      routesExceedingDistance: 0,
      unassignedRoutes: 0,
      manualAssignments: 0
    }
  );

  summary.totalDistanceKm = Number(summary.totalDistanceKm.toFixed(2));
  summary.totalDurationMinutes = Math.round(summary.totalDurationMinutes);
  summary.assignedVehicles = summary.vehicleAssignments
    .map((assignment) => assignment.vehicle)
    .filter(Boolean);
  summary.vehiclePoolSize = assignmentMeta.availableVehicles.length;
  summary.parameters = {
    requestedVehicleCount,
    vehicleCount: routes.length,
    maxStopsPerVehicle: maxStopsPerVehicle || null,
    maxDistanceKm: effectiveMaxDistanceKm ? Number(effectiveMaxDistanceKm.toFixed(2)) : null,
    strategy: routeStrategy
  };
  summary.dispatchPlan = dispatchPlan;
  summary.averageRouteDurationMinutes = routes.length ? Math.round(summary.totalDurationMinutes / routes.length) : 0;
  summary.averageLegDistanceKm = routes.length
    ? Number((routes.reduce((sum, route) => sum + (route.stats.averageLegDistanceKm || 0), 0) / routes.length).toFixed(3))
    : 0;

  const clientRoutes = routes.map((route) => {
    const { fallbackLabel, stats, ...rest } = route;
    return {
      ...rest,
      stopCount: route.activeStopCount,
      totalStops: route.totalStops,
      priorityWeight: stats.priorityWeight,
      highPriorityStops: stats.highPriorityStops,
      centroid: stats.centroid,
      startLocation: stats.start,
      deferredPrioritySummary: route.deferredPrioritySummary,
      backlogStops: route.backloggedStops.map((stop) => ({ id: stop.id, name: stop.name, priority: stop.priority, sequence: stop.sequence })),
      distanceLimitExceeded: route.distanceLimitExceeded,
      distanceLimitKm: route.distanceLimitKm,
      overDistanceKm: route.overDistanceKm,
      recommendedSplit: route.recommendedSplit,
      dispatchSequence: route.dispatchSequence,
      estimatedStartTime: route.estimatedStartTime,
      estimatedCompletionTime: route.estimatedCompletionTime
    };
  });

  return {
    routes: clientRoutes,
    summary
  };
}

module.exports = {
  optimizeRoutes
};
