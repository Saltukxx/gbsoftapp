# Authentication System Testing Guide

## Quick Start

Follow these steps to test all the new authentication system enhancements.

## Prerequisites

1. API server running on port 3002
2. Frontend dev server running on port 5173
3. Test user account (e.g., admin/admin123)

## Test Scenarios

### 1. Enhanced Login Page 🎨

#### Test Password Visibility Toggle

1. Navigate to `http://localhost:5173/login`
2. Enter username: `admin`
3. Enter password: `admin123`
4. **Click the eye icon** in password field
5. ✅ Password should become visible
6. **Click eye icon again**
7. ✅ Password should hide again

#### Test Remember Me

1. On login page
2. **Check "Beni Hatırla"** checkbox
3. Enter credentials and login
4. Open browser DevTools → Application → Local Storage
5. ✅ Should see `ebbapp-remember` key with value `"true"`

#### Test Error Handling

1. On login page
2. Enter username: `admin`
3. Enter wrong password: `wrong123`
4. Click "Giriş Yap"
5. ✅ Should see error message with icon: "Invalid credentials."
6. ✅ Form should not clear username
7. ✅ Loading spinner should show during request

#### Test UI Elements

1. Check animated background gradients
2. ✅ Should see moving gradient orbs
3. Check form inputs have icons
4. ✅ Username field has person icon
5. ✅ Password field has lock icon
6. Check footer links exist
7. ✅ "Kayıt Olun" button visible
8. ✅ "Gizlilik" and "Koşullar" links visible
9. ✅ "Güvenli Bağlantı" indicator at bottom

### 2. Login History Dashboard 📊

#### Access the Page

1. Login successfully
2. Navigate to `/profile` or click "Profil" in navigation
3. **Click "Giriş Geçmişi"** quick action button
4. ✅ Should navigate to Login History page

**OR**

1. Navigate directly to `/login-history`
2. ✅ Should show activity dashboard

#### Check Statistics Cards

1. At top of page, verify 5 statistic cards:
   - ✅ **Toplam** - Total events count
   - ✅ **Başarılı** - Green card with successful count
   - ✅ **Başarısız** - Red card with failed count
   - ✅ **Giriş** - Login count
   - ✅ **Çıkış** - Logout count

#### Review Activity Timeline

1. Scroll to "Aktivite Günlüğü" section
2. ✅ Should see list of recent events
3. For each event, verify:
   - ✅ Icon (green checkmark for success, red X for failure)
   - ✅ Event type label (Giriş/Çıkış/Başarısız Giriş)
   - ✅ Timestamp (formatted in Turkish)
   - ✅ Status badge (Başarılı/Başarısız)
   - ✅ IP address displayed
   - ✅ Device icon (📱 or 💻)
   - ✅ Browser name

#### Test Limit Selector

1. Find dropdown at top right showing "Son 50"
2. **Change to "Son 20"**
3. ✅ Should reload and show only 20 events
4. **Change to "Son 100"**
5. ✅ Should reload and show up to 100 events

#### Test Refresh Button

1. **Click refresh icon** button next to limit selector
2. ✅ Button should show spinning animation
3. ✅ Data should reload

#### Check Security Tips

1. Scroll to bottom of page
2. ✅ Should see blue security tips box
3. ✅ Should contain 4 security recommendations

#### Test Back Navigation

1. **Click "Geri Dön"** button at top left
2. ✅ Should navigate back to dashboard

### 3. Profile Page Integration 🔗

#### Access Profile

1. Login as any user
2. Navigate to `/profile`
3. ✅ Profile page should load

#### Check Quick Actions

1. Scroll to left sidebar
2. Find "Quick Actions" section (below avatar and role)
3. ✅ Should see 2 buttons:
   - **Giriş Geçmişi** (with clock icon)
   - **Şifre Değiştir** (with lock icon)

#### Test Login History Link

1. **Click "Giriş Geçmişi"** button
2. ✅ Should navigate to `/login-history`
3. ✅ Should show your activity dashboard

### 4. Create Test Data 🧪

To test with more data, create some login events:

#### Generate Successful Logins

1. Logout from application
2. Login again
3. Repeat 5-10 times
4. Check login history
5. ✅ Should see all successful login events

#### Generate Failed Logins

1. Logout from application
2. Try to login with **wrong password**
3. Repeat 3-5 times
4. Then login correctly
5. Check login history
6. ✅ Should see failed attempts marked in red
7. ✅ Failed attempts should show "Invalid password" or similar message

#### Generate Logout Events

1. Login
2. Logout immediately
3. Repeat several times
4. Check login history
5. ✅ Should see logout events with amber icon
6. ✅ Logout events should have their own badge

### 5. Multi-Device Testing 🌐

#### Test Device Detection

**Option A: Use Different Browsers**
1. Login from Chrome
2. Check login history
3. ✅ Should show "💻 Masaüstü" and "Chrome"

4. Login from Firefox
5. Check login history
6. ✅ Should show "💻 Masaüstü" and "Firefox"

**Option B: Mobile Device**
1. Login from mobile phone browser
2. Check login history from desktop
3. ✅ Should show "📱 Mobil Cihaz"

#### Test IP Address Tracking

1. Check several login events
2. ✅ Should all show same IP if from same network
3. If using VPN or different network:
4. ✅ Should show different IP addresses

### 6. Role-Based Access 👥

#### Test as Admin

