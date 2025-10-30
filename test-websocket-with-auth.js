// Test WebSocket connection with authentication
const WebSocket = require('ws');

// First, let's try to get a token by making a direct database call
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const db = new sqlite3.Database('./database/workers.db');

// Get admin user and create a token
db.get('SELECT * FROM users WHERE username = ?', ['admin'], (err, user) => {
  if (err) {
    console.error('Database error:', err);
    return;
  }
  
  if (!user) {
    console.error('Admin user not found');
    return;
  }
  
  console.log('Found admin user:', user.username);
  
  // Create a token
  const token = jwt.sign(
    { 
      sub: user.id, 
      username: user.username, 
      role: user.role, 
      tokenVersion: user.token_version || 0 
    },
    'please-change-me-to-a-long-random-string', // Using the actual JWT secret from server
    { expiresIn: '8h' }
  );
  
  console.log('Generated token:', token);
  
  // Test WebSocket connection
  const ws = new WebSocket(`ws://localhost:3002/ws-notifications?token=${token}`);
  
  ws.on('open', () => {
    console.log('WebSocket connected successfully!');
  });
  
  ws.on('message', (data) => {
    const message = JSON.parse(data);
    console.log('Received message:', message);
  });
  
  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
  
  ws.on('close', () => {
    console.log('WebSocket connection closed');
    db.close();
  });
  
  // Keep the connection open for a few seconds
  setTimeout(() => {
    ws.close();
    db.close();
  }, 10000);
});
