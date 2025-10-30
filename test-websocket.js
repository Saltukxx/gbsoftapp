const WebSocket = require('ws');

// Test WebSocket connection
const ws = new WebSocket('ws://localhost:3002/ws-notifications?token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEsInVzZXJuYW1lIjoiYWRtaW4iLCJyb2xlIjoiYWRtaW4iLCJ0b2tlblZlcnNpb24iOjAsImlhdCI6MTc2MDc5NTA0NSwiZXhwIjoxNzYwODIzODQ1fQ._Jhnr3vG_fQCBL7SvVk7Yqbxmx9VpCrbhMnUDE71m0U');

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

// Keep the script running for a few seconds
setTimeout(() => {
  ws.close();
  process.exit(0);
}, 5000);











