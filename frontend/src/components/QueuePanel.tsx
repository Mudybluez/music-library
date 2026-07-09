import { EqualizerBars, IconClose } from '../icons';
import type { PlayerEngine } from '../hooks/usePlayerEngine';
import type { Track } from '../types';

interface QueuePanelProps {
  open: boolean;
  engine: PlayerEngine;
  onClose(): void;
}

export function QueuePanel({ open, engine, onClose }: QueuePanelProps) {
  const upcoming: { track: Track; sourceIndex: number }[] = [];
  if (engine.sourceList.length) {
    for (let i = engine.sourceIndex + 1; i < Math.min(engine.sourceList.length, engine.sourceIndex + 21); i++) {
      upcoming.push({ track: engine.sourceList[i], sourceIndex: i });
    }
  }

  return (
    <aside className={`queue-panel ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="queue-head">
        <h3>Playing Next</h3>
        <div className="queue-head-actions">
          {engine.upNext.length > 0 && (
            <button className="btn-text" onClick={engine.clearUpNext}>
              Clear
            </button>
          )}
          <button className="icon-btn" onClick={onClose} aria-label="Close queue">
            <IconClose size={18} />
          </button>
        </div>
      </div>

      <div className="queue-body">
        {engine.current && (
          <>
            <div className="queue-label">Now Playing</div>
            <div className="queue-row now">
              <img src={engine.current.coverUrl} alt="" />
              <div className="queue-row-text">
                <div className="q-title">{engine.current.title}</div>
                <div className="q-artist">{engine.current.artist}</div>
              </div>
              <EqualizerBars paused={!engine.isPlaying} />
            </div>
          </>
        )}

        {engine.upNext.length > 0 && (
          <>
            <div className="queue-label">In Queue</div>
            {engine.upNext.map((t, i) => (
              <div className="queue-row" key={`${t.id}-${i}`} onClick={() => engine.playUpNextAt(i)}>
                <img src={t.coverUrl} alt="" />
                <div className="queue-row-text">
                  <div className="q-title">{t.title}</div>
                  <div className="q-artist">{t.artist}</div>
                </div>
                <button
                  className="icon-btn"
                  aria-label="Remove from queue"
                  onClick={(e) => {
                    e.stopPropagation();
                    engine.removeFromUpNext(i);
                  }}
                >
                  <IconClose size={15} />
                </button>
              </div>
            ))}
          </>
        )}

        {upcoming.length > 0 && (
          <>
            <div className="queue-label">Continuing</div>
            {upcoming.map(({ track, sourceIndex }) => (
              <div
                className="queue-row"
                key={`${track.id}-${sourceIndex}`}
                onClick={() => engine.playContext(engine.sourceList, sourceIndex)}
              >
                <img src={track.coverUrl} alt="" />
                <div className="queue-row-text">
                  <div className="q-title">{track.title}</div>
                  <div className="q-artist">{track.artist}</div>
                </div>
              </div>
            ))}
          </>
        )}

        {!engine.upNext.length && !upcoming.length && (
          <div className="queue-empty">Queue is empty — add tracks via the ⋯ menu.</div>
        )}
      </div>
    </aside>
  );
}
