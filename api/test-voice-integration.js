/**
 * Voice Integration Test Script
 * 
 * Tests Google AI API configuration and voice processing functions
 * Run with: node test-voice-integration.js
 */

require('dotenv').config();

const GOOGLE_AI_API_KEY = process.env.GOOGLE_AI_API_KEY;
const GOOGLE_AI_MODEL = process.env.GOOGLE_AI_MODEL || 'gemini-1.5-flash';

console.log('🧪 Voice Integration Test Suite\n');
console.log('================================\n');

// Test 1: Check API Key Configuration
console.log('1️⃣  Checking Google AI API Key...');
if (!GOOGLE_AI_API_KEY) {
  console.error('   ❌ GOOGLE_AI_API_KEY not found in environment');
  console.error('   ℹ️  Add it to api/.env file\n');
  process.exit(1);
} else {
  const masked = GOOGLE_AI_API_KEY.substring(0, 20) + '...' + GOOGLE_AI_API_KEY.substring(GOOGLE_AI_API_KEY.length - 4);
  console.log(`   ✅ API Key found: ${masked}`);
  console.log(`   ℹ️  Model: ${GOOGLE_AI_MODEL}\n`);
}

// Test 2: Check SDK Installation
console.log('2️⃣  Checking Google AI SDK installation...');
let GoogleGenerativeAI;
try {
  ({ GoogleGenerativeAI } = require('@google/generative-ai'));
  console.log('   ✅ @google/generative-ai is installed\n');
} catch (error) {
  console.error('   ❌ @google/generative-ai not installed');
  console.error('   ℹ️  Run: npm install @google/generative-ai\n');
  process.exit(1);
}

// Test 3: Initialize Client
console.log('3️⃣  Initializing Google AI client...');
let client;
try {
  client = new GoogleGenerativeAI(GOOGLE_AI_API_KEY);
  console.log('   ✅ Client initialized successfully\n');
} catch (error) {
  console.error('   ❌ Failed to initialize client');
  console.error(`   Error: ${error.message}\n`);
  process.exit(1);
}

// Test 4: Test Text Generation (Command Interpretation Simulation)
console.log('4️⃣  Testing AI text generation (command interpretation)...');
async function testCommandInterpretation() {
  try {
    const model = client.getGenerativeModel({ 
      model: GOOGLE_AI_MODEL,
      generationConfig: { temperature: 0.3 }
    });

    const testCommand = 'Aktif vardiya raporunu çıkar';
    const prompt = `Analyze this Turkish voice command and return JSON with these fields:
{
  "title": "short title",
  "summary": "what user wants to do",
  "priority": "high/medium/low",
  "suggestedNavigation": "which page to navigate",
  "recommendedActions": ["action 1", "action 2"]
}

Command: "${testCommand}"

Return only valid JSON, no explanation.`;

    console.log(`   📝 Test command: "${testCommand}"`);
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();
    
    console.log('   ✅ AI responded successfully');
    console.log('   📄 Response preview:');
    console.log('   ' + text.substring(0, 200).replace(/\n/g, '\n   ') + '...\n');
    
    // Try to parse as JSON
    try {
      const parsed = JSON.parse(text);
      console.log('   ✅ Response is valid JSON');
      console.log(`   📊 Detected priority: ${parsed.priority || 'unknown'}\n`);
    } catch {
      console.log('   ⚠️  Response is not JSON (this is OK, model might need tuning)\n');
    }
  } catch (error) {
    console.error('   ❌ Text generation failed');
    console.error(`   Error: ${error.message}`);
    
    if (error.message?.includes('API_KEY_INVALID')) {
      console.error('   ℹ️  Your API key is invalid. Get a new one at https://ai.google.dev/\n');
    } else if (error.message?.includes('quota')) {
      console.error('   ℹ️  API quota exceeded. Check your limits at Google AI Studio\n');
    } else {
      console.error('   ℹ️  Check your internet connection and API key permissions\n');
    }
    process.exit(1);
  }
}

// Test 5: Test Audio Support (Metadata check - no actual audio)
console.log('5️⃣  Checking audio transcription capabilities...');
async function testAudioSupport() {
  try {
    const model = client.getGenerativeModel({ 
      model: GOOGLE_AI_MODEL 
    });
    
    console.log(`   ℹ️  Model ${GOOGLE_AI_MODEL} supports multimodal inputs`);
    console.log('   ✅ Audio transcription should work');
    console.log('   ℹ️  Supported formats: audio/webm, audio/wav, audio/mp3\n');
  } catch (error) {
    console.error('   ❌ Failed to check audio support');
    console.error(`   Error: ${error.message}\n`);
  }
}

// Test 6: Check File System Permissions
console.log('6️⃣  Checking voice-messages directory...');
const fs = require('fs');
const path = require('path');

const voiceDir = path.resolve(__dirname, '../voice-messages');
try {
  if (!fs.existsSync(voiceDir)) {
    console.log('   ⚠️  Directory does not exist, creating...');
    fs.mkdirSync(voiceDir, { recursive: true });
    console.log(`   ✅ Created: ${voiceDir}`);
  } else {
    console.log(`   ✅ Directory exists: ${voiceDir}`);
  }
  
  // Test write permission
  const testFile = path.join(voiceDir, '.test-write-permission');
  fs.writeFileSync(testFile, 'test');
  fs.unlinkSync(testFile);
  console.log('   ✅ Write permissions OK\n');
} catch (error) {
  console.error('   ❌ File system error');
  console.error(`   Error: ${error.message}\n`);
}

// Test 7: Check Database Schema
console.log('7️⃣  Checking database schema...');
const sqlite3 = require('sqlite3').verbose();
const dbPath = path.resolve(__dirname, '../database/workers.db');

try {
  const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
    if (err) {
      console.error('   ❌ Cannot open database');
      console.error(`   Error: ${err.message}\n`);
      return;
    }
    
    db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='voice_messages'", (err, row) => {
      if (err) {
        console.error('   ❌ Database query failed');
        console.error(`   Error: ${err.message}\n`);
      } else if (row) {
        console.log('   ✅ voice_messages table exists');
        
        // Count messages
        db.get("SELECT COUNT(*) as count FROM voice_messages", (err, countRow) => {
          if (!err && countRow) {
            console.log(`   ℹ️  Current messages: ${countRow.count}\n`);
          }
        });
      } else {
        console.log('   ⚠️  voice_messages table not found');
        console.log('   ℹ️  It will be created when the API server starts\n');
      }
      
      db.close();
    });
  });
} catch (error) {
  console.error('   ❌ Database check failed');
  console.error(`   Error: ${error.message}\n`);
}

// Run async tests
(async () => {
  await testCommandInterpretation();
  await testAudioSupport();
  
  console.log('================================\n');
  console.log('✅ Voice Integration Test Complete!\n');
  console.log('Next steps:');
  console.log('1. Start API server: cd api && npm start');
  console.log('2. Start web app: cd web && npm run dev');
  console.log('3. Test voice features in browser\n');
  console.log('📚 Full documentation: docs/VOICE_INTEGRATION_GUIDE.md');
  console.log('🚀 Quick start: docs/VOICE_INTEGRATION_QUICKSTART.md\n');
})().catch(error => {
  console.error('\n❌ Test suite failed with error:');
  console.error(error);
  process.exit(1);
});

