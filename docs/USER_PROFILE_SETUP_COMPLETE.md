# User Profile System - Complete Setup Guide

## ✅ Implementation Complete

The multi-user profile system with real-time notifications is fully implemented. This guide will help you verify everything is working correctly.

## Quick Verification Checklist

### Backend ✓
- [x] Database schema extended with profile fields
- [x] Runtime migration for existing databases
- [x] DAL functions updated for profile data
- [x] Profile management API routes (`/auth/profile`, `/profile/avatar`)
- [x] WebSocket server for real-time notifications
- [x] Notification broadcasting on voice messages
- [x] Avatar upload and storage
- [x] All TypeScript types updated

### Frontend ✓
- [x] WebSocket hook for real-time notifications
- [x] Profile page with modern UI
- [x] Avatar upload with preview
- [x] Form validation and error handling
- [x] Integration with authentication
- [x] Profile data persistence
- [x] Header displays full name/avatar
- [x] Navigation to profile page

### Integration ✓
- [x] Real-time notification broadcasting
- [x] Voice message → notification flow
- [x] Multi-user role support
- [x] Profile data in all user contexts

## Quick Start

### 1. Install Dependencies

```bash
# Backend
cd api
npm install

# Frontend
cd web
npm install
```

### 2. Verify Database Schema

```bash
# Run verification script
node scripts/verify-user-schema.js
```

Expected: All profile columns present (full_name, email, phone, avatar_url)

### 3. Start Backend

```bash
cd api
npm start
```

Server should show:
```
API server listening on port 3002
WebSocket notification server ready on /ws-notifications
```

### 4. Verify Backend Health

```bash
# Check basic health
curl http://localhost:3002/health

# Check profile schema
curl http://localhost:3002/debug/profile-schema
```

Expected response from debug endpoint:
```json
{
  "status": "ok",
  "schemaFields": ["id", "username", "role", "departmentKey", "fullName", "email", "phone", "avatarUrl", ...],
  "sampleData": { ... },
  "totalUsers": 3,
  "websocketEnabled": true
}
```

### 5. Start Frontend

```bash
cd web
npm run dev
```

Open: http://localhost:5173

## Testing the System

### Test 1: User Profile Management

1. **Login** with any user (admin/admin123, supervisor/supervisor123, etc.)

2. **Navigate to Profile**:
   - Click "Profil" from the navigation menu
   - Or go to `/profile`

3. **Update Profile**:
   ```
   Full Name: John Doe
   Email: john@example.com
   Phone: +90 555 123 4567
   ```
   - Click "Değişiklikleri Kaydet"
   - Should see success message

4. **Upload Avatar**:
   - Click "Fotoğraf Seç"
   - Choose an image (< 5MB)
   - Preview should appear
   - Click "Fotoğrafı Yükle"
   - Avatar should update

5. **Verify Persistence**:
   - Refresh the page
   - Profile data should still be there
   - Logout and login again
   - Profile data should persist

### Test 2: Real-Time Notifications

#### Setup Two Users:

**User 1: Admin/Mayor**
```bash
# Create test mayor if needed
curl -X POST http://localhost:3002/auth/users \
  -H "Authorization: Bearer <admin-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testmayor",
    "password": "mayor123",
    "role": "mayor"
  }'
```

**User 2: Supervisor** (must have department assigned)
```bash
curl -X POST http://localhost:3002/auth/users \
  -H "Authorization: Bearer <admin-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "testsupervisor",
    "password": "super123",
    "role": "supervisor",
    "departmentKey": "1"
  }'
```

#### Test Flow:

1. **Open Two Browser Windows**:
   - Window A: Login as mayor/admin
   - Window B: Login as supervisor

2. **Check WebSocket Connections**:
   - Open DevTools → Console in both windows
   - Should see: `[ws] Connected to notification server`

3. **Send Voice Message**:
   - In Window A (mayor), go to "Sesli Talimat"
   - Select supervisor's department
   - Record and send message

4. **Verify Real-Time Notification**:
   - Window B (supervisor) should receive notification **immediately**
   - No 30-second polling delay
   - Console should show: `[ws] Received notification`
   - Notification bell should update instantly

### Test 3: Voice Messaging Flow

**Mayor → Supervisor:**
1. Login as mayor
2. Navigate to `/mayor-briefing`
3. Select department with supervisor
4. Record voice message
5. Send
6. Verify:
   - ✅ Message transcribed
   - ✅ Notification created
   - ✅ Supervisor receives real-time notification
   - ✅ Message in supervisor's inbox

