# Voice Integration Quick Start

## ✅ Setup Complete!

Your voice message integration is now configured and ready to use.

## What Was Configured

1. **Google AI API Key** - Added to `api/.env`
   ```env
   GOOGLE_AI_API_KEY=AIzaSyDV3bkUxdVb7LCe7TE3cKRqwX9i1jwYk1U
   GOOGLE_AI_MODEL=gemini-1.5-flash
   ```

2. **Dependencies** - Already installed in `api/package.json`:
   ```json
   "@google/generative-ai": "^0.6.0"
   ```

3. **Storage Directory** - `voice-messages/` created for audio files

4. **Documentation** - Complete guide at `docs/VOICE_INTEGRATION_GUIDE.md`

## Quick Test

### 1. Start the API Server

```bash
cd api
npm start
```

The server should start without warnings about Google AI SDK.

### 2. Start the Web Dashboard

```bash
cd web
npm run dev
```

### 3. Test Voice Commands

1. Login to dashboard (default admin credentials)
2. Navigate to **Voice Command Center**
3. Click **"Kaydı Başlat"** (Start Recording)
4. Say in Turkish: *"Aktif vardiya raporunu çıkar"*
5. Click **"Kaydı Bitir"** (Stop Recording)
6. Watch AI analyze and suggest actions

**Requirements:**
- Chrome or Edge browser (best support)
- Microphone permission granted
- Internet connection for AI processing

### 4. Test Voice Messages (Mayor Role)

If you have a mayor role user:
1. Navigate to **Mayor Briefing**
2. Select a department
3. Record a voice instruction
4. Submit and watch transcription + analysis

### 5. Test Voice Inbox (Supervisor Role)

If you have a supervisor role user:
1. Navigate to **Voice Inbox**
2. View received messages
3. Play audio recordings
4. Read AI transcripts
5. Acknowledge messages

## Features Overview

### 🎤 Voice Commands
- **Real-time speech recognition** using Web Speech API
- **AI-powered command interpretation** with Gemini
- **Smart navigation suggestions**
- Works on: Dashboard, Fleet, Personnel, Reports

### 📨 Voice Messages  
- **Audio recording** via MediaRecorder API
- **Automatic transcription** to Turkish text
- **AI analysis** extracts summary, priority, actions
- **Department routing** to supervisors

### 📥 Voice Inbox
- **Receive and manage** voice instructions
- **Stream audio** playback
- **Read transcripts** and analysis
- **Acknowledge** and track status

## Architecture Flow

```
[User Records Audio] 
    ↓
[Browser sends base64 to API]
    ↓
[API saves to voice-messages/]
    ↓
[Gemini transcribes audio → text]
    ↓
[Gemini analyzes text → summary/actions]
    ↓
[Save to database]
    ↓
[Route to supervisor inbox]
```

## Supported Roles

| Feature | Admin | Supervisor | Mayor |
|---------|-------|------------|-------|
| Voice Commands | ✅ | ✅ | ✅ |
| Send Voice Messages | ✅ | ❌ | ✅ |
| Voice Inbox | ✅ | ✅ | ❌ |

## Browser Requirements

**Recommended:** Chrome 80+ or Edge 80+

**Voice Commands (Web Speech API):**
- ✅ Chrome/Edge (full support)
- ⚠️ Firefox (limited)
- ⚠️ Safari (limited)

**Voice Messages (MediaRecorder):**
- ✅ Chrome/Edge/Firefox
- ⚠️ Safari (partial)

## Troubleshooting

### "Google AI SDK not installed"
```bash
cd api
npm install @google/generative-ai
npm start
```

### "Microphone permission denied"
- Check browser permissions
- Use HTTPS (localhost is OK)
- Try Chrome/Edge

### "Transcription failed"
- Check API key is valid
- Verify internet connection
- Ensure audio/webm format
- Check Google AI quotas

### "Voice messages directory not found"
```bash
mkdir voice-messages
```

## API Quotas (Free Tier)

- **60 requests/minute**
- **1,500 requests/day**

For production, consider upgrading to paid tier.

## Next Steps

1. ✅ Test all three voice features
2. ✅ Create supervisor users to test inbox
3. ✅ Review `VOICE_INTEGRATION_GUIDE.md` for advanced config
4. ✅ Set up audio retention policy
5. ✅ Configure production secrets manager

## Support

- **Full Documentation**: `docs/VOICE_INTEGRATION_GUIDE.md`
- **API Logs**: Check terminal where `npm start` is running
- **Browser Console**: Check for JavaScript errors
- **Test API Key**: https://ai.google.dev/

---

**Status**: 🟢 Ready to Use

Your voice integration is fully configured. Start the servers and test the features!

