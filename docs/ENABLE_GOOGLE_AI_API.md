# Enable Google Generative Language API

## ⚠️ Problem

You have an API key but it returns:
```
[404 Not Found] models/gemini-1.5-flash is not found
```

This means the API key exists but **Generative Language API is not enabled** for your project.

## ✅ Solution: Enable the API (5 minutes)

### Step 1: Go to Google Cloud Console

🔗 **https://console.cloud.google.com/apis/library/generativelanguage.googleapis.com**

### Step 2: Select Your Project

In the top dropdown, select the project where you created the API key.

### Step 3: Click "ENABLE"

You'll see a blue "ENABLE" button. Click it.

### Step 4: Wait 1-2 Minutes

The API needs to propagate. Give it a minute or two.

### Step 5: Test the API Key

```bash
cd api
node -e "require('dotenv').config(); const { GoogleGenerativeAI } = require('@google/generative-ai'); const client = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY); const model = client.getGenerativeModel({ model: 'gemini-pro' }); model.generateContent('test').then(() => console.log('✅ Working!')).catch(e => console.error('❌ Error:', e.message));"
```

Expected output: `✅ Working!`

### Step 6: Update .env Model Name

Once it works, test which model name to use:

```bash
cd api
node test-voice-ai-only.js
```

Update `api/.env` with the working model:
```env
GOOGLE_AI_MODEL=gemini-2.0-flash  # Latest recommended model
```

### Step 7: Restart API Server

```bash
# Stop the server (Ctrl+C in the terminal)
cd api
npm start
```

## 🎯 Alternative: Use AI Studio Directly

If Cloud Console is confusing, use AI Studio:

1. Go to: **https://aistudio.google.com/app/apikey**
2. Click your API key
3. Look for "Enable API" or "Activate" button
4. Click it

## 🧪 Test Voice Features

### Test 1: Voice Command (Browser → Text → AI)

1. Start web app: `cd web && npm run dev`
2. Go to **Voice Command Center**
3. Click "Kaydı Başlat"
4. Say in Turkish: "Aktif vardiya raporunu çıkar"
5. Click "Kaydı Bitir"
6. **You should see AI analysis** ✅

### Test 2: Voice Message (Audio → Transcribe → AI)

1. Go to **Mayor Briefing** (if you have mayor role)
2. Select a department
3. Click "Kaydı Başlat"
4. Speak a Turkish instruction
5. Click "Kaydı Bitir"
6. Click "Talimatı Gönder"
7. **You should see transcription + AI summary** ✅

## 🔍 Troubleshooting

### "API key not valid"
- Key might be restricted. Check restrictions in Cloud Console
- Might be for different project

### "Quota exceeded"
- Free tier: 60 requests/minute
- Check: https://console.cloud.google.com/apis/api/generativelanguage.googleapis.com/quotas

### "Authentication failed"  
- Copy the key again, might have extra spaces
- Create a new unrestricted key

### Still not working?
- Try creating a **completely new project** in Cloud Console
- Create API key in that new project
- Enable Generative Language API for new project

## 📞 Quick Help Links

- **Create API Key**: https://aistudio.google.com/app/apikey
- **Enable API**: https://console.cloud.google.com/apis/library/generativelanguage.googleapis.com
- **Check Quotas**: https://console.cloud.google.com/apis/api/generativelanguage.googleapis.com/quotas
- **Documentation**: https://ai.google.dev/docs

## 🎓 Understanding the Workflow

### Voice Command Center (Web Speech API)

```
┌─────────────────────────────────────────────┐
│  User Speaks: "Show fleet status"          │
└──────────────────┬──────────────────────────┘
                   │
         ┌─────────▼──────────┐
         │  Browser            │
         │  Web Speech API     │
         │  (Chrome built-in)  │
         └─────────┬──────────┘
                   │ Text: "Show fleet status"
                   │
         ┌─────────▼──────────┐
         │  API Server         │
         │  /voice-commands/   │
         │  interpret          │
         └─────────┬──────────┘
                   │
         ┌─────────▼──────────┐
         │  Google Gemini AI   │ ← NEEDS API KEY
         │  Analyzes intent    │
         └─────────┬──────────┘
                   │
         ┌─────────▼──────────┐
         │  Response:          │
         │  {                  │
         │    title: "Fleet"   │
         │    action: "nav"    │
         │    page: "fleet"    │
         │  }                  │
         └─────────────────────┘
```

### Voice Messages (Full Audio Processing)

```
┌─────────────────────────────────────────────┐
│  User Speaks: "Merkez bölgesi temizlenecek" │
└──────────────────┬──────────────────────────┘
                   │
         ┌─────────▼──────────┐
         │  Browser            │
         │  MediaRecorder API  │
         │  Records audio      │
         └─────────┬──────────┘
                   │ Audio file (base64)
                   │
         ┌─────────▼──────────┐
         │  API Server         │
         │  /voice-messages    │
         │  Saves audio file   │
         └─────────┬──────────┘
                   │
         ┌─────────▼──────────┐
         │  Google Gemini AI   │ ← NEEDS API KEY
         │  Step 1: Transcribe │
         │  Audio → Text       │
         └─────────┬──────────┘
                   │ Text: "Merkez bölgesi temizlenecek"
                   │
         ┌─────────▼──────────┐
         │  Google Gemini AI   │ ← NEEDS API KEY
         │  Step 2: Analyze    │
         │  Extract:           │
         │  - Summary          │
         │  - Priority         │
         │  - Actions          │
         └─────────┬──────────┘
                   │
         ┌─────────▼──────────┐
         │  Saved to DB:       │
         │  - Transcription    │
         │  - AI Summary       │
         │  - Recommended      │
         │    actions          │
         └─────────────────────┘
```

## 💡 Key Difference

- **Voice Command Center**: Uses browser's speech recognition (FREE, no API needed for voice→text)
- **Voice Messages**: Uses Gemini for both transcription AND analysis (API needed for both)

Both need Google AI API for the **analysis step**, but Voice Command Center doesn't need it for transcription!

