// Time-synced lyrics resolution via the free, key-less LRCLIB API
// (https://lrclib.net) with an LRC parser and localStorage cache.
// Returns synced lines when available, plain (unsynced) lines otherwise.

import type { LyricLine, Track } from './types';

// Public open lyrics database; free, no API key, CORS-enabled. Constant
// across environments.
const LRCLIB_API_URL = 'https://lrclib.net/api';

const CACHE_KEY = 'km_lyrics_v1';
const CACHE_CAP = 120;

type LyricsCache = Record<string, LyricLine[] | ''>;

let memCache: LyricsCache | null = null;

function loadCache(): LyricsCache {
  if (memCache) return memCache;
  try {
    memCache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') as LyricsCache;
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
    /* storage unavailable — memory cache still works */
  }
}

/** Parse LRC text ("[mm:ss.xx] line") into sorted LyricLine[]. */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  const stamp = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const rawLine of lrc.split(/\r?\n/)) {
    const text = rawLine.replace(stamp, '').trim();
    stamp.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = stamp.exec(rawLine)) !== null) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const frac = m[3] ? parseInt(m[3].padEnd(3, '0'), 10) / 1000 : 0;
      if (Number.isNaN(mins) || Number.isNaN(secs)) continue;
      if (text) out.push({ time: mins * 60 + secs + frac, text });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

/** True when the lines carry real timestamps (animatable). */
export function isSynced(lines: LyricLine[]): boolean {
  return lines.some((l) => l.time > 0);
}

function clean(text: string): string {
  return text
    .replace(/\s*(ft\.?|feat\.?)\s.*$/i, '')
    .replace(/[([].*?[)\]]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

interface LrclibRecord {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

function toLines(rec: LrclibRecord | null): LyricLine[] | null {
  if (!rec) return null;
  if (rec.syncedLyrics) {
    const lines = parseLrc(rec.syncedLyrics);
    if (lines.length) return lines;
  }
  if (rec.plainLyrics) {
    const lines = rec.plainLyrics
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({ time: 0, text }));
    if (lines.length) return lines;
  }
  return null;
}

async function getJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Fetch lyrics for a track (synced preferred). Caches hits and misses.
 * Returns null when nothing was found.
 */
export async function fetchLyrics(track: Track): Promise<LyricLine[] | null> {
  const cache = loadCache();
  const cached = cache[track.id];
  if (cached !== undefined) return cached === '' ? null : cached;

  const artist = clean(track.artist);
  const title = clean(track.title);

  // Exact match first.
  let lines = toLines(
    (await getJson(
      `${LRCLIB_API_URL}/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(title)}`
    )) as LrclibRecord | null
  );

  // Fuzzy search fallback — prefer a synced record.
  if (!lines) {
    const results = (await getJson(
      `${LRCLIB_API_URL}/search?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`
    )) as LrclibRecord[] | null;
    if (Array.isArray(results) && results.length) {
      const best = results.find((r) => r.syncedLyrics) ?? results[0];
      lines = toLines(best);
    }
  }

  cache[track.id] = lines ?? '';
  persistCache();
  return lines;
}
