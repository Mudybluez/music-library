// Typed API client for the user-library and scraper microservices.
// Contracts mirror services/user-library/server.js and
// services/scraper-streaming/server.js — do not change shapes here
// without changing the backend first.

import { getApiUrl } from './config';
import type { PlaylistRow, PlaylistTrackRow, SavedTrack, Track } from './types';

export interface AuthResponse {
  token: string;
  username: string;
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

/** Called whenever the backend answers 401/403 (expired or bad JWT). */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body) headers['Content-Type'] = 'application/json';
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

  const res = await fetch(url, { ...init, headers });

  if (res.status === 401 || res.status === 403) {
    onUnauthorized?.();
    throw new Error('Session expired. Please sign in again.');
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON body */
  }

  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

// ---- Auth ----

export function login(username: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>(`${getApiUrl('auth')}/login`, {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function register(username: string, password: string): Promise<AuthResponse> {
  return request<AuthResponse>(`${getApiUrl('auth')}/register`, {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

// ---- Search ----

export function searchTracks(query: string): Promise<Track[]> {
  return request<Track[]>(`${getApiUrl('search')}?q=${encodeURIComponent(query)}`);
}

// ---- Library tracks ----

export function fetchLibraryTracks(): Promise<SavedTrack[]> {
  return request<SavedTrack[]>(`${getApiUrl('library')}/tracks`);
}

export function saveTrack(track: Track): Promise<SavedTrack> {
  return request<SavedTrack>(`${getApiUrl('library')}/tracks`, {
    method: 'POST',
    body: JSON.stringify({
      track_id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      url: track.url,
      cover_url: track.coverUrl,
      duration: track.duration,
    }),
  });
}

export function removeTrack(trackId: string): Promise<{ message: string }> {
  return request<{ message: string }>(`${getApiUrl('library')}/tracks/${trackId}`, {
    method: 'DELETE',
  });
}

// ---- Playlists ----

export function fetchPlaylists(): Promise<PlaylistRow[]> {
  return request<PlaylistRow[]>(`${getApiUrl('library')}/playlists`);
}

export function createPlaylist(name: string): Promise<PlaylistRow> {
  return request<PlaylistRow>(`${getApiUrl('library')}/playlists`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function fetchPlaylistTracks(playlistId: number): Promise<PlaylistTrackRow[]> {
  return request<PlaylistTrackRow[]>(`${getApiUrl('library')}/playlists/${playlistId}/tracks`);
}

// ---- AI audio (karaoke stem separation) ----

export interface SeparationResult {
  vocalsUrl: string;
  instrumentalUrl: string;
}

async function parseSeparation(res: Response): Promise<SeparationResult> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : `Separation failed (${res.status})`;
    throw new Error(message);
  }
  return data as SeparationResult;
}

export async function separateTrack(file: File): Promise<SeparationResult> {
  const form = new FormData();
  form.append('file', file);
  return parseSeparation(await fetch(`${getApiUrl('ai')}/separate`, { method: 'POST', body: form }));
}

/** Separate the currently playing track by its source URL (server-side
 *  download + DSP — can take ~30-60 s for a full song). */
export async function separateTrackByUrl(url: string): Promise<SeparationResult> {
  return parseSeparation(
    await fetch(`${getApiUrl('ai')}/separate?url=${encodeURIComponent(url)}`, { method: 'POST' })
  );
}

export function addTrackToPlaylist(playlistId: number, track: Track): Promise<PlaylistTrackRow> {
  return request<PlaylistTrackRow>(`${getApiUrl('library')}/playlists/${playlistId}/tracks`, {
    method: 'POST',
    body: JSON.stringify({
      track_id: track.id,
      title: track.title,
      artist: track.artist,
      url: track.url,
      cover_url: track.coverUrl,
      duration: track.duration,
    }),
  });
}
