const bcrypt = require('bcryptjs');
const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database('./database/workers.db');

const createAdmin = async () => {
  const username = 'admin';
  const password = 'admin123';
  const role = 'admin';
  
  try {
    // Check if admin user already exists
    db.get('SELECT id FROM users WHERE username = ?', [username], (err, row) => {
      if (err) {
        console.error('Error checking user:', err);
        return;
      }
      
      if (row) {
        console.log('Admin user already exists');
        
        // Update the password
        const passwordHash = bcrypt.hashSync(password, 10);
        db.run('UPDATE users SET password_hash = ? WHERE username = ?', [passwordHash, username], function(err) {
          if (err) {
            console.error('Error updating password:', err);
          } else {
            console.log('Admin password updated successfully');
            console.log('Username: admin');
            console.log('Password: admin123');
          }
          db.close();
        });
      } else {
        // Create new admin user
        const passwordHash = bcrypt.hashSync(password, 10);
        db.run('INSERT INTO users (username, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', 
               [username, passwordHash, role, new Date().toISOString(), new Date().toISOString()], function(err) {
          if (err) {
            console.error('Error creating user:', err);
          } else {
            console.log('Admin user created successfully');
            console.log('Username: admin');
            console.log('Password: admin123');
          }
          db.close();
        });
      }
    });
  } catch (error) {
    console.error('Error:', error);
    db.close();
  }
};

createAdmin();











