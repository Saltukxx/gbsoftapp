// api/directionsCache.js
// Google Directions API integration with caching for route optimization

const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY || 'AIzaSyCOf86kQ3PfGAnJediR0V_cGI22mNbAirE';
const DIRECTIONS_ENDPOINT = 'https://maps.googleapis.com/maps/api/directions/json';

// In-memory cache for distance calculations
const distanceCache = new Map();
const fullRouteCache = new Map();

// Generate cache key for two points
function getCacheKey(origin, destination) {
  const oLat = Number(origin.lat).toFixed(6);
  const oLng = Number(origin.lng).toFixed(6);
  const dLat = Number(destination.lat).toFixed(6);
  const dLng = Number(destination.lng).toFixed(6);
  return `${oLat},${oLng}|${dLat},${dLng}`;
}

// Get distance and duration between two points using Google Directions API
async function getDirectionsDistance(origin, destination) {
  const cacheKey = getCacheKey(origin, destination);
  
  // Check cache first
  if (distanceCache.has(cacheKey)) {
    return distanceCache.get(cacheKey);
  }

  if (!GOOGLE_MAPS_API_KEY) {
    console.warn('[directionsCache] No Google API key configured, using haversine fallback');
    const haversineKm = haversineDistance(origin, destination);
    const result = {
      distanceKm: haversineKm,
      durationMinutes: Math.round((haversineKm / 18) * 60), // Assuming 18 km/h average
      cached: false,
      fallback: true
    };
    distanceCache.set(cacheKey, result);
    return result;
  }

  try {
    const url = new URL(DIRECTIONS_ENDPOINT);
    url.searchParams.set('origin', `${origin.lat},${origin.lng}`);
    url.searchParams.set('destination', `${destination.lat},${destination.lng}`);
    url.searchParams.set('mode', 'driving');
    url.searchParams.set('key', GOOGLE_MAPS_API_KEY);

    const response = await fetch(url.toString());
    
    if (!response.ok) {
      throw new Error(`Directions API responded with ${response.status}`);
    }

    const data = await response.json();

    if (data.status !== 'OK' || !data.routes?.length) {
      throw new Error(`Directions API error: ${data.status}`);
    }

    const route = data.routes[0];
    const leg = route.legs[0];
    
    const result = {
      distanceKm: Number((leg.distance.value / 1000).toFixed(3)),
      durationMinutes: Math.round(leg.duration.value / 60),
      cached: false,
      fallback: false
    };

    distanceCache.set(cacheKey, result);
    return result;
  } catch (error) {
    console.warn('[directionsCache] API call failed, using haversine fallback:', error.message);
    const haversineKm = haversineDistance(origin, destination);
    const result = {
      distanceKm: haversineKm,
      durationMinutes: Math.round((haversineKm / 18) * 60),
      cached: false,
      fallback: true
    };
    distanceCache.set(cacheKey, result);
    return result;
  }
}

// Get full route with waypoints from Google Directions API
async function getFullRouteDirections(origin, waypoints, destination) {
  const waypointStr = waypoints.map(w => `${w.lat},${w.lng}`).join('|');
  const cacheKey = `${origin.lat},${origin.lng}|${waypointStr}|${destination.lat},${destination.lng}`;
  
  if (fullRouteCache.has(cacheKey)) {
    return fullRouteCache.get(cacheKey);
  }

  if (!GOOGLE_MAPS_API_KEY) {
    console.warn('[directionsCache] No Google API key for full route, returning simplified path');
    return {
      path: [origin, ...waypoints, destination],
      distanceKm: 0,
      durationMinutes: 0,
      fallback: true
    };
  }

  try {
    const url = new URL(DIRECTIONS_ENDPOINT);
    url.searchParams.set('origin', `${origin.lat},${origin.lng}`);
    url.searchParams.set('destination', `${destination.lat},${destination.lng}`);
    
    // Google Directions API allows max 25 waypoints
    const limitedWaypoints = waypoints.slice(0, 23);
    if (limitedWaypoints.length > 0) {
      const waypointsParam = limitedWaypoints.map(w => `${w.lat},${w.lng}`).join('|');
      url.searchParams.set('waypoints', waypointsParam);
    }
    
    url.searchParams.set('mode', 'driving');
    url.searchParams.set('key', GOOGLE_MAPS_API_KEY);

    const response = await fetch(url.toString());
    
    if (!response.ok) {
      throw new Error(`Directions API responded with ${response.status}`);
    }

    const data = await response.json();

    if (data.status !== 'OK' || !data.routes?.length) {
      throw new Error(`Directions API error: ${data.status}`);
    }

    const route = data.routes[0];
    
    // Decode polyline
    const path = decodePolyline(route.overview_polyline.points);
    
    const totalDistance = route.legs.reduce((sum, leg) => sum + leg.distance.value, 0);
    const totalDuration = route.legs.reduce((sum, leg) => sum + leg.duration.value, 0);
    
    const result = {
      path,
      distanceKm: Number((totalDistance / 1000).toFixed(3)),
      durationMinutes: Math.round(totalDuration / 60),
      fallback: false
    };

    fullRouteCache.set(cacheKey, result);
    return result;
  } catch (error) {
    console.warn('[directionsCache] Full route API call failed:', error.message);
    return {
      path: [origin, ...waypoints, destination],
      distanceKm: 0,
      durationMinutes: 0,
      fallback: true
    };
  }
}

// Build distance matrix for all stop combinations
async function buildDistanceMatrix(stops, depot) {
  const allPoints = [depot, ...stops];
  const matrix = Array.from({ length: allPoints.length }, () => 
    Array(allPoints.length).fill(null)
  );

  // Batch API calls to stay within rate limits
  const batchSize = 10;
  const promises = [];

  for (let i = 0; i < allPoints.length; i++) {
    for (let j = i + 1; j < allPoints.length; j++) {
      promises.push(
        getDirectionsDistance(allPoints[i], allPoints[j]).then(result => {
          matrix[i][j] = result;
          matrix[j][i] = result; // Symmetric
        })
      );

      // Process in batches to avoid overwhelming the API
      if (promises.length >= batchSize) {
        await Promise.all(promises);
        promises.length = 0;
        // Small delay between batches
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
  }

  // Process remaining promises
  if (promises.length > 0) {
    await Promise.all(promises);
  }

  return matrix;
}

// Haversine distance fallback (from routeOptimization.js)
function haversineDistance(a, b) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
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

// Decode Google polyline encoding
function decodePolyline(encoded) {
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLat = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lat += deltaLat;

    shift = 0;
    result = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLng = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lng += deltaLng;

    points.push({
      lat: lat / 1e5,
      lng: lng / 1e5
    });
  }

  return points;
}

// Clear cache (useful for testing or memory management)
function clearCache() {
  distanceCache.clear();
  fullRouteCache.clear();
}

// Get cache statistics
function getCacheStats() {
  return {
    distanceCacheSize: distanceCache.size,
    routeCacheSize: fullRouteCache.size
  };
}

module.exports = {
  getDirectionsDistance,
  getFullRouteDirections,
  buildDistanceMatrix,
  clearCache,
  getCacheStats
};

