# Voice Message Integration Guide

## Overview

The voice message system enables users to record audio messages that are automatically transcribed and analyzed using Google's Gemini AI. The system supports three main features:

1. **Voice Messages** - Record audio, transcribe to text, analyze content, and route to departments
2. **Voice Commands** - Real-time speech recognition for quick dashboard actions
3. **Mayor Briefing** - Executive-level voice instruction system with AI analysis

## Architecture

### Backend Components

**API Endpoints:**
- `POST /voice-messages` - Upload and process audio recordings
- `GET /voice-messages/inbox` - View received messages (admin/supervisor)
- `GET /voice-messages/sent` - View sent messages (admin/mayor)
- `GET /voice-messages/:id/audio` - Stream audio file
- `POST /voice-messages/:id/acknowledge` - Mark message as read
- `POST /voice-commands/interpret` - Analyze voice commands with AI
- `GET /voice-messages/departments` - List available departments/regions

**Core Functions:**
- `transcribeAudioFile()` - Converts audio to text using Gemini
- `analyzeVoiceTranscript()` - Extracts summary, priority, actions from transcript
- `interpretVoiceCommand()` - Analyzes commands and suggests navigation

**Database:**
- `voice_messages` table stores recordings, transcripts, and analysis

### Frontend Components

**Pages:**
- `VoiceCommandCenter.jsx` - Real-time voice command interface using Web Speech API
- `MayorBriefing.jsx` - Record and submit voice instructions to departments
- `VoiceInbox.jsx` - View and manage received voice messages

## Setup Instructions

### 1. Configure Google AI API

Your API key is already configured in `api/.env`:

```env
GOOGLE_AI_API_KEY=AIzaSyDV3bkUxdVb7LCe7TE3cKRqwX9i1jwYk1U
GOOGLE_AI_MODEL=gemini-2.0-flash
```

**Optional Configuration:**
```env
# Override models for specific tasks
GOOGLE_AI_TRANSCRIPTION_MODEL=gemini-1.5-flash
GOOGLE_AI_ANALYSIS_MODEL=gemini-1.5-pro
GOOGLE_AI_FALLBACK_MODEL=gemini-pro

# Limits
MAX_VOICE_MESSAGE_BYTES=12582912  # 12MB default
VOICE_MESSAGE_DIR=../voice-messages  # Storage location
```

### 2. Install Dependencies

Ensure the Google AI SDK is installed:

```bash
cd api
npm install @google/generative-ai
```

The package is already in `package.json` but verify it's installed:
```json
{
  "dependencies": {
    "@google/generative-ai": "^0.6.0"
  }
}
```

### 3. Create Voice Messages Directory

The system stores audio files in a dedicated directory:

```bash
# From project root
mkdir -p voice-messages
```

Or set a custom path in `.env`:
```env
VOICE_MESSAGE_DIR=/path/to/secure/storage
```

### 4. Database Setup

The `voice_messages` table is automatically created on server startup with these fields:
- Audio storage path and mime type
- Transcription text
- AI analysis (summary, priority, tags)
- Status tracking (processing, completed, failed, acknowledged)
- Department routing
- Timestamps

### 5. User Permissions

Voice features are role-restricted:

| Feature | Admin | Supervisor | Mayor |
|---------|-------|------------|-------|
| Voice Commands | ✅ | ✅ | ✅ |
| Voice Messages (Send) | ✅ | ❌ | ✅ |
| Voice Messages (Inbox) | ✅ | ✅ | ❌ |
| Mayor Briefing | ❌ | ❌ | ✅ |

Update user roles in the `users` table as needed.

## Usage

### Voice Commands (All Roles)

1. Navigate to **Voice Command Center** from dashboard
2. Click **"Kaydı Başlat"** (Start Recording)
3. Speak your command in Turkish:
   - "Aktif vardiya raporunu çıkar"
   - "Filo durumunu göster"
   - "Yeni arıza kaydı oluştur"
4. Click **"Kaydı Bitir"** (Stop Recording)
5. AI analyzes command and suggests actions

**Technology:** Uses browser Web Speech API (Chrome/Edge recommended)

### Voice Messages (Mayor → Departments)

