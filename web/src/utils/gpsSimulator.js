// web/src/utils/gpsSimulator.js
// GPS simulator for testing vehicle tracking

export class GPSSimulator {
  constructor(vehicleId, route, apiBaseUrl = '', apiKey = 'test-key') {
    this.vehicleId = vehicleId;
    this.route = route;
    this.apiBaseUrl = apiBaseUrl;
    this.apiKey = apiKey;
    this.currentIndex = 0;
    this.interval = null;
    this.isRunning = false;
  }

  start(intervalMs = 3000) {
    if (this.interval) {
      return;
    }

    this.isRunning = true;
    console.log(`[GPS Simulator] Started for vehicle ${this.vehicleId}`);

    // Send initial position immediately
    this.sendPosition();

    // Then continue at intervals
    this.interval = setInterval(() => {
      this.sendPosition();
    }, intervalMs);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      this.isRunning = false;
      console.log(`[GPS Simulator] Stopped for vehicle ${this.vehicleId}`);
    }
  }

  async sendPosition() {
    if (!this.route?.path || this.route.path.length < 2) {
      console.warn('[GPS Simulator] Route has insufficient path points');
      return;
    }

    // Loop back to start when reaching the end
    if (this.currentIndex >= this.route.path.length - 1) {
      this.currentIndex = 0;
      console.log(`[GPS Simulator] Vehicle ${this.vehicleId} completed route, looping back`);
    }

    const currentPoint = this.route.path[this.currentIndex];
    const nextPoint = this.route.path[this.currentIndex + 1];

    // Find the next stop (if any)
    const nextStop = this.route.stops?.find(
      stop => stop.sequence > this.currentIndex
    );

    try {
      const response = await fetch(`${this.apiBaseUrl}/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.apiKey
        },
        body: JSON.stringify({
          vehicleId: String(this.vehicleId),
          cleaning: true,
          routeId: this.route.id,
          nextStopId: nextStop?.id,
          gps: [
            { 
              lat: currentPoint.lat, 
              lng: currentPoint.lng, 
              t: Date.now() - 2000 
            },
            { 
              lat: nextPoint.lat, 
              lng: nextPoint.lng, 
              t: Date.now() 
            }
          ]
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();
      console.log(
        `[GPS Simulator] Vehicle ${this.vehicleId} at index ${this.currentIndex}:`,
        `${currentPoint.lat.toFixed(5)}, ${currentPoint.lng.toFixed(5)}`
      );

      this.currentIndex++;
    } catch (error) {
      console.error(`[GPS Simulator] Failed to send position for vehicle ${this.vehicleId}:`, error.message);
    }
  }

  getProgress() {
    if (!this.route?.path?.length) return 0;
    return Math.round((this.currentIndex / this.route.path.length) * 100);
  }
}

// Create and manage multiple vehicle simulators
export class FleetSimulator {
  constructor(apiBaseUrl = '', apiKey = 'test-key') {
    this.apiBaseUrl = apiBaseUrl;
    this.apiKey = apiKey;
    this.simulators = new Map();
  }

  addVehicle(vehicleId, route, intervalMs = 3000) {
    if (this.simulators.has(vehicleId)) {
      console.warn(`[Fleet Simulator] Vehicle ${vehicleId} already exists`);
      return;
    }

    const simulator = new GPSSimulator(vehicleId, route, this.apiBaseUrl, this.apiKey);
    this.simulators.set(vehicleId, { simulator, intervalMs });
    return simulator;
  }

  startAll() {
    console.log(`[Fleet Simulator] Starting ${this.simulators.size} vehicles`);
    this.simulators.forEach(({ simulator, intervalMs }) => {
      simulator.start(intervalMs);
    });
  }

  stopAll() {
    console.log(`[Fleet Simulator] Stopping ${this.simulators.size} vehicles`);
    this.simulators.forEach(({ simulator }) => {
      simulator.stop();
    });
  }

  stopVehicle(vehicleId) {
    const entry = this.simulators.get(vehicleId);
    if (entry) {
      entry.simulator.stop();
      this.simulators.delete(vehicleId);
    }
  }

  isRunning() {
    for (const { simulator } of this.simulators.values()) {
      if (simulator.isRunning) return true;
    }
    return false;
  }

  getStatus() {
    const status = {
      total: this.simulators.size,
      running: 0,
      stopped: 0,
      vehicles: []
    };

    this.simulators.forEach(({ simulator }, vehicleId) => {
      if (simulator.isRunning) {
        status.running++;
      } else {
        status.stopped++;
      }

      status.vehicles.push({
        vehicleId,
        isRunning: simulator.isRunning,
        progress: simulator.getProgress(),
        currentIndex: simulator.currentIndex,
        totalPoints: simulator.route?.path?.length || 0
      });
    });

    return status;
  }
}

// Helper function to create simulators from routes and vehicles
export function createSimulatorsFromRoutes(routes, vehicles, apiBaseUrl = '', apiKey = 'test-key') {
  const fleetSim = new FleetSimulator(apiBaseUrl, apiKey);

  routes.forEach((route, index) => {
    // Find a vehicle for this route (either assigned or use available)
    let vehicle = route.assignedVehicle 
      ? vehicles.find(v => v.id === route.assignedVehicle.id)
      : vehicles[index];

    if (vehicle && route.path && route.path.length > 1) {
      // Add some variation to intervals (2-5 seconds)
      const intervalMs = 2000 + Math.random() * 3000;
      fleetSim.addVehicle(vehicle.id, route, intervalMs);
    }
  });

  return fleetSim;
}