**Admin → Supervisor:**
Same flow but from admin account.

**Supervisor Inbox:**
1. Login as supervisor
2. Navigate to "Ses Kutusu" (Voice Inbox)
3. Should see all voice messages for their department
4. Click message to play audio
5. Acknowledge message

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (React)                      │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ UserProfile  │  │   Header     │  │  Dashboard   │     │
│  │    Page      │  │  (Avatar)    │  │(Notifications)│     │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘     │
│         │                  │                  │              │
│  ┌──────▼──────────────────▼──────────────────▼────────┐   │
│  │          useAuth Hook (Profile Data)                 │   │
│  │      useNotifications Hook (WebSocket)               │   │
│  └──────┬───────────────────────────────────┬──────────┘   │
└─────────┼───────────────────────────────────┼──────────────┘
          │                                   │
          │ HTTP/REST                         │ WebSocket
          │                                   │
┌─────────▼───────────────────────────────────▼──────────────┐
│                     Backend (Express + WS)                  │
│                                                              │
│  ┌─────────────────┐        ┌──────────────────────┐       │
│  │  Auth Routes    │        │  WebSocket Server    │       │
│  │  /auth/profile  │        │  /ws-notifications   │       │
│  │  /profile/avatar│        │  (Token Auth)        │       │
│  └────────┬────────┘        └──────────┬───────────┘       │
│           │                            │                    │
│  ┌────────▼────────────────────────────▼───────────┐       │
│  │           Data Access Layer (DAL)                │       │
│  │  getUserById, updateUserProfile,                 │       │
│  │  createNotification, broadcastNotification       │       │
│  └────────┬─────────────────────────────────────────┘       │
└───────────┼──────────────────────────────────────────────────┘
            │
┌───────────▼──────────────────────────────────────────────────┐
│                     SQLite Database                           │
│                                                               │
│  users table:                                                 │
│  ┌────────────────────────────────────────────────┐          │
│  │ id, username, password_hash, role,             │          │
│  │ department_key, full_name, email, phone,       │          │
│  │ avatar_url, created_at, updated_at, ...        │          │
│  └────────────────────────────────────────────────┘          │
│                                                               │
│  notifications table:                                         │
│  ┌────────────────────────────────────────────────┐          │
│  │ id, user_id, title, message, type, priority,   │          │
│  │ is_read, created_at, ...                       │          │
│  └────────────────────────────────────────────────┘          │
└───────────────────────────────────────────────────────────────┘
```

## Key Files Modified/Created

### Backend
```
api/
├── src/
│   ├── config.ts                   # Added avatarsDir path
│   ├── types.d.ts                  # Added profile fields to User interface
│   ├── middleware/
│   │   └── authenticate.ts         # Updated to include profile fields
│   └── routes/
│       └── auth.ts                 # Added profile routes, updated types
├── server.js                       # WebSocket server, profile endpoints, DAL updates
└── package.json                    # Added 'ws' dependency

database/
└── workers.sql                     # Added profile columns to users table

scripts/
└── verify-user-schema.js           # NEW: Schema verification script
```

### Frontend
```
web/src/
├── hooks/
│   ├── useAuth.jsx                 # Updated normalizeUserProfile
│   └── useNotifications.jsx        # NEW: WebSocket hook
├── pages/
│   └── UserProfile.jsx             # NEW: Profile management page
├── components/
│   └── Header.jsx                  # Display full name/avatar
├── constants/
│   └── features.js                 # Added profile page route
└── App.jsx                         # Added UserProfile routing
```

### Documentation
```
docs/
├── USER_PROFILE_TESTING.md        # NEW: Comprehensive testing guide
└── USER_PROFILE_SETUP_COMPLETE.md # NEW: This file
```

## API Endpoints Reference

### Profile Management

**Get Current User Profile**
```
GET /auth/me
Authorization: Bearer <token>
```

**Update Own Profile**
```
PATCH /auth/profile
Authorization: Bearer <token>
Content-Type: application/json

{
  "fullName": "string",
  "email": "string",
  "phone": "string"
}
```

**Upload Avatar**
```
POST /profile/avatar
Authorization: Bearer <token>
Content-Type: application/json