1. Login as admin
2. Navigate to login history
3. ✅ Can see own history
4. Navigate to `/auth/users` (if endpoint exists)
5. ✅ Can request any user's history via API

#### Test as Supervisor

1. Login as supervisor
2. Navigate to login history
3. ✅ Can see own history
4. Try to access another user's history via API
5. ✅ Should be denied or only show own data

#### Test as Mayor

1. Login as mayor
2. Navigate to login history
3. ✅ Can see own history
4. Check profile page
5. ✅ Quick actions available

### 7. Responsive Design 📱

#### Test Mobile Layout

1. Open DevTools (F12)
2. Toggle device emulation (Ctrl+Shift+M)
3. Select iPhone or Android device
4. Test login page:
   - ✅ Form should be full width
   - ✅ Buttons should be touch-friendly
   - ✅ All elements visible without scrolling issues

5. Test login history:
   - ✅ Statistics should stack vertically or scroll horizontally
   - ✅ Timeline events should be readable
   - ✅ All information accessible

#### Test Tablet Layout

1. Select iPad or tablet size
2. Test all pages
3. ✅ Should have optimized layout between mobile and desktop

### 8. API Testing 🔧

#### Manual API Test

**Get Login Events:**
```bash
# Get your user token first (from DevTools → Application → Local Storage)
TOKEN="your-jwt-token-here"

# Fetch login history
curl -X GET "http://localhost:3002/auth/users/1/login-events?limit=50" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json"
```

Expected Response:
```json
[
  {
    "id": 123,
    "userId": 1,
    "eventType": "login",
    "eventAt": "2025-10-12T10:30:00.000Z",
    "ipAddress": "::1",
    "userAgent": "Mozilla/5.0...",
    "success": 1,
    "message": null
  }
]
```

#### Test Rate Limiting

1. Attempt to login with wrong password 10 times quickly
2. Check response after several attempts
3. ✅ Should eventually get rate limit error
4. Wait 15 minutes or restart server
5. ✅ Should be able to try again

### 9. Performance Testing ⚡

#### Page Load Times

1. Open DevTools → Network tab
2. Navigate to login history
3. Check:
   - ✅ Page loads in < 1 second
   - ✅ API request completes quickly
   - ✅ No console errors

#### Animation Performance

1. Navigate to login page
2. Open DevTools → Performance tab
3. Record performance
4. Interact with page
5. Stop recording
6. ✅ FPS should stay above 30
7. ✅ No significant jank or lag

### 10. Security Testing 🔒

#### Check Token Storage

1. Login successfully
2. Open DevTools → Application → Local Storage
3. ✅ Should see `ebbapp-token` with JWT
4. ✅ Should see `ebbapp-user` with user object
5. Logout
6. ✅ Both keys should be removed

#### Check Protected Routes

1. Without logging in, try to access `/profile`
2. ✅ Should redirect to `/login`
3. Try to access `/login-history`
4. ✅ Should redirect to `/login`

#### Check Authorization Header

1. Login successfully
2. Open DevTools → Network tab
3. Make any authenticated request (navigate to login history)
4. Click on the request
5. Check Headers tab
6. ✅ Should see `Authorization: Bearer <token>`

## Known Issues / Expected Behavior

### Local IP Address
- **Expected:** IP shows as `::1` or `127.0.0.1` on localhost
- **Production:** Will show real IP addresses

### Device Detection
- **Limited:** Basic detection based on user agent string
- **Future:** Can be enhanced with more sophisticated libraries

### Remember Me
- **Current:** Stores preference only
- **Future:** Can extend token expiry time

## Troubleshooting

### Login History Shows No Data

**Problem:** Activity timeline is empty

**Solutions:**
1. Verify user has logged in before
2. Check API endpoint is working:
   ```
   GET http://localhost:3002/auth/users/:id/login-events
   ```
3. Check browser console for errors
4. Verify token is valid

### Statistics Show Zero

**Problem:** All counts are 0

**Solutions:**
1. Generate test data by logging in/out
2. Check database has `user_login_events` table
3. Verify API returns data

### Password Toggle Not Working

**Problem:** Eye icon doesn't toggle visibility

**Solutions:**
1. Check JavaScript console for errors
2. Verify React is running
3. Clear browser cache
4. Check input type changes between "password" and "text"

### Animations Are Laggy

**Problem:** Page animations stutter

**Solutions:**
1. Close other browser tabs
2. Disable browser extensions
3. Check CPU usage
4. Update graphics drivers

## Success Criteria

After completing all tests, you should have verified:

- ✅ Enhanced login page works with all new features
- ✅ Login history displays comprehensive data
- ✅ Statistics calculate correctly
- ✅ All links and navigation function
- ✅ Role-based access is enforced
- ✅ Responsive design works on all devices
- ✅ API endpoints return expected data
- ✅ Security measures are in place
- ✅ Performance is acceptable
- ✅ No console errors or warnings

## Reporting Issues

If you find any issues during testing:

1. **Note the steps to reproduce**
2. **Check browser console for errors**
3. **Check network tab for failed requests**
4. **Document expected vs actual behavior**
5. **Include screenshots if visual issue**

## Next Steps

After successful testing:

1. Deploy to staging environment
2. Conduct user acceptance testing
3. Monitor for any issues
4. Plan for future enhancements
5. Update user documentation
6. Train users on new features

---

**Happy Testing! 🎉**


