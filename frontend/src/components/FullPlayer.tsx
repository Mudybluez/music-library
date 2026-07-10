// Fullscreen immersive player sheet (slides up like Apple Music mobile).

import {
  IconChevronDown,
  IconHeart,
  IconHeartFill,
  IconLyrics,
  IconMic,
  IconMute,
  IconNext,
  IconPause,
  IconPlay,
  IconPrev,
  IconQueue,
  IconRepeat,
  IconRepeatOne,
  IconShuffle,
  IconVideo,
  IconVolume,
} from '../icons';
import type { PlayerEngine } from '../hooks/usePlayerEngine';
import type { Palette } from '../types';

function fmt(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

interface FullPlayerProps {
  open: boolean;
  engine: PlayerEngine;
  palette: Palette;
  saved: boolean;
  videoOn: boolean;
  karaokeLoading: boolean;
  onToggleSave(): void;
  onClose(): void;
  onOpenQueue(): void;
  onOpenLyrics(): void;
  onToggleVideo(): void;
  onToggleKaraoke(): void;
}

export function FullPlayer({
  open,
  engine,
  palette,
  saved,
  videoOn,
  karaokeLoading,
  onToggleSave,
  onClose,
  onOpenQueue,
  onOpenLyrics,
  onToggleVideo,
  onToggleKaraoke,
}: FullPlayerProps) {
  const t = engine.current;

  return (
    <div
      className={`full-player ${open ? 'open' : ''}`}
      style={{
        ['--fp-start' as string]: palette.start,
        ['--fp-end' as string]: palette.end,
      }}
      aria-hidden={!open}
    >
      <button className="fp-close icon-btn" onClick={onClose} aria-label="Minimize player">
        <IconChevronDown size={26} />
      </button>

      {t && (
        <div className="fp-inner">
          <div className={`fp-art ${engine.isPlaying ? 'playing' : 'paused'}`}>
            <img src={t.coverUrl} alt={t.title} />
          </div>

          <div className="fp-meta">
            <div className="fp-text">
              <div className="fp-title">{t.title}</div>
              <div className="fp-artist">
                {t.artist} — {t.album}
              </div>
            </div>
            <button
              className={`icon-btn fp-heart ${saved ? 'is-active' : ''}`}
              onClick={onToggleSave}
              aria-label={saved ? 'Remove from library' : 'Add to library'}
            >
              {saved ? <IconHeartFill size={22} /> : <IconHeart size={22} />}
            </button>
          </div>

          <div className="fp-timeline">
            <input
              type="range"
              className="slider-timeline"
              min={0}
              max={engine.duration || 100}
              step={0.25}
              value={Math.min(engine.currentTime, engine.duration || 100)}
              onChange={(e) => engine.seek(parseFloat(e.target.value))}
              aria-label="Seek"
            />
            <div className="fp-times">
              <span>{fmt(engine.currentTime)}</span>
              <span>-{fmt(Math.max(0, engine.duration - engine.currentTime))}</span>
            </div>
          </div>

          <div className="fp-controls">
            <button
              className={`icon-btn ${engine.shuffle ? 'is-active' : ''}`}
              onClick={engine.toggleShuffle}
              aria-label="Shuffle"
            >
              <IconShuffle size={20} />
            </button>
            <button className="icon-btn" onClick={engine.prev} aria-label="Previous">
              <IconPrev size={34} />
            </button>
            <button className="fp-play" onClick={engine.togglePlay} aria-label={engine.isPlaying ? 'Pause' : 'Play'}>
              {engine.isPlaying ? <IconPause size={34} /> : <IconPlay size={34} style={{ marginLeft: 3 }} />}
            </button>
            <button className="icon-btn" onClick={engine.next} aria-label="Next">
              <IconNext size={34} />
            </button>
            <button
              className={`icon-btn ${engine.repeat !== 'off' ? 'is-active' : ''}`}
              onClick={engine.cycleRepeat}
              aria-label={`Repeat: ${engine.repeat}`}
            >
              {engine.repeat === 'one' ? <IconRepeatOne size={20} /> : <IconRepeat size={20} />}
            </button>
          </div>

          <div className="fp-volume">
            <button className="icon-btn" onClick={engine.toggleMute} aria-label={engine.muted ? 'Unmute' : 'Mute'}>
              {engine.muted || engine.volume === 0 ? <IconMute size={17} /> : <IconVolume size={17} />}
            </button>
            <input
              type="range"
              className="slider-volume wide"
              min={0}
              max={1}
              step={0.05}
              value={engine.muted ? 0 : engine.volume}
              onChange={(e) => engine.setVolume(parseFloat(e.target.value))}
              aria-label="Volume"
            />
          </div>

          {engine.karaokeActive && (
            <div className="fp-vocal-fader">
              <IconMic size={16} />
              <input
                type="range"
                className="slider-volume wide"
                min={0}
                max={1}
                step={0.05}
                value={engine.vocalLevel}
                onChange={(e) => engine.setVocalLevel(parseFloat(e.target.value))}
                aria-label="Vocal level"
              />
              <b>{Math.round(engine.vocalLevel * 100)}%</b>
            </div>
          )}

          <div className="fp-actions">
            <button
              className={`icon-btn karaoke-btn ${engine.karaokeActive ? 'is-active' : ''} ${karaokeLoading ? 'loading' : ''}`}
              onClick={onToggleKaraoke}
              disabled={karaokeLoading}
              aria-label={engine.karaokeActive ? 'Turn karaoke off' : 'Karaoke mode'}
              title={karaokeLoading ? 'Separating vocals…' : engine.karaokeActive ? 'Turn karaoke off' : 'Karaoke: remove vocals'}
            >
              <IconMic size={21} />
            </button>
            <button className="icon-btn" onClick={onOpenLyrics} aria-label="Lyrics" title="Lyrics">
              <IconLyrics size={21} />
            </button>
            <button
              className={`icon-btn ${videoOn ? 'is-active' : ''}`}
              onClick={onToggleVideo}
              aria-label="Music video"
              title="Music video"
            >
              <IconVideo size={21} />
            </button>
            <button className="icon-btn" onClick={onOpenQueue} aria-label="Up next" title="Up next">
              <IconQueue size={21} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
