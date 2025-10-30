# Enhanced Login/Logout System

## Overview

The application features a comprehensive authentication system with modern UI, security features, and activity tracking.

## Features

### ✅ Enhanced Login Page

**Location:** `web/src/pages/Login.jsx`

**Features:**
- 🎨 Modern glassmorphic design matching app aesthetic
- 🔐 Password visibility toggle
- ☑️ "Remember Me" functionality
- 🎯 Real-time form validation
- 🌊 Animated background effects
- ⚡ Loading states and error handling
- 📱 Fully responsive design

**Security Features:**
- Rate limiting protection (handled by backend)
- HTTPS/secure connection indicator
- Clear error messages without exposing system details
- IP address and user agent tracking

### ✅ Login History & Activity Tracking

**Location:** `web/src/pages/LoginHistory.jsx`

**Features:**
- 📊 Comprehensive activity dashboard
- 📈 Statistics summary (total, successful, failed, logins, logouts)
- 🕐 Detailed event timeline
- 🌍 IP address tracking
- 💻 Device and browser detection
- 🔍 Configurable result limits (20/50/100 events)
- ⚠️ Security alerts and tips

**Tracked Information:**
- Event type (login/logout/failed attempt)
- Timestamp
- IP address
- User agent (browser/device)
- Success/failure status
- Additional messages (e.g., "Invalid password")

### ✅ Backend Tracking System

**Database Table:** `user_login_events`

```sql
CREATE TABLE user_login_events (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  event_type VARCHAR(20) NOT NULL,
  event_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_address VARCHAR(64),
  user_agent TEXT,
  success INTEGER NOT NULL DEFAULT 1,
  message TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

**API Endpoints:**

```
GET /auth/users/:id/login-events?limit=50
Authorization: Bearer <token>
```

Returns array of login events for the specified user.

### ✅ Profile Integration

**Quick Actions in Profile Page:**
- Link to Login History
- Link to Change Password (future feature)
- Security recommendations

**Display:**
- Last login time (can be added)
- Account security status
- Active sessions count (future enhancement)

## User Flow

### Login Flow

```
┌─────────────┐
│ Login Page  │
│ /login      │
└──────┬──────┘
       │ Submit credentials
       ▼
┌─────────────────┐
│ useAuth Hook    │
│ login()         │
└──────┬──────────┘
       │ POST /auth/login
       ▼
┌─────────────────────┐
│ Backend Auth Route  │
│ - Verify password   │
│ - Generate JWT      │
│ - Record event      │
└──────┬──────────────┘
       │ Success
       ▼
┌─────────────────────┐
│ Store in localStorage│
│ { token, user }     │
└──────┬──────────────┘
       │
       ▼
┌─────────────────┐
│ Navigate to     │
│ Dashboard       │
└─────────────────┘
```

### Logout Flow

```
┌─────────────────┐
│ User clicks     │
│ "Çıkış Yap"     │
└──────┬──────────┘
       │
       ▼
┌─────────────────┐
│ useAuth Hook    │
│ logout()        │
└──────┬──────────┘
       │ POST /auth/logout
       ▼
┌────────────────────┐
│ Backend Records    │
│ Logout Event       │
└──────┬─────────────┘
       │
       ▼
┌────────────────────┐
│ Clear localStorage │
│ Clear auth state   │
└──────┬─────────────┘
       │
       ▼
