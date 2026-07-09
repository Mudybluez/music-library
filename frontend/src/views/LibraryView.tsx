import { AlbumCard, ArtistCard, PlaylistCard, TrackRow } from '../components/Cards';
import type { TrackActions } from '../components/trackActions';
import { IconPlus } from '../icons';
import {
  groupAlbums,
  groupArtists,
  type AlbumGroup,
  type ArtistGroup,
  type PlaylistRow,
  type Track,
} from '../types';

export type LibrarySegment = 'playlists' | 'artists' | 'albums' | 'songs';

interface LibraryViewProps {
  segment: LibrarySegment;
  savedTracks: Track[];
  playlists: PlaylistRow[];
  username: string | null;
  currentId: string | null;
  isPlaying: boolean;
  actions: TrackActions;
  onSegment(segment: LibrarySegment): void;
  onOpenAlbum(album: AlbumGroup): void;
  onOpenArtist(artist: ArtistGroup): void;
  onOpenPlaylist(playlist: PlaylistRow): void;
  onNewPlaylist(): void;
  onOpenAuth(): void;
}

const SEGMENTS: { key: LibrarySegment; label: string }[] = [
  { key: 'playlists', label: 'Playlists' },
  { key: 'artists', label: 'Artists' },
  { key: 'albums', label: 'Albums' },
  { key: 'songs', label: 'Songs' },
];

export function LibraryView({
  segment,
  savedTracks,
  playlists,
  username,
  currentId,
  isPlaying,
  actions,
  onSegment,
  onOpenAlbum,
  onOpenArtist,
  onOpenPlaylist,
  onNewPlaylist,
  onOpenAuth,
}: LibraryViewProps) {
  if (!username) {
    return (
      <div className="view">
        <h1 className="page-title">Library</h1>
        <div className="empty-state glass-card">
          <div className="emoji">🎧</div>
          <h3>Sign in to build your library</h3>
          <p>Save songs, follow artists and create playlists synced to your profile.</p>
          <button className="btn-primary" onClick={onOpenAuth}>
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const albums = groupAlbums(savedTracks);
  const artists = groupArtists(savedTracks);

  return (
    <div className="view">
      <h1 className="page-title">Library</h1>
      <div className="segmented">
        {SEGMENTS.map((s) => (
          <button key={s.key} className={segment === s.key ? 'active' : ''} onClick={() => onSegment(s.key)}>
            {s.label}
          </button>
        ))}
      </div>

      {segment === 'songs' &&
        (savedTracks.length ? (
          <div className="rows">
            {savedTracks.map((t, i) => (
              <TrackRow
                key={t.id}
                track={t}
                list={savedTracks}
                index={i}
                actions={actions}
                active={currentId === t.id}
                playing={isPlaying && currentId === t.id}
                showAlbum
              />
            ))}
          </div>
        ) : (
          <EmptyHint text="Songs you love will live here. Tap the heart on any track." />
        ))}

      {segment === 'albums' &&
        (albums.length ? (
          <div className="media-grid">
            {albums.map((a) => (
              <AlbumCard key={a.key} album={a} onOpen={onOpenAlbum} onPlay={(al) => actions.playContext(al.tracks, 0)} />
            ))}
          </div>
        ) : (
          <EmptyHint text="Albums appear here when you save their songs." />
        ))}

      {segment === 'artists' &&
        (artists.length ? (
          <div className="media-grid">
            {artists.map((a) => (
              <ArtistCard key={a.key} artist={a} onOpen={onOpenArtist} />
            ))}
          </div>
        ) : (
          <EmptyHint text="Artists appear here when you save their songs." />
        ))}

      {segment === 'playlists' && (
        <div className="media-grid">
          <button className="new-playlist-tile" onClick={onNewPlaylist}>
            <IconPlus size={30} />
            <span>New Playlist</span>
          </button>
          {playlists.map((p) => (
            <PlaylistCard key={p.id} playlist={p} onOpen={onOpenPlaylist} />
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyHint({ text }: { text: string }) {
  return (
    <div className="empty-state glass-card">
      <div className="emoji">🎶</div>
      <p>{text}</p>
    </div>
  );
}