1. Mayor navigates to **Mayor Briefing** page
2. Select target department (Merkez, Yakutiye, Aziziye, Palandöken)
3. Click **"Kaydı Başlat"** to record audio instruction
4. Click **"Kaydı Bitir"** when done
5. Review audio preview
6. Click **"Talimatı Gönder"** to submit

**Backend Processing:**
- Audio saved to `voice-messages/` directory
- Gemini transcribes Turkish audio to text
- AI analyzes transcript for:
  - Summary (1-2 sentences)
  - Priority level (critical/high/medium/low)
  - Urgency score (0-100)
  - Recommended actions
  - Tags
- Message routed to department supervisor
- Supervisor sees message in **Voice Inbox**

### Voice Inbox (Admin/Supervisor)

1. Navigate to **Voice Inbox** from dashboard
2. View assigned voice messages
3. Click **"Ses Kaydını Yükle"** to stream audio
4. Listen to recording with HTML5 audio player
5. Read AI-generated transcript and analysis
6. Click **"Onayla"** to acknowledge message

## AI Model Selection

### Gemini 2.0 Flash (Current - Recommended)
- ✅ Latest model (2024)
- ✅ Fastest response time
- ✅ Excellent Turkish language support
- ✅ Cost-effective
- ✅ Supports audio, text, and multimodal inputs
- ✅ Best balance of speed and quality

### Gemini 1.5 Flash (Alternative)
- ✅ Fast transcription (<2 seconds for 30-second audio)
- ✅ Cost-effective
- ✅ Good accuracy for Turkish
- ✅ Stable and well-tested

### Gemini 1.5 Pro (High Quality Option)
- ✅ Higher quality analysis
- ✅ Better context understanding
- ❌ Slower response time
- ❌ Higher cost

To use Pro for analysis only:
```env
GOOGLE_AI_TRANSCRIPTION_MODEL=gemini-2.0-flash
GOOGLE_AI_ANALYSIS_MODEL=gemini-1.5-pro
```

### Gemini Pro (Legacy)
- Basic model, less capable than 1.5/2.0 series
- Fallback option if newer models unavailable

## Browser Compatibility

### Voice Commands (Web Speech API)
| Browser | Support | Notes |
|---------|---------|-------|
| Chrome | ✅ Full | Best experience |
| Edge | ✅ Full | Chromium-based |
| Firefox | ⚠️ Limited | May not work on all versions |
| Safari | ⚠️ Limited | iOS Safari has restrictions |

### Voice Messages (MediaRecorder API)
| Browser | Support | Format |
|---------|---------|--------|
| Chrome | ✅ Full | audio/webm |
| Edge | ✅ Full | audio/webm |
| Firefox | ✅ Full | audio/webm |
| Safari | ⚠️ Partial | audio/mp4 |

## Troubleshooting

### "GOOGLE_AI_API_KEY is not configured"

**Solution:** Ensure `.env` file exists in `api/` directory with:
```env
GOOGLE_AI_API_KEY=AIzaSyDV3bkUxdVb7LCe7TE3cKRqwX9i1jwYk1U
```

Restart the API server after adding the key.

### "Google Generative AI SDK is not installed"

**Solution:**
```bash
cd api
npm install @google/generative-ai
npm start
```

### "Mikrofon erişimi sağlanamadı"

**Solution:** 
- Grant microphone permissions in browser
- Use HTTPS (browsers block mic on HTTP)
- For localhost development, HTTP is allowed

### Audio files not saving

**Solution:**
```bash
# Create directory
mkdir voice-messages

# Check permissions
chmod 755 voice-messages
```

Ensure the API process has write permissions to the directory.

### Transcription returns empty/incorrect text

**Possible causes:**
- Audio format not supported (try audio/webm)
- Audio file corrupted or too short
- Background noise interference
- API quota exceeded (check Google AI Studio console)

**Solution:**
- Use Chrome/Edge browsers for best codec support
- Ensure clear audio recording
- Check API key quotas at https://ai.google.dev/

### "Voice message status: failed"

Check API server logs for specific error. Common issues:
- Google AI API quota exceeded
- Network timeout (audio file too large)
- Invalid audio format

