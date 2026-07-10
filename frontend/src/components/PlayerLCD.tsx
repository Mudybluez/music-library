// Desktop top transport bar with the Apple-style "LCD" in the middle,
// plus the mobile mini player.

import {
  IconLyrics,
  IconMic,
  IconMute,
  IconNext,
  IconNote,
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

function fmt(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

interface PlayerLCDProps {
  engine: PlayerEngine;
  queueOpen: boolean;
  lyricsOpen: boolean;
  videoOn: boolean;
  karaokeLoading: boolean;
  onToggleQueue(): void;
  onToggleLyrics(): void;
  onToggleVideo(): void;
  onToggleKaraoke(): void;
  onExpand(): void;
}

export function PlayerLCD({
  engine,
  queueOpen,
  lyricsOpen,
  videoOn,
  karaokeLoading,
  onToggleQueue,
  onToggleLyrics,
  onToggleVideo,
  onToggleKaraoke,
  onExpand,
}: PlayerLCDProps) {
  const t = engine.current;

  return (
    <header className="lcd-bar">
      <div className="lcd-transport">
        <button
          className={`icon-btn ${engine.shuffle ? 'is-active' : ''}`}
          onClick={engine.toggleShuffle}
          aria-label="Shuffle"
          title="Shuffle"
        >
          <IconShuffle size={17} />
        </button>
        <button className="icon-btn" onClick={engine.prev} aria-label="Previous" title="Previous">
          <IconPrev size={22} />
        </button>
        <button
          className="btn-play-pause"
          onClick={engine.togglePlay}
          aria-label={engine.isPlaying ? 'Pause' : 'Play'}
        >
          {engine.isPlaying ? <IconPause size={18} /> : <IconPlay size={18} style={{ marginLeft: 2 }} />}
        </button>
        <button className="icon-btn" onClick={engine.next} aria-label="Next" title="Next">
          <IconNext size={22} />
        </button>
        <button
          className={`icon-btn ${engine.repeat !== 'off' ? 'is-active' : ''}`}
          onClick={engine.cycleRepeat}
          aria-label={`Repeat: ${engine.repeat}`}
          title={`Repeat: ${engine.repeat}`}
        >
          {engine.repeat === 'one' ? <IconRepeatOne size={17} /> : <IconRepeat size={17} />}
        </button>
      </div>

      <div className="lcd" onClick={onExpand} role="button" aria-label="Open full player">
        {t ? (
          <>
            <img className="lcd-art" src={t.coverUrl} alt="" />
            <div className="lcd-text">
              <div className="lcd-title">{t.title}</div>
              <div className="lcd-sub">
                {t.artist} — {t.album}
              </div>
            </div>
            <span className="lcd-time left">{fmt(engine.currentTime)}</span>
            <span className="lcd-time right">-{fmt(Math.max(0, engine.duration - engine.currentTime))}</span>
            <input
              className="lcd-progress"
              type="range"
              min={0}
              max={engine.duration || 100}
              step={0.25}
              value={Math.min(engine.currentTime, engine.duration || 100)}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => engine.seek(parseFloat(e.target.value))}
              aria-label="Seek"
            />
          </>
        ) : (
          <div className="lcd-idle">
            <IconNote size={18} />
            <span>Nothing playing</span>
          </div>
        )}
      </div>

      <div className="lcd-right">
        <button
          className="icon-btn"
          onClick={engine.toggleMute}
          aria-label={engine.muted ? 'Unmute' : 'Mute'}
          title={engine.muted ? 'Unmute' : 'Mute'}
        >
          {engine.muted || engine.volume === 0 ? <IconMute size={18} /> : <IconVolume size={18} />}
        </button>
        <input
          className="slider-volume"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={engine.muted ? 0 : engine.volume}
          onChange={(e) => engine.setVolume(parseFloat(e.target.value))}
          aria-label="Volume"
        />
        <button
          className={`icon-btn karaoke-btn ${engine.karaokeActive ? 'is-active' : ''} ${karaokeLoading ? 'loading' : ''}`}
          onClick={onToggleKaraoke}
          disabled={karaokeLoading || !t}
          aria-label={engine.karaokeActive ? 'Turn karaoke off' : 'Karaoke mode'}
          title={
            karaokeLoading
              ? 'Separating vocals…'
              : engine.karaokeActive
                ? 'Turn karaoke off'
                : 'Karaoke: remove vocals from this song'
          }
        >
          <IconMic size={18} />
        </button>
        {engine.karaokeActive && (
          <input
            className="slider-volume vocal-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={engine.vocalLevel}
            onChange={(e) => engine.setVocalLevel(parseFloat(e.target.value))}
            aria-label="Vocal level"
            title={`Vocals: ${Math.round(engine.vocalLevel * 100)}%`}
          />
        )}
        <button
          className={`icon-btn ${lyricsOpen ? 'is-active' : ''}`}
          onClick={onToggleLyrics}
          aria-label="Lyrics"
          title="Lyrics"
        >
          <IconLyrics size={18} />
        </button>
        <button
          className={`icon-btn ${queueOpen ? 'is-active' : ''}`}
          onClick={onToggleQueue}
          aria-label="Up next"
          title="Up next"
        >
          <IconQueue size={18} />
        </button>
        <button
          className={`icon-btn ${videoOn ? 'is-active' : ''}`}
          onClick={onToggleVideo}
          aria-label="Music video"
          title="Music video"
        >
          <IconVideo size={18} />
        </button>
      </div>
    </header>
  );
}

interface MiniPlayerProps {
  engine: PlayerEngine;
  onExpand(): void;
}

export function MiniPlayer({ engine, onExpand }: MiniPlayerProps) {
  const t = engine.current;
  if (!t) return null;
  return (
    <div className="mini-player" onClick={onExpand} role="button" aria-label="Open full player">
      <div
        className="mini-progress"
        style={{ width: `${engine.duration ? (engine.currentTime / engine.duration) * 100 : 0}%` }}
      />
      <img src={t.coverUrl} alt="" />
      <div className="mini-text">
        <div className="mini-title">{t.title}</div>
        <div className="mini-artist">{t.artist}</div>
      </div>
      <button
        className="icon-btn"
        onClick={(e) => {
          e.stopPropagation();
          engine.togglePlay();
        }}
        aria-label={engine.isPlaying ? 'Pause' : 'Play'}
      >
        {engine.isPlaying ? <IconPause size={22} /> : <IconPlay size={22} />}
      </button>
      <button
        className="icon-btn"
        onClick={(e) => {
          e.stopPropagation();
          engine.next();
        }}
        aria-label="Next"
      >
        <IconNext size={22} />
      </button>
    </div>
  );
}
