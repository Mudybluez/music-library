// Real song/album artwork resolution. YouTube thumbnails are video frames,
// not covers — we look real artwork up on the public key-less iTunes Search
// endpoint and cache results in localStorage. Falls back to the original
// thumbnail when nothing is found or the network is unavailable.

import { ITUNES_SEARCH_URL } from './config';
import type { Track } from './types';

const CACHE_KEY = 'km_covers_v1';
const CACHE_CAP = 400;
const CONCURRENCY = 4;

type CoverCache = Record<string, string>;

let memCache: CoverCache | null = null;

function loadCache(): CoverCache {
  if (memCache) return memCache;
  try {
    memCache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as CoverCache;
  } catch {
    memCache = {};
  }
  return memCache;
}

function persistCache() {
  if (!memCache) return;
  try {
    const entries = Object.entries(memCache);
    if (entries.length > CACHE_CAP) {
      memCache = Object.fromEntries(entries.slice(entries.length - CACHE_CAP));
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(memCache));
  } catch {
    /* storage full/unavailable — cache stays in memory */
  }
}

interface ItunesResult {
  artworkUrl100?: string;
  collectionName?: string;
  primaryGenreName?: string;
}

interface ItunesResponse {
  results?: ItunesResult[];
}

function normalizeTerm(track: Track): string {
  // Strip noise that hurts matching ("ft.", bracketed segments).
  const artist = track.artist.replace(/\s*(ft\.?|feat\.?)\s.*$/i, '').trim();
  const title = track.title.replace(/[([].*?[)\]]/g, '').trim();
  return `${artist} ${title}`.trim();
}

function jsonp(url: string, timeoutMs = 6000): Promise<ItunesResponse> {
  // iTunes Search does not always send CORS headers; JSONP is the documented
  // fallback (callback query parameter).
  return new Promise((resolve, reject) => {
    const cb = `__km_itunes_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const script = document.createElement('script');
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('iTunes JSONP timeout'));
    }, timeoutMs);

    function cleanup() {
      window.clearTimeout(timer);
      delete (window as unknown as Record<string, unknown>)[cb];
      script.remove();
    }

    (window as unknown as Record<string, unknown>)[cb] = (data: ItunesResponse) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('iTunes JSONP failed'));
    };
    script.src = `${url}&callback=${cb}`;
    document.head.appendChild(script);
  });
}

async function queryItunes(term: string): Promise<ItunesResult | null> {
  const url = `${ITUNES_SEARCH_URL}?term=${encodeURIComponent(term)}&media=music&entity=song&limit=1`;
  let data: ItunesResponse | null = null;
  try {
    const res = await fetch(url);
    if (res.ok) data = (await res.json()) as ItunesResponse;
  } catch {
    /* CORS or network — fall through to JSONP */
  }
  if (!data) {
    try {
      data = await jsonp(url);
    } catch {
      return null;
    }
  }
  return data.results?.[0] ?? null;
}

/**
 * Resolve real artwork for a track. Returns a 600x600 artwork URL or null.
 * Results (including misses, stored as '') are cached.
 */
export async function resolveCover(track: Track): Promise<string | null> {
  const cache = loadCache();
  const cached = cache[track.id];
  if (cached !== undefined) return cached || null;

  const result = await queryItunes(normalizeTerm(track));
  const artwork = result?.artworkUrl100
    ? result.artworkUrl100.replace('100x100', '600x600')
    : '';
  cache[track.id] = artwork;
  persistCache();
  return artwork || null;
}

function isYouTubeThumb(url: string): boolean {
  return /img\.youtube\.com|i\.ytimg\.com/.test(url);
}

/**
 * Upgrade YouTube-thumbnail covers on a list of tracks to real artwork.
 * Calls `onUpdate` with a new array every time a cover resolves, so callers
 * can feed it straight into setState. Concurrency-limited; idempotent.
 */
export function upgradeCovers(tracks: Track[], onUpdate: (tracks: Track[]) => void): void {
  const pending = tracks.filter((t) => isYouTubeThumb(t.coverUrl));
  if (!pending.length) return;

  let current = tracks;
  let index = 0;

  const worker = async () => {
    while (index < pending.length) {
      const track = pending[index++];
      try {
        const artwork = await resolveCover(track);
        if (artwork) {
          current = current.map((t) => (t.id === track.id ? { ...t, coverUrl: artwork } : t));
          onUpdate(current);
        }
      } catch {
        /* keep thumbnail */
      }
    }
  };

  for (let i = 0; i < Math.min(CONCURRENCY, pending.length); i++) void worker();
}
