// Service endpoint resolution. In production nginx proxies /api/* to the
// microservices; in dev we hit them directly on their default ports.

export type ServiceName = 'auth' | 'library' | 'search' | 'ai';

const DEV_PORTS: Record<ServiceName, string> = {
  auth: import.meta.env.VITE_AUTH_URL || 'http://localhost:5001/api/auth',
  library: import.meta.env.VITE_LIBRARY_URL || 'http://localhost:5001/api/library',
  search: import.meta.env.VITE_SEARCH_URL || 'http://localhost:5002/api/search',
  ai: import.meta.env.VITE_AI_URL || 'http://localhost:5003/api',
};

const PROD_PATHS: Record<ServiceName, string> = {
  auth: '/api/auth',
  library: '/api/library',
  search: '/api/search',
  ai: '/api',
};

export function getApiUrl(service: ServiceName): string {
  return import.meta.env.PROD ? PROD_PATHS[service] : DEV_PORTS[service];
}

/**
 * Base for the ai-audio static files (separated stems). The service returns
 * host-relative /static/... URLs; nginx proxies them in production, while in
 * dev we hit the service directly.
 */
export function getAiStaticBase(): string {
  if (import.meta.env.PROD) return '';
  return import.meta.env.VITE_AI_STATIC_URL || 'http://localhost:5003';
}

// Public, key-less iTunes Search endpoint used only to resolve real
// song/album artwork (no paid API, no key). Constant across environments.
export const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';

export const APP_NAME = 'Kassym Music';
