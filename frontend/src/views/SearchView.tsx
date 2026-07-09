import type { FormEvent } from 'react';
import { AlbumCard, ArtistCard, Shelf, TrackRow } from '../components/Cards';
import type { TrackActions } from '../components/trackActions';
import { IconSearch } from '../icons';
import { groupAlbums, groupArtists, type AlbumGroup, type ArtistGroup, type Track } from '../types';

interface SearchViewProps {
  query: string;
  results: Track[];
  loading: boolean;
  error: string;
  currentId: string | null;
  isPlaying: boolean;
  actions: TrackActions;
  onQueryChange(q: string): void;
  onSubmit(): void;
  onOpenAlbum(album: AlbumGroup): void;
  onOpenArtist(artist: ArtistGroup): void;
}

export function SearchView({
  query,
  results,
  loading,
  error,
  currentId,
  isPlaying,
  actions,
  onQueryChange,
  onSubmit,
  onOpenAlbum,
  onOpenArtist,
}: SearchViewProps) {
  const albums = groupAlbums(results);
  const artists = groupArtists(results);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <div className="view">
      <h1 className="page-title">Search</h1>
      <form className="big-search" onSubmit={submit} role="search">
        <IconSearch size={18} />
        <input
          type="text"
          placeholder="Songs, artists, albums…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label="Search music"
        />
        <button type="submit" className="btn-primary small">
          Search
        </button>
      </form>

      {loading && <div className="status-line">Searching the open web…</div>}
      {error && <div className="status-line error">{error}</div>}

      {!loading && results.length > 0 && (
        <>
          <section className="rows-section">
            <h3 className="shelf-title">Songs</h3>
            <div className="rows">
              {results.map((t, i) => (
                <TrackRow
                  key={`${t.id}-${i}`}
                  track={t}
                  list={results}
                  index={i}
                  actions={actions}
                  active={currentId === t.id}
                  playing={isPlaying && currentId === t.id}
                  showAlbum
                />
              ))}
            </div>
          </section>

          {albums.length > 1 && (
            <Shelf title="Albums">
              {albums.map((a) => (
                <AlbumCard key={a.key} album={a} onOpen={onOpenAlbum} onPlay={(al) => actions.playContext(al.tracks, 0)} />
              ))}
            </Shelf>
          )}

          {artists.length > 1 && (
            <Shelf title="Artists">
              {artists.map((a) => (
                <ArtistCard key={a.key} artist={a} onOpen={onOpenArtist} />
              ))}
            </Shelf>
          )}
        </>
      )}

      {!loading && !error && !results.length && (
        <div className="empty-state glass-card">
          <div className="emoji">🔎</div>
          <h3>Find your next favourite</h3>
          <p>Search live open sources for songs, artists and albums.</p>
        </div>
      )}
    </div>
  );
}
