// Declare import.meta for TypeScript
declare const import_meta: { env: Record<string, string> } | undefined;

export const environment = {
  production: false,
  // Try import.meta.env (Vite), then fallback to hardcoded key
  apiKey: (typeof import_meta !== 'undefined' && import_meta?.env?.['VITE_GEMINI_API_KEY']) || 'AIzaSyBKGz1rmXBPfc6iCIgqumvJkCTJdDekq3g',
};

// Helper function to get API key from environment or localStorage
// This mimics process.env.API_KEY behavior for browser environments
export function getApiKey(): string {
  // Check if API key is set in environment first (simulates process.env.API_KEY)
  if (environment.apiKey) {
    return environment.apiKey;
  }
  
  // Fallback to localStorage for runtime API key setting
  return localStorage.getItem('gemini_api_key') || localStorage.getItem('API_KEY') || '';
}