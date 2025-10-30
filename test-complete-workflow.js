// Test complete vehicle tracking workflow
const WebSocket = require('ws');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');

console.log('🚀 Testing complete vehicle tracking workflow...');

const db = new sqlite3.Database('./database/workers.db');

db.get('SELECT * FROM users WHERE username = ?', ['admin'], (err, user) => {
  if (err || !user) {
    console.error('Failed to get admin user:', err);
    db.close();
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
  
  console.log('✅ Generated authentication token');
  
  const ws = new WebSocket(`ws://localhost:3002/ws-notifications?token=${token}`);
  let connected = false;

  ws.on('open', () => {
    console.log('✅ WebSocket connected successfully!');
    connected = true;
  });

  ws.on('message', (data) => {
    const message = JSON.parse(data);
    
    if (message.type === 'connected') {
      console.log('✅ Authentication successful, userId:', message.userId);
    } else if (message.type === 'vehicle_position') {
      console.log('🚗 Vehicle position update received:');
      console.log('   Vehicle ID:', message.payload.vehicleId);
      console.log('   Position:', message.payload.lat, message.payload.lng);
      console.log('   Route ID:', message.payload.routeId);
      console.log('   Cleaning:', message.payload.cleaning);
      console.log('   Timestamp:', message.payload.timestamp);
      console.log('---');
    }
  });

  ws.on('error', (error) => {
    console.error('❌ WebSocket error:', error);
  });

  ws.on('close', () => {
    console.log('🔌 WebSocket connection closed');
    db.close();
  });

  // Wait for connection, then send GPS data
  setTimeout(() => {
    if (!connected) {
      console.log('❌ WebSocket not connected, skipping GPS test');
      ws.close();
      return;
    }
    
    console.log('📡 Sending GPS data to ingest endpoint...');
    
    // Test GPS data
    const testData = {
      vehicleId: 999, // Use a unique vehicle ID for testing
      cleaning: true,
      gps: [
        { lat: 39.90578, lng: 41.26613 },
        { lat: 39.90583, lng: 41.26602 },
        { lat: 39.90586, lng: 41.26586 }
      ],
      routeId: 'test-route-999',
      nextStopId: 'stop-999'
    };
    
    // Use PowerShell to send the request
    const { exec } = require('child_process');
    const powershellCommand = `powershell -Command "$body = '${JSON.stringify(testData)}'; try { $response = Invoke-WebRequest -Uri 'http://localhost:3002/ingest' -Method POST -Body $body -ContentType 'application/json' -UseBasicParsing; Write-Output $response.Content } catch { Write-Output 'Error: ' + $_.Exception.Message }"`;
    
    exec(powershellCommand, (error, stdout, stderr) => {
      if (error) {
        console.error('❌ Error sending GPS data:', error.message);
        ws.close();
        return;
      }
      
      console.log('📨 Ingest endpoint response:', stdout.trim());
      
      // Wait a bit more to see if we receive the WebSocket broadcast
      setTimeout(() => {
        console.log('⏰ Test completed, closing connection...');
        ws.close();
      }, 3000);
    });
  }, 2000);
});