Increase timeout if needed:
```env
MAX_VOICE_MESSAGE_BYTES=20971520  # 20MB
```

## API Rate Limits

**Google AI Free Tier:**
- 60 requests per minute
- 1,500 requests per day

**Recommendations:**
- Implement client-side recording duration limits
- Consider upgrading to paid tier for production
- Cache analysis results when possible

## Security Considerations

1. **Audio Storage**
   - Files saved to `voice-messages/` directory
   - Not served via static file middleware
   - Only accessible through authenticated `/voice-messages/:id/audio` endpoint
   - Consider encrypting sensitive recordings

2. **API Key Protection**
   - Never commit `.env` to version control
   - Rotate API key if exposed
   - Use secrets manager in production (AWS Secrets Manager, etc.)

3. **Access Control**
   - Endpoints protected by JWT authentication
   - Role-based authorization enforced
   - Supervisors can only access messages assigned to them

4. **Data Retention**
   - No automatic cleanup implemented
   - Consider implementing retention policy:
     ```javascript
     // Pseudocode: Delete voice messages older than 90 days
     DELETE FROM voice_messages 
     WHERE created_at < date('now', '-90 days')
     ```

## Performance Optimization

### Recommended Configuration

For development:
```env
GOOGLE_AI_MODEL=gemini-1.5-flash
MAX_VOICE_MESSAGE_BYTES=12582912
```

For production (high volume):
```env
GOOGLE_AI_TRANSCRIPTION_MODEL=gemini-1.5-flash  # Fast transcription
GOOGLE_AI_ANALYSIS_MODEL=gemini-1.5-pro         # Quality analysis
MAX_VOICE_MESSAGE_BYTES=10485760                # 10MB limit
```

### Client-Side Optimizations

**MayorBriefing.jsx** already implements:
- Blob to base64 conversion
- Audio format detection
- Automatic stream cleanup

**VoiceCommandCenter.jsx** optimizations:
- Debounced AI analysis (waits for final transcript)
- AbortController for canceling stale requests
- Continuous speech recognition

## Testing

### Manual Testing Checklist

1. **Voice Commands:**
   - [ ] Start/stop recording works
   - [ ] Transcript displays correctly
   - [ ] AI analysis returns valid JSON
   - [ ] Suggested actions shown
   
2. **Voice Messages:**
   - [ ] Department selection populated
   - [ ] Audio recording captures sound
   - [ ] Preview audio plays back
   - [ ] Submission succeeds
   - [ ] Transcription accurate
   - [ ] Analysis summary generated
   
3. **Voice Inbox:**
   - [ ] Messages listed for assigned supervisors
   - [ ] Audio streaming works
   - [ ] Transcript displayed
   - [ ] Acknowledge updates status

### API Testing with curl

**Submit voice message:**
```bash
# Convert audio to base64
base64 -i recording.webm > audio.txt

# Send request
curl -X POST http://localhost:3002/voice-messages \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "departmentKey": "1",
    "departmentLabel": "Merkez",
    "audioBase64": "'$(cat audio.txt)'",
    "audioMimeType": "audio/webm"
  }'
```

**Get inbox:**
```bash
curl http://localhost:3002/voice-messages/inbox \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Interpret command:**
```bash
curl -X POST http://localhost:3002/voice-commands/interpret \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "transcript": "Aktif vardiya raporunu çıkar"
  }'
```

## Future Enhancements

- [ ] Real-time streaming transcription (Gemini Live API when available)
- [ ] Multi-language support beyond Turkish
- [ ] Voice biometrics for authentication
- [ ] Automatic message prioritization and routing
- [ ] Integration with notification system
- [ ] Audio compression before upload
- [ ] Offline recording with sync later
- [ ] Voice message threading/conversations
- [ ] Export transcripts to PDF reports

## Support

For issues or questions:
1. Check server logs: `api/server.js` console output
2. Verify API key is valid at https://ai.google.dev/
3. Test microphone: https://mictests.com/
4. Review browser console for client-side errors

## References

- [Google Gemini API Documentation](https://ai.google.dev/docs)
- [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)
- [MediaRecorder API](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder)

