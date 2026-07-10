// Shared domain types for Kassym Music frontend.

export interface LyricLine {
  time: number;
  text: string;
}

export interface Track {
  id: string; // YouTube Video ID
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  url: string;
  duration: string;
  genre?: string;
  gradientStart?: string;
  gradientEnd?: string;
  lyrics?: LyricLine[];
}

/** Row shape returned by GET /api/library/tracks */
export interface SavedTrack {
  id: number;
  track_id: string;
  title: string;
  artist: string;
  album: string;
  url: string;
  cover_url: string;
  duration: string;
}

/** Row shape returned by GET /api/library/playlists */
export interface PlaylistRow {
  id: number;
  name: string;
  created_at?: string;
}

/** Row shape returned by GET /api/library/playlists/:id/tracks */
export interface PlaylistTrackRow {
  id: number;
  playlist_id?: number;
  track_id: string;
  title: string;
  artist: string;
  url: string;
  cover_url: string;
  duration: string;
}

export interface AlbumGroup {
  key: string;
  name: string;
  artist: string;
  coverUrl: string;
  tracks: Track[];
}

export interface ArtistGroup {
  key: string;
  name: string;
  coverUrl: string;
  tracks: Track[];
}

export type RepeatMode = 'off' | 'all' | 'one';

export type ThemeMode = 'auto' | 'light' | 'dark';

/**
 * How one track hands over to the next:
 * - 'off'  — instant cut, no blending
 * - 'fade' — outgoing fades out, incoming fades in (no overlap)
 * - 'mix'  — DJ-style overlap on two decks with equal-power gains
 */
export type TransitionMode = 'off' | 'fade' | 'mix';

export interface AppSettings {
  theme: ThemeMode;
  autoplayNext: boolean;
  transition: TransitionMode;
  crossfadeSeconds: number;
  visualizer: boolean;
}

export type ViewName =
  | 'listen'
  | 'browse'
  | 'library'
  | 'search'
  | 'karaoke'
  | 'album'
  | 'artist'
  | 'playlist'
  | 'genre';

export interface ViewState {
  name: ViewName;
  /** album key / artist name / playlist id / genre name */
  param?: string;
  /** secondary param (e.g. album artist) */
  param2?: string;
}

export interface GenreTile {
  name: string;
  query: string;
  from: string;
  to: string;
}

export interface Palette {
  start: string;
  end: string;
}

export function savedToTrack(t: SavedTrack): Track {
  return {
    id: t.track_id,
    title: t.title,
    artist: t.artist,
    album: t.album || 'Single',
    url: t.url,
    coverUrl: t.cover_url,
    duration: t.duration,
  };
}

export function playlistRowToTrack(t: PlaylistTrackRow): Track {
  return {
    id: t.track_id,
    title: t.title,
    artist: t.artist,
    album: 'Single',
    url: t.url,
    coverUrl: t.cover_url,
    duration: t.duration,
  };
}

/** Album display key: singles become "<title> — Single" like Apple Music. */
export function albumKeyOf(t: Track): string {
  const name = !t.album || t.album === 'Single' ? `${t.title} — Single` : t.album;
  return `${name}::${t.artist}`;
}

export function albumNameOf(t: Track): string {
  return !t.album || t.album === 'Single' ? `${t.title} — Single` : t.album;
}

export function groupAlbums(tracks: Track[]): AlbumGroup[] {
  const map = new Map<string, AlbumGroup>();
  for (const t of tracks) {
    const key = albumKeyOf(t);
    const existing = map.get(key);
    if (existing) {
      existing.tracks.push(t);
    } else {
      map.set(key, { key, name: albumNameOf(t), artist: t.artist, coverUrl: t.coverUrl, tracks: [t] });
    }
  }
  return [...map.values()];
}

export function groupArtists(tracks: Track[]): ArtistGroup[] {
  const map = new Map<string, ArtistGroup>();
  for (const t of tracks) {
    const existing = map.get(t.artist);
    if (existing) {
      existing.tracks.push(t);
    } else {
      map.set(t.artist, { key: t.artist, name: t.artist, coverUrl: t.coverUrl, tracks: [t] });
    }
  }
  return [...map.values()];
}