{
  "imageBase64": "data:image/jpeg;base64,...",
  "imageMimeType": "image/jpeg"
}
```

**Get Avatar**
```
GET /profile/avatar/{filename}
```

### Admin-Only Endpoints

**List All Users**
```
GET /auth/users
Authorization: Bearer <admin-token>
```

**Create User with Profile**
```
POST /auth/users
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "username": "string",
  "password": "string",
  "role": "admin|supervisor|mayor",
  "departmentKey": "string (required for supervisor)",
  "fullName": "string (optional)",
  "email": "string (optional)",
  "phone": "string (optional)"
}
```

**Update User**
```
PATCH /auth/users/:id
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "role": "string (optional)",
  "password": "string (optional)",
  "departmentKey": "string (optional)",
  "fullName": "string (optional)",
  "email": "string (optional)",
  "phone": "string (optional)"
}
```

### WebSocket

**Connect**
```
ws://localhost:3002/ws-notifications?token=<jwt-token>
```

**Messages Received**
```json
// Connection success
{"type": "connected", "userId": 1}

// Notification
{
  "type": "notification",
  "payload": {
    "id": 123,
    "title": "Yeni Sesli Talimat",
    "message": "...",
    "type": "voice_message",
    "priority": "normal",
    "createdAt": "2025-10-12T...",
    "isRead": 0
  }
}

// Error
{"type": "error", "message": "Authentication failed"}
```

## Troubleshooting

### Issue: Profile fields not showing

**Check:**
1. Database migration ran: `node scripts/verify-user-schema.js`
2. Backend returns profile fields: `curl http://localhost:3002/debug/profile-schema`
3. Frontend normalizes data: Check `useAuth.jsx` → `normalizeUserProfile`

**Fix:**
```bash
# Restart backend to trigger migration
cd api
npm start
```

### Issue: WebSocket not connecting

**Check:**
1. `ws` package installed: `cd api && npm list ws`
2. Server logs show: "WebSocket notification server ready"
3. Browser console shows connection attempt
4. Token is valid and not expired

**Fix:**
```bash
# Install missing dependency
cd api
npm install ws

# Restart server
npm start
```

### Issue: Avatar upload fails

**Check:**
1. File size < 5MB
2. File type is image (JPEG, PNG, GIF, WebP)
3. Directory exists: `voice-messages/avatars/`
4. Permissions allow write

**Fix:**
```bash
# Create directory if missing
mkdir -p voice-messages/avatars

# Check permissions
ls -la voice-messages/
```

### Issue: Notifications delayed

**Check:**
1. WebSocket connected (DevTools → Network → WS tab)
2. Both users online and connected
3. No firewall blocking WebSocket

**Fallback:**
- System falls back to 60-second polling if WebSocket fails
- Check console for WebSocket errors

## Environment Variables

### Backend (`api/.env`)
```env
PORT=3002
JWT_SECRET=<your-secure-secret-minimum-16-chars>
GOOGLE_AI_API_KEY=<your-google-ai-api-key>
GOOGLE_AI_MODEL=gemini-2.0-flash
VOICE_MESSAGE_DIR=../voice-messages
```

### Frontend (`web/.env` or use defaults)
```env
VITE_API_BASE_URL=http://localhost:3002
```

## Success Indicators

When everything is working correctly, you should see:

✅ **Backend Console:**
```
API server listening on port 3002
WebSocket notification server ready on /ws-notifications
```

✅ **Frontend Console (after login):**
```
[ws] Connected to notification server
[ws] Authentication successful 1
```

✅ **Profile Page:**
- Displays current user info
- Forms are editable
- Updates save successfully
- Avatar uploads work
- Data persists after refresh

✅ **Real-Time Notifications:**
- Notifications appear within 1-2 seconds
- No 30-second delay
- WebSocket status in DevTools shows "Open"

## Next Steps

1. **Customize Profile Fields**: Add more fields if needed (address, bio, etc.)
2. **Avatar in More Places**: Display avatars in user lists, header, etc.
3. **Notification Preferences**: Let users configure which notifications they want
4. **Email/SMS Notifications**: Extend beyond in-app notifications
5. **Profile Completion**: Show percentage complete and prompt users

## Support

If you encounter issues:

1. Check this guide's troubleshooting section
2. Review `docs/USER_PROFILE_TESTING.md`
3. Run verification script: `node scripts/verify-user-schema.js`
4. Check API logs and browser console
5. Verify all dependencies installed

---

**Implementation Date:** October 2025  
**Version:** 1.0  
**Status:** ✅ Production Ready


