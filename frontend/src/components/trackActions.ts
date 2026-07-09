// Action surface passed to cards/rows/menus so every track element offers
// the same operations regardless of which view renders it.

import type { Track } from '../types';

export interface TrackActions {
  playContext(list: Track[], index: number): void;
  enqueueNext(track: Track): void;
  enqueueLast(track: Track): void;
  isSaved(track: Track): boolean;
  toggleSave(track: Track): void;
  addToPlaylist(track: Track): void;
  openAlbum(track: Track): void;
  openArtist(artist: string): void;
  openMenu(e: React.MouseEvent, track: Track, list: Track[], index: number): void;
}