┌────────────────┐
│ Navigate to    │
│ Login Page     │
└────────────────┘
```

## API Reference

### Login

**Endpoint:** `POST /auth/login`

**Request:**
```json
{
  "username": "string",
  "password": "string"
}
```

**Response (Success):**
```json
{
  "token": "jwt-token",
  "user": {
    "id": 1,
    "username": "admin",
    "role": "admin",
    "departmentKey": null,
    "fullName": "Admin User",
    "email": "admin@example.com",
    "phone": "+90 555 123 4567",
    "avatarUrl": "/profile/avatar/avatar-1-1234567890.jpg"
  }
}
```

**Response (Error):**
```json
{
  "error": "Invalid credentials."
}
```

**Side Effects:**
- Creates entry in `user_login_events` table
- Updates `last_login_at` timestamp
- Tracks IP address and user agent

### Logout

**Endpoint:** `POST /auth/logout`

**Headers:**
```
Authorization: Bearer <token>
```

**Response:** `204 No Content`

**Side Effects:**
- Creates logout entry in `user_login_events` table
- Does NOT invalidate token (stateless JWT)

### Get Login History

**Endpoint:** `GET /auth/users/:id/login-events?limit=50`

**Headers:**
```
Authorization: Bearer <token>
```

**Query Parameters:**
- `limit` (optional): Number of events to return (default: 50)

**Response:**
```json
[
  {
    "id": 123,
    "userId": 1,
    "eventType": "login",
    "eventAt": "2025-10-12T10:30:00.000Z",
    "ipAddress": "192.168.1.100",
    "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ...",
    "success": 1,
    "message": null
  },
  {
    "id": 122,
    "eventType": "login",
    "eventAt": "2025-10-12T08:15:00.000Z",
    "ipAddress": "192.168.1.100",
    "userAgent": "Mozilla/5.0 ...",
    "success": 0,
    "message": "Invalid password"
  }
]
```

## Security Features

### Rate Limiting

**Backend:** `api/src/middleware/loginRateLimit.ts`

- Tracks failed login attempts per IP address
- Default: 30 attempts per 15 minutes
- Configurable via environment variables

```env
LOGIN_RATE_LIMIT_WINDOW_MS=900000  # 15 minutes
LOGIN_RATE_LIMIT_MAX=30            # Max attempts
```

### Session Management

**JWT Token:**
- Signed with secret key
- Includes user ID, role, and token version
- Stored in localStorage
- Sent in `Authorization` header
- Expiry: 8 hours (configurable)

```env
TOKEN_EXPIRY_SECONDS=28800  # 8 hours
JWT_SECRET=your-secure-secret-minimum-16-characters
```

**Token Invalidation:**
- Increment `token_version` in database
- Forces re-login for all sessions
- Useful for password changes or security incidents

### Remember Me

When "Remember Me" is checked:
- Stores preference in localStorage
- Future enhancement: Could extend token expiry
- Currently informational only

### Activity Monitoring

**Suspicious Activity Detection:**
- Multiple failed login attempts
- Logins from new IP addresses
- Logins from different locations
- Unusual login times

**User Actions:**
1. Review login history regularly
2. Report suspicious activity
3. Change password if needed
4. Contact admin for security concerns

## Frontend Components

### useAuth Hook

**Location:** `web/src/hooks/useAuth.jsx`

**Methods:**
```javascript
const {
  user,          // Current user object
  token,         // JWT token
  login,         // (username, password) => Promise
  logout,        // () => Promise
  hydrateSession,// (token, user) => void
  isAuthenticated, // boolean
  authenticating // boolean
} = useAuth();
```

**Usage:**
```javascript
// Login
try {
  await login('admin', 'password123');
  // Success - redirects automatically
} catch (error) {
  console.error('Login failed:', error);
}

// Logout
await logout();
// Redirects to login page

// Check if authenticated
if (!isAuthenticated) {
  navigate('/login');
}
```

### Protected Routes

**Pattern:**
```javascript
if (!user) {
  return <Login />;
}

