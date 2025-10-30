# User Profile System Testing Guide

This document provides step-by-step instructions to verify that user profile data is stored properly and all connections between backend and frontend are working correctly.

## Prerequisites

1. **Backend Running**: API server on port 3002
2. **Frontend Running**: Web app on port 5173
3. **Database**: SQLite database with migrated schema

## Part 1: Backend Verification

### 1.1 Verify Database Schema

Run the verification script:

```bash
node scripts/verify-user-schema.js
```

Expected output:
```
✅ Users Table Schema:
────────────────────────────────────────────────────────────────────────────────
  id                   | INTEGER         | ✗ required
  username             | VARCHAR(60)     | ✗ required
  password_hash        | VARCHAR(200)    | ✗ required
  role                 | VARCHAR(30)     | ✗ required
  department_key       | TEXT            | ✓ nullable
  full_name            | VARCHAR(150)    | ✓ nullable
  email                | VARCHAR(150)    | ✓ nullable
  phone                | VARCHAR(30)     | ✓ nullable
  avatar_url           | TEXT            | ✓ nullable
  ...
────────────────────────────────────────────────────────────────────────────────
✅ All required columns present!
```

### 1.2 Test API Endpoints

#### Get Current User Profile
```bash
# Login first to get token
curl -X POST http://localhost:3002/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

# Use the token from login response
export TOKEN="<your-token-here>"

# Get profile
curl http://localhost:3002/auth/me \
  -H "Authorization: Bearer $TOKEN"
```

Expected response:
```json
{
  "user": {
    "id": 1,
    "username": "admin",
    "role": "admin",
    "departmentKey": null,
    "fullName": null,
    "email": null,
    "phone": null,
    "avatarUrl": null
  }
}
```

#### Update Profile
```bash
curl -X PATCH http://localhost:3002/auth/profile \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fullName": "Admin User",
    "email": "admin@example.com",
    "phone": "+90 555 123 4567"
  }'
```

Expected response:
```json
{
  "id": 1,
  "username": "admin",
  "role": "admin",
  "departmentKey": null,
  "fullName": "Admin User",
  "email": "admin@example.com",
  "phone": "+90 555 123 4567",
  "avatarUrl": null
}
```

#### Verify Data Persistence
Query the database directly:
```bash
sqlite3 database/workers.db "SELECT id, username, full_name, email, phone FROM users WHERE username='admin';"
```

### 1.3 Test WebSocket Connection

```bash
# Install wscat if not already installed
npm install -g wscat

# Connect to WebSocket (replace TOKEN with your JWT)
wscat -c "ws://localhost:3002/ws-notifications?token=$TOKEN"
```

Expected output:
```
Connected (press CTRL+C to quit)
< {"type":"connected","userId":1}
```

Keep this connection open for testing real-time notifications.

## Part 2: Frontend Verification

### 2.1 Test Login Flow

1. Open browser to `http://localhost:5173`
2. Login with credentials (e.g., `admin` / `admin123`)
3. Open browser DevTools → Network tab
4. Check the `/auth/login` response includes all profile fields:

```json
{
  "token": "...",
  "user": {
    "id": 1,
    "username": "admin",
    "role": "admin",
    "departmentKey": null,
    "fullName": "Admin User",
    "email": "admin@example.com",
    "phone": "+90 555 123 4567",
    "avatarUrl": null
  }
}
```

5. Check localStorage:
```javascript
// In browser console
JSON.parse(localStorage.getItem('ebbapp-auth'))
```

Should contain user object with all profile fields.

### 2.2 Test Profile Page

1. Navigate to Profile page (`/profile` or click "Profil" from navigation)
2. Verify:
   - ✅ Current username and role are displayed (read-only)
   - ✅ Full name field shows current value
   - ✅ Email field shows current value
   - ✅ Phone field shows current value
   - ✅ Avatar displays initials if no photo

3. Update profile information:
   - Enter new values in editable fields
   - Click "Değişiklikleri Kaydet"
   - Verify success message appears

4. Check Network tab for `/auth/profile` PATCH request:
   - Request body contains updated fields
   - Response includes updated user object

5. Refresh page and verify data persists

