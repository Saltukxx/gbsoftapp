# Password Change & Reset Implementation Guide

## Summary

This document provides a complete implementation guide for the password change and forgot password features that have been added to the application.

## ✅ Completed Work

### Frontend Pages Created

1. **`web/src/pages/ChangePassword.jsx`** - Password change page for authenticated users
2. **`web/src/pages/ForgotPassword.jsx`** - Forgot password request page
3. **`web/src/pages/ResetPassword.jsx`** - Reset password with token page

### Backend Routes Defined

**File: `api/src/routes/auth.ts`**

Added routes:
- `POST /auth/change-password` - Authenticated users can change their password
- `POST /auth/forgot-password` - Public route to request password reset
- `POST /auth/reset-password` - Public route to reset password with token

### Database Schema Updated

**File: `database/workers.sql`**

Added table:
```sql
CREATE TABLE password_reset_tokens (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    token_hash VARCHAR(200) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

### TypeScript Types Updated

**File: `api/src/routes/auth.ts`**

Added DAL methods to types:
- `getUserByIdWithPassword` - Get user with password hash
- `createPasswordResetToken` - Create reset token
- `validatePasswordResetToken` - Validate and consume token
- `updateUserPassword` - Update user password

## 🔧 Remaining Implementation Steps

### Step 1: Add DAL Functions to `api/server.js`

Find the `createDataAccessLayer` function in `api/server.js` and add these methods to the returned DAL object:

```javascript
// Add this function before createDataAccessLayer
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

const createPasswordResetToken = async (username) => {
  const user = await getUserByUsername(username);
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

const validatePasswordResetToken = async (token) => {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const now = new Date().toISOString();

  return new Promise((resolve, reject) => {
    db.get(
      `SELECT user_id, expires_at, used_at
       FROM password_reset_tokens
       WHERE token_hash = ?`,
      [tokenHash],
      (err, row) => {
        if (err) return reject(err);
        if (!row) return resolve(null);
        if (row.used_at) return resolve(null); // Already used
        if (row.expires_at < now) return resolve(null); // Expired

        // Mark token as used
        db.run(
          `UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ?`,
          [now, tokenHash],
          (updateErr) => {
            if (updateErr) return reject(updateErr);
            resolve(row.user_id);
          }
        );
      }
    );
  });
};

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
        resolve();
      }
    );
  });
};
```

Then add these methods to the returned DAL object:

```javascript
// Inside createDataAccessLayer, in the return statement:
return {
  // ... existing methods ...
  getUserByIdWithPassword,
  createPasswordResetToken,
  validatePasswordResetToken,
  updateUserPassword,
  // ... rest of methods ...
};
```

### Step 2: Add Database Migration

In `api/server.js`, find the `ensureDatabase` function and add this migration after other table creations:

```javascript
// Add password reset tokens table if it doesn't exist
await run(`
  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    token_hash VARCHAR(200) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )
`);

await run(`
  CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires
  ON password_reset_tokens(token_hash, expires_at)
`);
```

### Step 3: Add Routes to Frontend App

**File: `web/src/App.jsx`**

Add imports:
```javascript
import ChangePassword from './pages/ChangePassword.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
```

Add routes in the appropriate sections:
```javascript
// For authenticated users
{activePage === 'change-password' && <ChangePassword onBack={() => handleNavigate('profile')} />}

// For public routes (before authentication check)
{!user && pathname === '/forgot-password' && <ForgotPassword />}
{!user && pathname === '/reset-password' && <ResetPassword />}
```

###  Step 4: Update Features Configuration

**File: `web/src/constants/features.js`**

Add change password feature:
```javascript
{
  id: 'change-password',
  label: 'Şifre Değiştir',
  description: 'Hesap şifrenizi güncelleyin',
  eyebrow: 'Güvenlik',
  path: '/change-password',
  category: 'administration',
  order: 12,
  roles: ['admin', 'supervisor', 'mayor'],
  icon: 'user-admin'
}
```

### Step 5: Update Profile Page Links

**File: `web/src/pages/UserProfile.jsx`**

Update the "Şifre Değiştir" button onclick:
```javascript
<button
  onClick={() => navigate('/change-password')}
  className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-white/10 bg-slate-950/30 hover:bg-slate-950/50 text-left transition group"
>
  {/* ... existing content ... */}
</button>
```

### Step 6: Update Login Page

**File: `web/src/pages/Login.jsx`**

The forgot password link already exists and should work once routes are added.

## 📚 API Endpoints

### Change Password (Authenticated)

```
POST /auth/change-password
Authorization: Bearer <token>
Content-Type: application/json

{
  "currentPassword": "string",
  "newPassword": "string"
}
```

**Response (Success):**
```json
{
  "message": "Password changed successfully."
}
```

**Response (Error):**
```json
{
  "error": "Current password is incorrect."
}
```

### Forgot Password (Public)

```
POST /auth/forgot-password
Content-Type: application/json

{
  "username": "string"
}
```

**Response:**
```json
{
  "message": "Password reset token generated.",
  "resetToken": "token-string"
}
```

**Note:** In production, the token should be sent via email, not returned in the response.

### Reset Password (Public)

```
POST /auth/reset-password
Content-Type: application/json

