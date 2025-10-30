require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

const apiKey = process.env.GOOGLE_AI_API_KEY;

if (!apiKey) {
  console.log('❌ No API key found in .env');
  process.exit(1);
}

console.log('🔍 Testing different model names with your API key...\n');
console.log('API Key:', apiKey.substring(0, 20) + '...' + apiKey.substring(apiKey.length - 4));
console.log('');

const modelsToTest = [
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-1.0-pro',
  'gemini-2.0-flash-exp',
  'gemini-1.5-pro-latest',
  'gemini-1.5-flash-latest',
  'models/gemini-2.0-flash',
  'models/gemini-1.5-pro',
  'models/gemini-1.5-flash'
];

async function testModels() {
  const client = new GoogleGenerativeAI(apiKey);
  
  for (const modelName of modelsToTest) {
    try {
      console.log(`Testing: ${modelName}...`);
      const model = client.getGenerativeModel({ model: modelName });
      const result = await model.generateContent('test');
      const text = result.response.text();
      
      console.log(`✅ SUCCESS! This model works: ${modelName}\n`);
      console.log('Response:', text.substring(0, 50) + '...\n');
      console.log('═'.repeat(60));
      console.log('✅ UPDATE YOUR .env FILE:');
      console.log('═'.repeat(60));
      console.log(`GOOGLE_AI_MODEL=${modelName}`);
      console.log('═'.repeat(60));
      console.log('\nThen restart your API server:\n  1. Ctrl+C\n  2. cd api && npm start\n');
      return modelName;
    } catch (error) {
      console.log(`   ❌ Failed: ${error.message.substring(0, 80)}...\n`);
    }
  }
  
  console.log('\n⚠️  NO MODELS WORKED\n');
  console.log('Possible reasons:');
  console.log('1. API was just enabled - wait 5 minutes and run this again');
  console.log('2. API key needs to be recreated AFTER enabling the API');
  console.log('3. Billing not set up in Google Cloud Console\n');
  console.log('Solutions:');
  console.log('• Wait 5 minutes: node find-working-model.js');
  console.log('• Create new key: https://aistudio.google.com/app/apikey');
  console.log('• Check billing: https://console.cloud.google.com/billing\n');
}

testModels().catch(console.error);

