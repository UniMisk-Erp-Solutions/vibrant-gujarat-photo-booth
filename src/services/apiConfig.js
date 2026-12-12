// Frontend settings for the processing backend. There is no API key here or
// anywhere in this app: the key stays in backend/.env.

// "mock" (default) makes the sample result on the tablet and sends nothing.
// "api" sends the photo to the Python backend.
export const AI_MODE = import.meta.env.VITE_AI_MODE === 'api' ? 'api' : 'mock';

// Empty means the same address as the app; `npm run dev` forwards /api there.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
