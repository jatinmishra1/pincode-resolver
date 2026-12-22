const DEFAULT_API_URL = 'https://api.data.gov.in/resource/5c2f62fe-5afa-4119-a499-fec9d604d5bd';

export function loadConfig(env) {
  const apiKey = env.DATA_GOV_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('DATA_GOV_API_KEY is missing. Add it to the .env file.');
  }
  return {
    apiKey,
    apiUrl: env.DATA_GOV_URL || DEFAULT_API_URL,
    port: Number(env.PORT) || 3000,
  };
}
