const crypto = require('crypto');
const bcrypt = require('bcryptjs');

/**
 * Password reset DAL functions
 */
module.exports = function createPasswordResetDal(db) {
  /**
   * Get user by ID with password hash (for password verification)
   */
  const getUserByIdWithPassword = async (id) => {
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

  /**
   * Create a password reset token for a user
   */
  const createPasswordResetToken = async (username) => {
    // First get the user
    const user = await new Promise((resolve, reject) => {
      db.get(
        'SELECT id, username FROM users WHERE username = ?',
        [username],
        (err, row) => {
          if (err) return reject(err);
          resolve(row);
        }
      );
    });

    if (!user) {
      return null; // Don't reveal whether user exists
    }

    // Generate random token
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    
    // Token expires in 1 hour
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`,
        [user.id, tokenHash, expiresAt],
        function(err) {
          if (err) return reject(err);
          resolve({ token, userId: user.id });
        }
      );
    });
  };

  /**
   * Validate a password reset token and mark it as used
   */
  const validatePasswordResetToken = async (token) => {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const now = new Date().toISOString();

    return new Promise((resolve, reject) => {
      db.get(
        `SELECT user_id as userId, expires_at as expiresAt, used_at as usedAt
         FROM password_reset_tokens
         WHERE token_hash = ?`,
        [tokenHash],
        (err, row) => {
          if (err) return reject(err);
          if (!row) return resolve(null);
          if (row.usedAt) return resolve(null); // Already used
          if (row.expiresAt < now) return resolve(null); // Expired

          // Mark token as used
          db.run(
            `UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ?`,
            [now, tokenHash],
            (updateErr) => {
              if (updateErr) return reject(updateErr);
              resolve(row.userId);
            }
          );
        }
      );
    });
  };

  /**
   * Update a user's password
   */
  const updateUserPassword = async (userId, newPasswordHash) => {
    const now = new Date().toISOString();

    return new Promise((resolve, reject) => {
      db.run(
        `UPDATE users
         SET password_hash = ?,
             password_changed_at = ?,
             updated_at = ?,
             token_version = token_version + 1
         WHERE id = ?`,
        [newPasswordHash, now, now, userId],
        function(err) {
          if (err) return reject(err);
          if (this.changes === 0) {
            return reject(new Error('User not found'));
          }
          resolve();
        }
      );
    });
  };

  return {
    getUserByIdWithPassword,
    createPasswordResetToken,
    validatePasswordResetToken,
    updateUserPassword
  };
};
















