// Time-synced lyrics overlay with the animated sine-wave visualizer.

import { useEffect, useMemo, useRef } from 'react';
import { IconClose } from '../icons';
import { isSynced } from '../lyrics';
import type { Palette, Track } from '../types';

interface LyricsOverlayProps {
  open: boolean;
  track: Track | null;
  currentTime: number;
  isPlaying: boolean;
  visualizer: boolean;
  palette: Palette;
  onSeek(seconds: number): void;
  onClose(): void;
}

export function LyricsOverlay({
  open,
  track,
  currentTime,
  isPlaying,
  visualizer,
  palette,
  onSeek,
  onClose,
}: LyricsOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const playingRef = useRef(isPlaying);
  playingRef.current = isPlaying;

  const lines = useMemo(() => track?.lyrics ?? [], [track]);
  // Plain (unsynced) lyrics render as a static readable sheet — no
  // highlight animation, no seeking on click.
  const synced = useMemo(() => isSynced(lines), [lines]);
  const activeIndex = useMemo(() => {
    if (!synced) return -1;
    let idx = 0;
    for (let i = 0; i < lines.length; i++) {
      if (currentTime >= lines[i].time) idx = i;
    }
    return idx;
  }, [currentTime, lines, synced]);

  // Auto-scroll the active line into view.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    document.getElementById(`lyric-line-${activeIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIndex, open]);

  // Sine-wave visualizer.
  useEffect(() => {
    if (!open || !visualizer) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    canvas.width = window.innerWidth;
    let phase = 0;
    const waves = [
      { amplitude: 45, frequency: 0.008, speed: 0.08, color: 'rgba(134, 59, 255, 0.45)' },
      { amplitude: 25, frequency: 0.015, speed: 0.12, color: 'rgba(71, 191, 255, 0.35)' },
      { amplitude: 15, frequency: 0.02, speed: 0.05, color: 'rgba(255, 255, 255, 0.2)' },
    ];

    const draw = () => {
      rafRef.current = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!playingRef.current) {
        ctx.beginPath();
        ctx.moveTo(0, canvas.height / 2);
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.strokeStyle = 'rgba(134, 59, 255, 0.1)';
        ctx.lineWidth = 2;
        ctx.stroke();
        return;
      }
      for (const w of waves) {
        ctx.beginPath();
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 3;
        for (let x = 0; x < canvas.width; x++) {
          const y = canvas.height / 2 + Math.sin(x * w.frequency + phase * w.speed) * w.amplitude;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      phase += 1;
    };
    draw();

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [open, visualizer]);

  return (
    <div
      className={`lyrics-overlay ${open ? 'active' : ''}`}
      style={{
        ['--fp-start' as string]: palette.start,
        ['--fp-end' as string]: palette.end,
      }}
      aria-hidden={!open}
    >
      <button className="icon-btn lyrics-close" onClick={onClose} aria-label="Close lyrics">
        <IconClose size={26} />
      </button>

      {visualizer && <canvas ref={canvasRef} height={300} className="lyrics-canvas" />}

      {track && (
        <div className="lyrics-now-playing">
          <img src={track.coverUrl} alt={track.title} />
          <div className="lyrics-np-text">
            <h2>{track.title}</h2>
            <div>{track.artist}</div>
          </div>
        </div>
      )}

      <div className="lyrics-container">
        {lines.length ? (
          <>
            {!synced && <div className="lyrics-note">Lyrics are not time-synced for this track.</div>}
            {lines.map((line, index) => (
              <div
                key={index}
                id={`lyric-line-${index}`}
                className={
                  synced
                    ? `lyric-line ${index === activeIndex ? 'active' : index < activeIndex ? 'past' : ''}`
                    : 'lyric-line static'
                }
                onClick={synced ? () => onSeek(line.time) : undefined}
              >
                {line.text}
              </div>
            ))}
          </>
        ) : (
          <div className="lyrics-empty">Looking for lyrics… none found for this track yet.</div>
        )}
      </div>
    </div>
  );
}