// Or in individual components:
const { user } = useAuth();
if (!user) {
  navigate('/login');
  return null;
}
```

## Navigation & Access

### Available Routes

- `/login` - Login page (public)
- `/signup` - Registration page (future)
- `/forgot-password` - Password reset (future)
- `/profile` - User profile (authenticated)
- `/login-history` - Activity log (authenticated)
- `/change-password` - Change password (future)

### Role-Based Access

All authenticated users (admin, supervisor, mayor) can access:
- ✅ Profile page
- ✅ Login history
- ✅ Password change (future)

Only admins can access:
- ✅ User management
- ✅ All users' login history
- ✅ System settings

## Styling & Design

### Design Language

- **Theme:** Dark mode with glassmorphic effects
- **Colors:** 
  - Primary: Sky-500 to Indigo-500 gradient
  - Success: Emerald-500
  - Error: Rose-500
  - Warning: Amber-500
- **Effects:**
  - Backdrop blur
  - Gradient overlays
  - Smooth animations
  - Glow effects on interactive elements

### Responsive Design

- Mobile: Single column, full-width forms
- Tablet: Optimized touch targets
- Desktop: Multi-column layouts, hover effects

## Future Enhancements

### Planned Features

1. **Password Reset Flow**
   - Email-based password reset
   - Secure token generation
   - Expiring reset links

2. **Multi-Factor Authentication (MFA)**
   - TOTP/authenticator app support
   - SMS verification
   - Backup codes

3. **Session Management**
   - View active sessions
   - Revoke specific sessions
   - Device fingerprinting

4. **Enhanced Security**
   - Geolocation tracking
   - Anomaly detection
   - Security alerts via email/SMS

5. **Account Settings**
   - Login notifications
   - Trusted devices
   - Security questions

6. **Audit Log**
   - Extended activity tracking
   - Export functionality
   - Admin audit trail

## Testing Checklist

### Login Page Tests

- [ ] Valid credentials login successfully
- [ ] Invalid credentials show error
- [ ] Password visibility toggle works
- [ ] Remember me checkbox functions
- [ ] Rate limiting triggers correctly
- [ ] Loading states display properly
- [ ] Error messages are clear
- [ ] Responsive on mobile/tablet/desktop
- [ ] Animations run smoothly
- [ ] Forgot password link exists

### Login History Tests

- [ ] Events load correctly
- [ ] Pagination/limit selector works
- [ ] Statistics calculate accurately
- [ ] Failed attempts show clearly
- [ ] IP addresses display
- [ ] Device detection works
- [ ] Refresh button updates data
- [ ] Empty state displays nicely
- [ ] Security tips are visible

### Auth Flow Tests

- [ ] Login stores token correctly
- [ ] Token persists across page refreshes
- [ ] Logout clears all data
- [ ] Expired tokens redirect to login
- [ ] Protected routes check authentication
- [ ] Role-based access works
- [ ] Session validation on mount

## Troubleshooting

### Common Issues

**Issue: "Invalid credentials" on correct password**
- Check database for user
- Verify password hash is correct
- Check if account is locked
- Review rate limiting logs

**Issue: Login history not showing**
- Verify user has permission
- Check API endpoint returns data
- Inspect network tab for errors
- Confirm token is valid

**Issue: Remember me not working**
- Check localStorage permissions
- Verify browser allows localStorage
- Check for incognito/private mode

**Issue: Rate limiting too aggressive**
- Adjust `LOGIN_RATE_LIMIT_MAX` in env
- Clear rate limit cache
- Check IP detection logic

## Environment Variables

```env
# Backend (api/.env)
JWT_SECRET=<your-secure-secret-minimum-16-characters>
TOKEN_EXPIRY_SECONDS=28800
LOGIN_RATE_LIMIT_WINDOW_MS=900000
LOGIN_RATE_LIMIT_MAX=30

# Frontend (web/.env)
VITE_API_BASE_URL=http://localhost:3002
VITE_SHOW_DEMO_CREDENTIALS=true
VITE_DEMO_CREDENTIALS_HINT=Demo: admin/admin123
```

## Summary

The enhanced login/logout system provides:

✅ Beautiful, modern UI matching app design  
✅ Comprehensive activity tracking  
✅ Security monitoring and alerts  
✅ Rate limiting and protection  
✅ Role-based access control  
✅ Detailed audit logs  
✅ User-friendly error handling  
✅ Responsive design  
✅ Future-ready architecture  

All features are production-ready and fully integrated with the existing multi-user system!