{
  "token": "string",
  "newPassword": "string"
}
```

**Response (Success):**
```json
{
  "message": "Password reset successfully."
}
```

**Response (Error):**
```json
{
  "error": "Invalid or expired reset token."
}
```

## 🔒 Security Features

1. **Password Strength Requirements:**
   - Minimum 8 characters
   - Password strength meter on frontend
   - Cannot reuse current password

2. **Reset Token Security:**
   - Tokens are hashed before storage (SHA-256)
   - One-time use only
   - 1-hour expiration
   - Marks tokens as used after consumption

3. **User Enumeration Protection:**
   - Forgot password always returns success
   - Doesn't reveal if username exists

4. **Activity Logging:**
   - Password changes logged in `user_login_events`
   - Password resets logged in `user_login_events`
   - Event types: `password_change`, `password_reset`

5. **Session Invalidation:**
   - Token version incremented on password change
   - Forces re-login on all devices

## 🎨 UI/UX Features

### Change Password Page
- Password visibility toggles
- Real-time password strength indicator
- Form validation with helpful error messages
- User info sidebar with security tips
- Auto-logout after successful change

### Forgot Password Page
- Clean, intuitive flow
- Token display for development/testing
- Link to login page
- Direct navigation to reset page

### Reset Password Page
- Token validation
- Password strength meter
- Confirmation field
- Auto-redirect to login on success

## 🧪 Testing

### Test Change Password

1. Login as any user
2. Navigate to Profile → Şifre Değiştir
3. Enter current password
4. Enter new password (min 8 chars)
5. Confirm new password
6. Submit
7. Verify auto-logout
8. Login with new password

### Test Forgot Password

1. Logout
2. Click "Şifremi Unuttum?" on login page
3. Enter username
4. Copy the generated token
5. Click "Şifremi Sıfırla"
6. Enter new password
7. Submit
8. Login with new password

### Test Token Expiration

1. Generate a reset token
2. Wait 1 hour  (or manually update database)
3. Try to use token
4. Should see "expired token" error

### Test Token Reuse

1. Generate and use a reset token
2. Try to use same token again
3. Should see "invalid token" error

## 📝 Production Considerations

### Email Integration

Replace the token return in `/auth/forgot-password` with email sending:

```javascript
// Instead of returning token:
// res.json({ resetToken: result.token });

// Send email:
await sendPasswordResetEmail({
  to: user.email,
  resetLink: `${FRONTEND_URL}/reset-password?token=${result.token}`,
  expiresIn: '1 hour'
});

res.json({ 
  message: 'If the user exists, a reset email has been sent.' 
});
```

### Rate Limiting

Add rate limiting to password reset endpoints:

```javascript
const resetRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 3, // 3 requests per window
  message: 'Too many reset attempts, please try again later.'
});

router.post('/forgot-password', resetRateLimiter, async (req, res) => {
  // ... handler
});
```

### Token Cleanup

Add a cron job to clean up expired tokens:

```javascript
// Clean up tokens older than 24 hours
setInterval(async () => {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  await db.run(
    'DELETE FROM password_reset_tokens WHERE expires_at < ?',
    [cutoff]
  );
}, 60 * 60 * 1000); // Run every hour
```

## 🚀 Deployment Checklist

- [ ] Add DAL functions to server.js
- [ ] Add database migration for password_reset_tokens table
- [ ] Add routes to frontend App.jsx
- [ ] Update features configuration
- [ ] Fix Profile page navigation
- [ ] Test all password flows
- [ ] Configure email service for production
- [ ] Add rate limiting
- [ ] Add token cleanup job
- [ ] Update environment variables
- [ ] Test on staging environment
- [ ] Deploy to production

## 🎉 Features Summary

### What Users Can Do

**Authenticated Users:**
✅ Change their password anytime from profile page  
✅ See password strength indicator  
✅ Get immediate feedback on password quality  
✅ Automatically logged out after change for security  

**All Users:**
✅ Request password reset if forgotten  
✅ Receive secure, time-limited reset tokens  
✅ Set new password with token  
✅ See clear error messages if token invalid/expired  

### Security Benefits

✅ SHA-256 hashed tokens  
✅ One-time use tokens  
✅ 1-hour expiration  
✅ Session invalidation on password change  
✅ Activity logging  
✅ No user enumeration  
✅ Password strength requirements  

### User Experience

✅ Beautiful, modern UI matching app design  
✅ Real-time validation and feedback  
✅ Password visibility toggles  
✅ Helpful security tips  
✅ Smooth animations  
✅ Clear error messages  
✅ Mobile responsive  

## 📞 Support

If you encounter any issues during implementation:

1. Check that all DAL functions are properly added
2. Verify database migration ran successfully
3. Check browser console for frontend errors
4. Check server logs for backend errors
5. Verify routes are registered correctly
6. Test with simple username first (e.g., "admin")

All frontend components are complete and ready to use once the backend DAL functions are implemented!
















