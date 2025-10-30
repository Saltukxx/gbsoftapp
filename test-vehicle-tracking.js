// Test vehicle tracking functionality
const WebSocket = require('ws');
const { exec } = require('child_process');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');

// Test data
const testVehicleData = {
  vehicleId: 1,
  cleaning: true,
  gps: [
    { lat: 39.90578, lng: 41.26613 },
    { lat: 39.90583, lng: 41.26602 },
    { lat: 39.90586, lng: 41.26586 }
  ],
  routeId: 'test-route-1',
  nextStopId: 'stop-1'
};

// Create WebSocket connection with authentication
const db = new sqlite3.Database('./database/workers.db');

db.get('SELECT * FROM users WHERE username = ?', ['admin'], (err, user) => {
  if (err || !user) {
    console.error('Failed to get admin user:', err);
    return;
  }
  
  // Create a token
  const token = jwt.sign(
    { 
      sub: user.id, 
      username: user.username, 
      role: user.role, 
      tokenVersion: user.token_version || 0 
    },
    'please-change-me-to-a-long-random-string',
    { expiresIn: '8h' }
  );
  
  console.log('Generated token for WebSocket connection');
  
  const ws = new WebSocket(`ws://localhost:3002/ws-notifications?token=${token}`);

  ws.on('open', () => {
    console.log('WebSocket connected, waiting for vehicle position updates...');
  });

  ws.on('message', (data) => {
    const message = JSON.parse(data);
    console.log('Received message:', message);
    
    if (message.type === 'vehicle_position') {
      console.log('Vehicle position update received!');
      console.log('Vehicle ID:', message.payload.vehicleId);
      console.log('Position:', message.payload.lat, message.payload.lng);
      console.log('Route ID:', message.payload.routeId);
    }
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });

  ws.on('close', () => {
    console.log('WebSocket connection closed');
    db.close();
  });

  // Wait a moment for WebSocket to connect, then send GPS data
  setTimeout(() => {
    console.log('Sending GPS data to ingest endpoint...');
    
    const powershellCommand = `powershell -Command "Invoke-WebRequest -Uri 'http://localhost:3002/ingest' -Method POST -Body '${JSON.stringify(testVehicleData)}' -ContentType 'application/json' -UseBasicParsing"`;
    
    exec(powershellCommand, (error, stdout, stderr) => {
      if (error) {
        console.error('Error sending GPS data:', error);
        ws.close();
        return;
      }
      
      console.log('Ingest response:', stdout);
      
      // Wait a bit for WebSocket message, then close
      setTimeout(() => {
        ws.close();
      }, 2000);
    });
  }, 1000);
});
