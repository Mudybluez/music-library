import { AlbumCard, Shelf, TrackCard } from '../components/Cards';
import type { TrackActions } from '../components/trackActions';
import { groupAlbums, type AlbumGroup, type Track } from '../types';

interface ListenNowProps {
  curated: Track[];
  recents: Track[];
  actions: TrackActions;
  onOpenAlbum(album: AlbumGroup): void;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return 'Good Night';
  if (h < 12) return 'Good Morning';
  if (h < 18) return 'Good Afternoon';
  return 'Good Evening';
}

export function ListenNow({ curated, recents, actions, onOpenAlbum }: ListenNowProps) {
  const albums = groupAlbums(curated).filter((a) => a.tracks.length >= 1);

  return (
    <div className="view">
      <h1 className="page-title">Listen Now</h1>
      <p className="page-sub">{greeting()} — here's what sounds great today.</p>

      {recents.length > 0 && (
        <Shelf title="Recently Played">
          {recents.map((t, i) => (
            <TrackCard key={t.id} track={t} list={recents} index={i} actions={actions} />
          ))}
        </Shelf>
      )}

      <Shelf title="Today's Hits" subtitle="Curated lossless picks">
        {curated.map((t, i) => (
          <TrackCard key={t.id} track={t} list={curated} index={i} actions={actions} />
        ))}
      </Shelf>

      <Shelf title="Featured Albums">
        {albums.map((a) => (
          <AlbumCard
            key={a.key}
            album={a}
            onOpen={onOpenAlbum}
            onPlay={(album) => actions.playContext(album.tracks, 0)}
          />
        ))}
      </Shelf>
    </div>
  );
}
