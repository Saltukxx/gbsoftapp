// Test DAL function
const sqlite3 = require('sqlite3').verbose();

// Create a simple DAL function to test
const db = new sqlite3.Database('./database/workers.db');

const getUserById = async (id) => {
  return new Promise((resolve, reject) => {
    db.get(
      `SELECT id, username, password_hash as passwordHash, role, department_key as departmentKey,
              full_name as fullName, email, phone, avatar_url as avatarUrl,
              token_version as tokenVersion
       FROM users
       WHERE id = ?`,
      [id],
      (err, row) => {
        if (err) return reject(err);
        resolve(row || null);
      }
    );
  });
};

// Test the function
getUserById(1).then(user => {
  console.log('User found:', user);
  db.close();
}).catch(error => {
  console.error('Error:', error);
  db.close();
});











