/**
 * Standalone script to list available Gemini models
 * Run with: node scripts/listGeminiModels.js
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Get the directory name of the current module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: join(__dirname, '..', '.env') });

// Use the same fallback as geminiService.js
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || 'AIzaSyBko80gMRAqRezs8kVFX5W55EjcU78GvP4';

if (!GEMINI_API_KEY) {
  console.error('❌ GEMINI_API_KEY or GOOGLE_AI_API_KEY environment variable not set');
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

async function listModels() {
  try {
    console.log('🔍 Fetching available Gemini models...\n');

    // Try using the SDK's getGenerativeModelFactory method
    if (genAI.getGenerativeModelFactory && typeof genAI.getGenerativeModelFactory === 'function') {
      const modelFactory = genAI.getGenerativeModelFactory();
      if (modelFactory && typeof modelFactory.listModels === 'function') {
        const modelResponse = await modelFactory.listModels();
        
        console.log('Available models with generateContent support:');
        console.log('='.repeat(60));
        
        if (modelResponse.models && Array.isArray(modelResponse.models)) {
          for (const model of modelResponse.models) {
            if (
              model.supportedGenerationMethods &&
              model.supportedGenerationMethods.includes('generateContent')
            ) {
              console.log(`✅ ${model.name}`);
              if (model.displayName && model.displayName !== model.name) {
                console.log(`   Display Name: ${model.displayName}`);
              }
              if (model.supportedGenerationMethods) {
                console.log(`   Supported Methods: ${model.supportedGenerationMethods.join(', ')}`);
              }
              console.log('');
            }
          }
        } else {
          console.log('No models found in response');
        }
        return;
      }
    }

    // Fallback to REST API
    console.log('SDK method not available, using REST API...\n');
    
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${GEMINI_API_KEY}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch models: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    
    console.log('Available models with generateContent support:');
    console.log('='.repeat(60));
    
    if (data.models && Array.isArray(data.models)) {
      for (const model of data.models) {
        if (
          model.supportedGenerationMethods &&
          model.supportedGenerationMethods.includes('generateContent')
        ) {
          console.log(`✅ ${model.name}`);
          if (model.displayName && model.displayName !== model.name) {
            console.log(`   Display Name: ${model.displayName}`);
          }
          if (model.supportedGenerationMethods) {
            console.log(`   Supported Methods: ${model.supportedGenerationMethods.join(', ')}`);
          }
          console.log('');
        }
      }
    } else {
      console.log('No models found in response');
    }

  } catch (error) {
    console.error('❌ Error listing models:', error.message);
    console.error(error);
    process.exit(1);
  }
}

listModels();

