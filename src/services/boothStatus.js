// What the booth can do right now, so a demo or a fault is visible before a
// visitor poses, not only on the result.
//
// 'ai' real portraits | 'demo' sample results, no AI | 'offline' no backend |
// 'unavailable' AI switched off | 'unpaired' this tablet is not paired |
// 'checking' not known yet
import { AI_MODE, API_BASE_URL } from './apiConfig.js';

const TIMEOUT_MS = 5000;

export async function fetchBoothStatus() {
  if (AI_MODE === 'mock') return 'demo';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}/api/health`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return 'offline';
    const health = await response.json();
    if (health.provider === 'wavespeed' && !health.paid_generation) return 'unavailable';
    if (health.paired === false) return 'unpaired';
    if (health.provider === 'mock') return 'demo';
    return health.provider === 'wavespeed' ? 'ai' : 'offline';
  } catch {
    return 'offline';
  } finally {
    clearTimeout(timer);
  }
}
