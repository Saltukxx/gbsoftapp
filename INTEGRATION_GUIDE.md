# Integration Guide: AI Route Algorithm & Vehicle Tracking

## Quick Start Integration

### Step 1: Update Server Route Handlers

Since `optimizeRoutes()` is now async, update any server endpoints that call it:

**File: `api/server.js` (or wherever route optimization is called)**

```javascript
// BEFORE (synchronous)
app.post('/api/optimize-routes', (req, res) => {
  const result = optimizeRoutes(req.body);
  res.json(result);
});

// AFTER (asynchronous)
app.post('/api/optimize-routes', async (req, res) => {
  try {
    const result = await optimizeRoutes(req.body);
    res.json(result);
  } catch (error) {
    console.error('Route optimization failed:', error);
    res.status(500).json({ error: 'Route optimization failed' });
  }
});
```

### Step 2: Replace Map Component in Planner

**File: `web/src/pages/VehiclePlanner.jsx` (or similar)**

```jsx
// BEFORE
import OptimizedRoutesMap from '../components/OptimizedRoutesMap';

// AFTER
import UnifiedMapView from '../components/UnifiedMapView';

function VehiclePlanner() {
  const [routes, setRoutes] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [segments, setSegments] = useState([]);

  return (
    <div className="planner-container">
      {/* Other planner UI */}
      
      <div className="map-container" style={{ height: '600px' }}>
        <UnifiedMapView
          routes={routes}
          vehicles={vehicles}
          segments={segments}
          summary={{ depot: routes[0]?.depot }}
          showSegments={true}
          showVehicles={true}
          onVehicleClick={(vehicleId, position) => {
            console.log('Vehicle clicked:', vehicleId);
            // Show vehicle details modal
          }}
          onRouteClick={(routeId) => {
            console.log('Route clicked:', routeId);
            // Highlight route in sidebar
          }}
        />
      </div>
    </div>
  );
}
```

### Step 3: Create GPS Simulator for Testing

**File: `web/src/utils/gpsSimulator.js` (NEW)**

```javascript
// Simple GPS simulator for testing vehicle tracking
export class GPSSimulator {
  constructor(vehicleId, route, apiKey = 'test-key') {
    this.vehicleId = vehicleId;
    this.route = route;
    this.apiKey = apiKey;
    this.currentIndex = 0;
    this.interval = null;
  }

  start(intervalMs = 3000) {
    if (this.interval) return;

    this.interval = setInterval(() => {
      this.sendPosition();
    }, intervalMs);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  async sendPosition() {
    if (this.currentIndex >= this.route.path.length - 1) {
      this.currentIndex = 0; // Loop back
    }

    const currentPoint = this.route.path[this.currentIndex];
    const nextPoint = this.route.path[this.currentIndex + 1];

    try {
      const response = await fetch('/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.apiKey
        },
        body: JSON.stringify({
          vehicleId: this.vehicleId,
          cleaning: true,
          routeId: this.route.id,
          gps: [
            { lat: currentPoint.lat, lng: currentPoint.lng, t: Date.now() - 1000 },
            { lat: nextPoint.lat, lng: nextPoint.lng, t: Date.now() }
          ]
        })
      });

      const result = await response.json();
      console.log('GPS position sent:', result);
      
      this.currentIndex++;
    } catch (error) {
      console.error('Failed to send GPS position:', error);
    }
  }
}

// Usage example
export function startTestSimulation(routes, vehicles) {
  const simulators = [];

  routes.forEach((route, index) => {
    if (vehicles[index] && route.path.length > 1) {
      const sim = new GPSSimulator(vehicles[index].id, route);
      sim.start(3000); // Send position every 3 seconds
      simulators.push(sim);
    }
  });

  return simulators;
}
```

### Step 4: Add Testing UI to Planner

Add a test button to start GPS simulation:

```jsx
function VehiclePlanner() {
  const [simulators, setSimulators] = useState([]);

  const handleStartSimulation = () => {
    if (simulators.length > 0) {
      // Stop existing
      simulators.forEach(sim => sim.stop());
      setSimulators([]);
    } else {
      // Start new
      const sims = startTestSimulation(routes, vehicles);
      setSimulators(sims);
    }
  };

  return (
    <div>
      <button
        onClick={handleStartSimulation}
        className="test-button"
      >
        {simulators.length > 0 ? 'Stop GPS Simulation' : 'Start GPS Simulation'}
      </button>
      
      <UnifiedMapView
        routes={routes}
        vehicles={vehicles}
        showVehicles={true}
        // ... other props
      />
    </div>
  );
}
```

### Step 5: Update Dashboard for Live Tracking

**File: `web/src/pages/Dashboard.jsx`**

Add a live vehicle tracking widget:

