require('dotenv').config();

const { GoogleGenerativeAI } = require('@google/generative-ai');
const client = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY);

console.log('\n🔍 Checking available Gemini models...\n');

(async () => {
  try {
    const models = await client.listModels();
    
    console.log('✅ Available models:\n');
    models.forEach((model, index) => {
      console.log(`${index + 1}. ${model.name}`);
      if (model.supportedGenerationMethods) {
        console.log(`   Methods: ${model.supportedGenerationMethods.join(', ')}`);
      }
      console.log('');
    });
    
    console.log('\n💡 Update your .env with one of these model names.');
    console.log('   Recommended: gemini-1.5-flash-latest or the first one listed\n');
  } catch (error) {
    console.error('❌ Error listing models:');
    console.error(error.message);
    console.error('\n💡 Your API key might be invalid or not activated.');
    console.error('   Visit: https://ai.google.dev/ to check your key\n');
    process.exit(1);
  }
})();

