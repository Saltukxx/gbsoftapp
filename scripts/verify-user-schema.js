#!/usr/bin/env node
/**
 * Verification script to check user profile schema and data integrity
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.resolve(__dirname, '../database/workers.db');

function checkSchema() {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
      if (err) {
        reject(new Error(`Failed to open database: ${err.message}`));
        return;
      }

      db.all("PRAGMA table_info(users)", [], (err, columns) => {
        if (err) {
          db.close();
          reject(new Error(`Failed to get schema: ${err.message}`));
          return;
        }

        console.log('\n✅ Users Table Schema:');
        console.log('─'.repeat(80));
        
        const columnNames = columns.map(col => col.name);
        const requiredColumns = ['id', 'username', 'password_hash', 'role', 'department_key', 'full_name', 'email', 'phone', 'avatar_url'];
        
        columns.forEach(col => {
          const hasDefault = col.dflt_value !== null;
          const nullable = col.notnull === 0 ? '✓ nullable' : '✗ required';
          console.log(`  ${col.name.padEnd(20)} | ${col.type.padEnd(15)} | ${nullable}`);
        });

        console.log('─'.repeat(80));
        
        const missingColumns = requiredColumns.filter(col => !columnNames.includes(col));
        
        if (missingColumns.length > 0) {
          console.log('\n⚠️  Missing Columns:');
          missingColumns.forEach(col => console.log(`  - ${col}`));
          console.log('\n💡 Run the API server to auto-migrate the schema.\n');
        } else {
          console.log('\n✅ All required columns present!\n');
        }

        // Check sample data
        db.all("SELECT id, username, role, full_name, email, phone, avatar_url FROM users LIMIT 5", [], (err, users) => {
          if (err) {
            db.close();
            reject(new Error(`Failed to query users: ${err.message}`));
            return;
          }

          if (users.length > 0) {
            console.log('📊 Sample User Data:');
            console.log('─'.repeat(80));
            users.forEach(user => {
              console.log(`  ID: ${user.id} | ${user.username} (${user.role})`);
              console.log(`  Name: ${user.full_name || '(not set)'}`);
              console.log(`  Email: ${user.email || '(not set)'}`);
              console.log(`  Phone: ${user.phone || '(not set)'}`);
              console.log(`  Avatar: ${user.avatar_url || '(not set)'}`);
              console.log('─'.repeat(80));
            });
          } else {
            console.log('📊 No users found in database.\n');
          }

          db.close();
          resolve({ columns, users, missingColumns });
        });
      });
    });
  });
}

async function main() {
  console.log('\n🔍 Verifying User Profile Schema...\n');
  
  try {
    const result = await checkSchema();
    
    if (result.missingColumns.length === 0) {
      console.log('✅ Schema verification PASSED!\n');
      process.exit(0);
    } else {
      console.log('⚠️  Schema verification completed with warnings.\n');
      process.exit(1);
    }
  } catch (error) {
    console.error('\n❌ Verification FAILED:');
    console.error(`   ${error.message}\n`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { checkSchema };