```jsx
import { useVehicleTracking } from '../hooks/useVehicleTracking';

function Dashboard() {
  const { vehiclePositions, connected } = useVehicleTracking();

  return (
    <div className="dashboard">
      {/* Existing dashboard content */}
      
      {/* Add live tracking widget */}
      <div className="widget live-tracking">
        <h3>Live Vehicle Tracking</h3>
        <div className="status">
          <span className={`indicator ${connected ? 'connected' : 'disconnected'}`} />
          {connected ? 'Connected' : 'Disconnected'}
        </div>
        <div className="vehicle-count">
          {vehiclePositions.size} vehicles active
        </div>
        <div className="vehicle-list">
          {Array.from(vehiclePositions.values()).map(pos => (
            <div key={pos.vehicleId} className="vehicle-item">
              <span className="vehicle-id">Vehicle {pos.vehicleId}</span>
              {pos.cleaning && <span className="cleaning-badge">Cleaning</span>}
              <span className="route-id">{pos.routeId || 'No route'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

## Testing Checklist

### Basic Route Optimization Test

```javascript
// Test in browser console or Node.js
const { optimizeRoutes } = require('./api/routeOptimization');

async function testOptimization() {
  console.log('Starting route optimization test...');
  
  const result = await optimizeRoutes({
    vehicleCount: 2,
    maxStopsPerVehicle: 5,
    strategy: 'balanced'
  });

  console.log('✓ Routes generated:', result.routes.length);
  console.log('✓ Total distance:', result.summary.totalDistanceKm, 'km');
  console.log('✓ Uses road network:', result.routes[0].usesRoadNetwork);
  console.log('✓ Path points:', result.routes[0].path.length);
}

testOptimization();
```

### WebSocket Connection Test

```javascript
// Test in browser console
const ws = new WebSocket('ws://localhost:3002/ws');

ws.onopen = () => console.log('✓ WebSocket connected');
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  console.log('Message received:', msg.type, msg);
};
ws.onerror = (error) => console.error('✗ WebSocket error:', error);
```

### GPS Ingestion Test

```bash
# Test with curl
curl -X POST http://localhost:3002/ingest \
  -H "Content-Type: application/json" \
  -H "X-API-Key: test-key" \
  -d '{
    "vehicleId": "1",
    "cleaning": true,
    "routeId": "test-route",
    "gps": [
      {"lat": 39.9208, "lng": 32.8541},
      {"lat": 39.9210, "lng": 32.8545}
    ]
  }'
```

## Troubleshooting

### Issue: Routes don't follow roads

**Cause**: Google API key not set or invalid

**Solution**:
```bash
# Set environment variable
export GOOGLE_MAPS_API_KEY=your_key_here

# Or in .env file
echo "GOOGLE_MAPS_API_KEY=your_key_here" >> .env
```

### Issue: Vehicle markers don't appear

**Cause**: WebSocket not connected or GPS data not being sent

**Solution**:
1. Check WebSocket connection in browser DevTools → Network → WS
2. Verify `/ingest` endpoint is responding
3. Check that `broadcastVehiclePosition()` is being called

### Issue: Route optimization is slow

**Cause**: First optimization builds distance matrix

**Solution**:
- This is normal for first run
- Distance matrix is cached in memory
- Reduce number of stops or vehicles for testing
- Consider implementing persistent cache (Redis/database)

### Issue: Map doesn't load

**Cause**: Google Maps API key issue

**Solution**:
- Verify API key in `UnifiedMapView.jsx`
- Enable required APIs in Google Cloud Console:
  - Maps JavaScript API
  - Directions API
  - Roads API

## Performance Optimization Tips

1. **Distance Matrix Caching**: Implement Redis/database cache for distance matrix
2. **Rate Limiting**: Add request throttling for Google API calls
3. **WebSocket Batching**: Batch position updates if many vehicles
4. **Map Rendering**: Use clustering for many vehicles
5. **Memory Management**: Clear old vehicle positions periodically

## Production Deployment Checklist

- [ ] Set `GOOGLE_MAPS_API_KEY` environment variable
- [ ] Configure Google API quotas and billing
- [ ] Set up WebSocket reverse proxy (nginx/Apache)
- [ ] Enable HTTPS for WebSocket (wss://)
- [ ] Add authentication to `/ingest` endpoint
- [ ] Set up monitoring for API usage
- [ ] Configure database connection pooling
- [ ] Add error tracking (Sentry, etc.)
- [ ] Test with production data volume
- [ ] Set up backup/fallback mechanisms

## Support & Resources

### Google APIs Documentation
- [Directions API](https://developers.google.com/maps/documentation/directions)
- [Roads API](https://developers.google.com/maps/documentation/roads)
- [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript)

### Libraries Used
- `@react-google-maps/api` - React Google Maps
- `framer-motion` - Animations
- `ws` - WebSocket server

### Common Issues
- API quota exceeded → Implement caching
- WebSocket disconnects → Auto-reconnect implemented
- Slow optimization → Normal on first run, caching helps

## Need Help?

Check:
1. `IMPLEMENTATION_SUMMARY.md` for detailed feature documentation
2. Console logs for debugging information
3. Network tab for API/WebSocket issues
4. Google Cloud Console for API quota status

