// Shared hero + track-list page used for album, artist, playlist and genre
// detail views.

import { PlayAllButtons, TrackRow } from '../components/Cards';
import type { TrackActions } from '../components/trackActions';
import { IconBack, IconNote } from '../icons';
import type { Track } from '../types';

interface DetailViewProps {
  kind: 'Album' | 'Artist' | 'Playlist' | 'Genre';
  title: string;
  subtitle?: string;
  coverUrl?: string;
  gradient?: [string, string];
  tracks: Track[];
  loading?: boolean;
  currentId: string | null;
  isPlaying: boolean;
  actions: TrackActions;
  onBack(): void;
}

export function DetailView({
  kind,
  title,
  subtitle,
  coverUrl,
  gradient,
  tracks,
  loading,
  currentId,
  isPlaying,
  actions,
  onBack,
}: DetailViewProps) {
  const round = kind === 'Artist';
  const playAll = () => {
    if (tracks.length) actions.playContext(tracks, 0);
  };
  const shufflePlay = () => {
    if (tracks.length) actions.playContext(tracks, Math.floor(Math.random() * tracks.length));
  };

  return (
    <div className="view">
      <button className="btn-back" onClick={onBack}>
        <IconBack size={18} /> Back
      </button>

      <div className="detail-hero">
        {coverUrl ? (
          <img className={`detail-art ${round ? 'round' : ''}`} src={coverUrl} alt={title} />
        ) : (
          <div
            className="detail-art placeholder"
            style={gradient ? { background: `linear-gradient(135deg, ${gradient[0]}, ${gradient[1]})` } : undefined}
          >
            <IconNote size={54} />
          </div>
        )}
        <div className="detail-meta">
          <div className="detail-kind">{kind}</div>
          <h1 className="detail-title">{title}</h1>
          {subtitle && <div className="detail-sub">{subtitle}</div>}
          <div className="detail-count">
            {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
          </div>
          <PlayAllButtons onPlay={playAll} onShuffle={shufflePlay} />
        </div>
      </div>

      {loading ? (
        <div className="status-line">Loading…</div>
      ) : tracks.length ? (
        <div className="rows">
          {tracks.map((t, i) => (
            <TrackRow
              key={`${t.id}-${i}`}
              track={t}
              list={tracks}
              index={i}
              actions={actions}
              active={currentId === t.id}
              playing={isPlaying && currentId === t.id}
              showIndex
              showAlbum={kind !== 'Album'}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state glass-card">
          <div className="emoji">🎵</div>
          <p>Nothing here yet.</p>
        </div>
      )}
    </div>
  );
}