### 2.3 Test Avatar Upload

1. On Profile page, click "Fotoğraf Seç"
2. Select an image file (JPG, PNG, GIF, or WebP < 5MB)
3. Verify preview appears
4. Click "Fotoğrafı Yükle"
5. Check Network tab for `/profile/avatar` POST request
6. Verify:
   - ✅ Request includes base64 image data
   - ✅ Response includes `avatarUrl`
   - ✅ Avatar updates in UI
   - ✅ File exists at `voice-messages/avatars/avatar-{userId}-{timestamp}.{ext}`

### 2.4 Test Real-Time Notifications

**Setup:**
1. Open two browser windows
2. Window 1: Login as `admin`
3. Window 2: Login as `supervisor` (must have department assigned)

**Test:**
1. In admin window, open DevTools → Console
2. Watch for WebSocket messages:
```javascript
// Should see connection message
[ws] Connected to notification server
[ws] Authentication successful {userId}
```

3. As admin, send a voice message to supervisor's department (via Mayor Briefing page if mayor role, or test endpoint)
4. In supervisor window, notification should appear immediately without polling
5. Check console for WebSocket message:
```javascript
[ws] Received notification {payload}
```

## Part 3: Integration Tests

### 3.1 Profile in Header

1. Update profile with full name
2. Check header shows full name instead of username
3. If no full name, should show username

### 3.2 Avatar Display

1. Upload avatar
2. Verify avatar appears in:
   - Profile page
   - (Future: Header, user lists)

### 3.3 Multi-User Roles

Test each role can:
- ✅ View their own profile
- ✅ Update their own profile
- ✅ Upload their own avatar

Test admin additionally can:
- ✅ View all users with profile fields
- ✅ Create users with profile information
- ✅ Update any user's profile

## Part 4: Voice Messaging Integration

### 4.1 Mayor → Supervisor Flow

1. Login as mayor
2. Navigate to "Sesli Talimat" (Mayor Briefing)
3. Select a department with assigned supervisor
4. Record and send voice message
5. Verify in supervisor account:
   - ✅ Notification appears in real-time
   - ✅ Voice message in inbox
   - ✅ All profile fields present in notification

### 4.2 Admin → Supervisor Flow

Same as above but with admin role.

## Troubleshooting

### Profile fields not saving
- Check database migration ran: `node scripts/verify-user-schema.js`
- Check API logs for errors
- Verify request includes correct fields

### Avatar not uploading
- Check file size < 5MB
- Check file type is image/*
- Check `voice-messages/avatars/` directory exists
- Check file permissions

### WebSocket not connecting
- Verify API server is running
- Check `ws` package is installed
- Verify token is valid
- Check browser console for errors
- Try with different browser (WebSocket support)

### Real-time notifications not working
- Check WebSocket connection in DevTools → Network → WS
- Verify notification is created in database
- Check server logs for broadcast calls
- Ensure both users are connected to WebSocket

## Expected Results

✅ All profile fields stored in database
✅ Profile data persists across sessions
✅ Avatar uploads and displays correctly
✅ Real-time notifications work via WebSocket
✅ Voice messaging triggers notifications immediately
✅ All user roles can manage their profiles
✅ Admins can manage all user profiles

## Environment Variables

Ensure these are set in `api/.env`:

```env
# API Port
PORT=3002

# JWT Secret
JWT_SECRET=your-secure-secret-here

# Google AI for voice transcription
GOOGLE_AI_API_KEY=your-api-key
GOOGLE_AI_MODEL=gemini-2.0-flash

# Voice messages directory (avatars stored in subdirectory)
VOICE_MESSAGE_DIR=../voice-messages
```

Frontend `.env` (or defaults):
```env
VITE_API_BASE_URL=http://localhost:3002
```

## Success Criteria

- ✅ Database schema includes all profile fields
- ✅ API endpoints accept and return profile data
- ✅ Frontend stores and displays profile data
- ✅ Profile updates persist across sessions
- ✅ Avatar upload and retrieval works
- ✅ WebSocket connections authenticate successfully
- ✅ Real-time notifications broadcast immediately
- ✅ Voice messages trigger supervisor notifications
- ✅ All three user roles function correctly


