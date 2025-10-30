// Debug WebSocket authentication
const sqlite3 = require('sqlite3').verbose();
const jwt = require('jsonwebtoken');

const db = new sqlite3.Database('./database/workers.db');

// Test token verification
const testToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEsInVzZXJuYW1lIjoiYWRtaW4iLCJyb2xlIjoiYWRtaW4iLCJ0b2tlblZlcnNpb24iOjAsImlhdCI6MTc2MDc5NjAwOSwiZXhwIjoxNzYwODI0ODA5fQ.D8Vx5TB0F7YKaFwS1eRPXjFboszILGOKrHqQpGmZ8FE';

try {
  const payload = jwt.verify(testToken, 'please-change-me-to-a-long-random-string');
  console.log('Token verification successful:', payload);
  
  // Test user lookup
  db.get('SELECT * FROM users WHERE id = ?', [payload.sub], (err, user) => {
    if (err) {
      console.error('Database error:', err);
      return;
    }
    
    if (!user) {
      console.error('User not found');
      return;
    }
    
    console.log('User found:', user);
    console.log('Token version check:', (user.token_version || 0) === (payload.tokenVersion || 0));
    
    db.close();
  });
} catch (error) {
  console.error('Token verification failed:', error.message);
  db.close();
}
