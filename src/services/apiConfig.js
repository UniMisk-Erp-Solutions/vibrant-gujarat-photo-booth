// Frontend settings for the processing backend. There is no API key here or
// anywhere in this app: the key stays in backend/.env.

// "api" sends the photo to the Python backend, which decides which provider is
// used. "mock" makes a sample on the tablet and sends nothing: it exists for
// development and tests only, so a production build can never be a mock.
export const AI_MODE =
  import.meta.env.DEV && import.meta.env.VITE_AI_MODE === 'mock' ? 'mock' : 'api';

// Empty means the same address as the app; `npm run dev` forwards /api there.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
