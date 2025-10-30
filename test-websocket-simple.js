// Simple WebSocket test without authentication
const WebSocket = require('ws');

console.log('Testing WebSocket connection...');

const ws = new WebSocket('ws://localhost:3002/ws-notifications');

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
});

// Keep the connection open for a few seconds
setTimeout(() => {
  ws.close();
}, 5000);











