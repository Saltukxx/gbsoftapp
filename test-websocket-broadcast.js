// Test WebSocket broadcasting functionality
const WebSocket = require('ws');
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');

console.log('Testing WebSocket broadcasting...');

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
  
  console.log('Generated token for WebSocket connection');
  
  const ws = new WebSocket(`ws://localhost:3002/ws-notifications?token=${token}`);

  ws.on('open', () => {
    console.log('✅ WebSocket connected successfully!');
    console.log('Waiting for vehicle position updates...');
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
    } else {
      console.log('📨 Other message:', message);
    }
  });

  ws.on('error', (error) => {
    console.error('❌ WebSocket error:', error);
  });

  ws.on('close', () => {
    console.log('🔌 WebSocket connection closed');
    db.close();
  });

  // Keep the connection open for 10 seconds to receive updates
  setTimeout(() => {
    console.log('⏰ Test completed, closing connection...');
    ws.close();
  }, 10000);
});











