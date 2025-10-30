require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

const client = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY);
const model = client.getGenerativeModel({ model: 'gemini-pro' });

console.log('🧪 Testing Voice AI with enabled API...\n');

model.generateContent('Analyze this Turkish command: Aktif vardiya raporunu göster')
  .then(result => {
    const text = result.response.text();
    console.log('✅✅✅ SUCCESS! API IS WORKING! ✅✅✅\n');
    console.log('AI Response:', text.substring(0, 200) + '...\n');
    console.log('🎉 Voice analysis is ready!\n');
    console.log('📝 Next step:');
    console.log('   1. Stop your API server (Ctrl+C)');
    console.log('   2. Run: cd api && npm start');
    console.log('   3. Test voice features in browser\n');
  })
  .catch(error => {
    console.error('❌ Still not working:', error.message, '\n');
    console.log('💡 The API was just enabled. Wait 2-3 minutes and try again.');
    console.log('   Run: node test-api-quick.js\n');
  });

