// frontend/src/map.js
// Google Maps integration that fetches segments, renders polylines, and listens for live updates.

const API_BASE_URL = window.__SERVER_BASE_URL__ || 'http://localhost:3002';
const WS_URL = (API_BASE_URL.replace(/^http/, 'ws')) + '/ws';

const COLORS = {
  clean: '#00C853',
  dirty: '#9E9E9E'
};

let map;
let infoWindow;
let segmentsLayer = new Map();
let websocket;
let pendingFetch = null;

export function initMap() {
  const initialCenter = { lat: 39.92077, lng: 32.85411 }; // Ankara as placeholder.

  map = new google.maps.Map(document.getElementById('map'), {
    center: initialCenter,
    zoom: 14,
    mapId: 'ebbapp-map'
  });

  infoWindow = new google.maps.InfoWindow();

  map.addListener('idle', debounce(loadSegmentsForViewport, 250));
  setupWebSocket();
  loadSegmentsForViewport();
}

function loadSegmentsForViewport() {
  if (!map) return;

  const bounds = map.getBounds();
  if (!bounds) return;

  const ne = bounds.getNorthEast();
  const sw = bounds.getSouthWest();

  const params = new URLSearchParams({
    ne: `${ne.lat()},${ne.lng()}`,
    sw: `${sw.lat()},${sw.lng()}`,
    zoom: String(map.getZoom())
  });

  if (pendingFetch) {
    pendingFetch.abort?.();
  }

  const controller = new AbortController();
  pendingFetch = controller;

  fetch(`${API_BASE_URL}/segments?${params.toString()}`, { signal: controller.signal })
    .then((response) => response.json())
    .then((payload) => {
      renderSegments(payload.segments || []);
    })
    .catch((error) => {
      if (error.name !== 'AbortError') {
        console.warn('Segment fetch failed', error);
      }
    })
    .finally(() => {
      if (pendingFetch === controller) {
        pendingFetch = null;
      }
    });
}

function renderSegments(segments = []) {
  const zoom = map.getZoom();
  const strokeWeight = zoom >= 17 ? 5 : zoom >= 14 ? 4 : 2;

  const nextIds = new Set();

  segments.forEach((segment) => {
    nextIds.add(segment.id);
    const existing = segmentsLayer.get(segment.id);
    if (existing) {
      existing.polyline.setOptions({
        strokeColor: COLORS[segment.status] || COLORS.dirty,
        strokeWeight
      });
      existing.meta = segment;
      return;
    }

    const path = google.maps.geometry.encoding.decodePath(segment.encoded);

    const polyline = new google.maps.Polyline({
      map,
      path,
      strokeColor: COLORS[segment.status] || COLORS.dirty,
      strokeOpacity: 0.9,
      strokeWeight,
      clickable: true
    });

    polyline.addListener('click', () => {
      const content = `
        <div style="min-width:180px">
          <strong>ID:</strong> ${segment.id}<br />
          <strong>Status:</strong> ${segment.status}<br />
          <strong>Güncellendi:</strong> ${new Date(segment.updated_at || Date.now()).toLocaleString()}
        </div>
      `;
      infoWindow.setContent(content);
      infoWindow.setPosition(path[Math.floor(path.length / 2)]);
      infoWindow.open(map);
    });

    segmentsLayer.set(segment.id, { polyline, meta: segment });
  });

  // Remove polylines that are no longer in view.
  segmentsLayer.forEach((entry, id) => {
    if (!nextIds.has(id)) {
      entry.polyline.setMap(null);
      segmentsLayer.delete(id);
    }
  });
}

function setupWebSocket() {
  websocket = new WebSocket(WS_URL);

  websocket.addEventListener('message', (event) => {
    try {
      const message = JSON.parse(event.data);
      if (message.type === 'segment_status') {
        updateSegmentStatusFromWs(message);
      }
    } catch (error) {
      console.warn('WS message parse error', error);
    }
  });

  websocket.addEventListener('close', () => {
    setTimeout(setupWebSocket, 3000);
  });
}

function updateSegmentStatusFromWs(message) {
  const entry = segmentsLayer.get(message.id);
  if (!entry) {
    return;
  }

  const { polyline } = entry;
  polyline.setOptions({
    strokeColor: COLORS[message.status] || COLORS.dirty
  });

  entry.meta = {
    ...entry.meta,
    status: message.status,
    updated_at: message.updated_at || new Date().toISOString()
  };
}

function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

window.initMap = initMap;
