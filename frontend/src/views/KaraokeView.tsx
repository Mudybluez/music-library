// Karaoke Studio: upload a track, split it into vocal/instrumental stems on
// the self-hosted ai-audio service, then play both stems in sync with a
// vocal fader (0% = classic karaoke, partial = guide vocals).

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { separateTrack } from '../api';
import { getAiStaticBase } from '../config';
import { IconDownload, IconMic, IconNote, IconPause, IconPlay } from '../icons';

type Phase = 'idle' | 'processing' | 'ready' | 'error';

interface KaraokeViewProps {
  /** Pause the main player before karaoke playback starts. */
  onBeforePlay(): void;
}

function fmt(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function KaraokeView({ onBeforePlay }: KaraokeViewProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [vocalsUrl, setVocalsUrl] = useState('');
  const [instUrl, setInstUrl] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [vocalLevel, setVocalLevel] = useState(0.15);

  const vocalRef = useRef<HTMLAudioElement | null>(null);
  const instRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (vocalRef.current) vocalRef.current.volume = vocalLevel;
  }, [vocalLevel, vocalsUrl]);

  const process = async (file: File) => {
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|flac|ogg|m4a)$/i.test(file.name)) {
      setError('Please choose an audio file (mp3, wav, flac, ogg, m4a).');
      setPhase('error');
      return;
    }
    setFileName(file.name);
    setPhase('processing');
    setError('');
    setIsPlaying(false);
    try {
      const result = await separateTrack(file);
      const base = getAiStaticBase();
      setVocalsUrl(`${base}${result.vocalsUrl}`);
      setInstUrl(`${base}${result.instrumentalUrl}`);
      setCurrentTime(0);
      setDuration(0);
      setPhase('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Separation failed');
      setPhase('error');
    }
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void process(file);
    e.target.value = '';
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void process(file);
  };

  const togglePlay = async () => {
    const vocal = vocalRef.current;
    const inst = instRef.current;
    if (!vocal || !inst) return;
    if (isPlaying) {
      vocal.pause();
      inst.pause();
      setIsPlaying(false);
    } else {
      onBeforePlay();
      vocal.currentTime = inst.currentTime; // re-sync before starting
      try {
        await Promise.all([inst.play(), vocal.play()]);
        setIsPlaying(true);
      } catch {
        setError('Playback was blocked by the browser — try again.');
      }
    }
  };

  const seek = (seconds: number) => {
    const vocal = vocalRef.current;
    const inst = instRef.current;
    if (!vocal || !inst) return;
    inst.currentTime = seconds;
    vocal.currentTime = seconds;
    setCurrentTime(seconds);
  };

  const reset = () => {
    vocalRef.current?.pause();
    instRef.current?.pause();
    setIsPlaying(false);
    setPhase('idle');
    setVocalsUrl('');
    setInstUrl('');
    setFileName('');
    setError('');
  };

  return (
    <div className="view">
      <h1 className="page-title">Karaoke Studio</h1>
      <p className="page-sub">
        Split any song into vocals and instrumental — processed locally, no cloud APIs. Bass and drums stay intact.
      </p>

      {(phase === 'idle' || phase === 'error') && (
        <>
          <div
            className={`karaoke-drop glass-card ${dragOver ? 'drag-over' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            role="button"
            aria-label="Upload an audio file"
          >
            <div className="karaoke-drop-icon">
              <IconMic size={34} />
            </div>
            <h3>Drop an audio file here</h3>
            <p>or click to browse — mp3, wav, flac, ogg, m4a</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a"
              onChange={onPick}
              hidden
            />
          </div>
          {phase === 'error' && <div className="status-line error">{error}</div>}
        </>
      )}

      {phase === 'processing' && (
        <div className="karaoke-processing glass-card">
          <div className="karaoke-pulse">
            <IconMic size={30} />
          </div>
          <h3>Separating “{fileName}”…</h3>
          <p>Isolating the center-panned vocals while keeping bass and drums untouched.</p>
        </div>
      )}

      {phase === 'ready' && (
        <div className="karaoke-player glass-card">
          <div className="karaoke-track-head">
            <div className="karaoke-badge">
              <IconNote size={18} />
            </div>
            <div className="karaoke-track-name">{fileName}</div>
            <button className="btn-text" onClick={reset}>
              Start over
            </button>
          </div>

          <audio
            ref={instRef}
            src={instUrl}
            preload="auto"
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
            onEnded={() => {
              vocalRef.current?.pause();
              setIsPlaying(false);
            }}
          />
          <audio ref={vocalRef} src={vocalsUrl} preload="auto" />

          <div className="karaoke-transport">
            <button className="fp-play karaoke-play" onClick={togglePlay} aria-label={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying ? <IconPause size={26} /> : <IconPlay size={26} style={{ marginLeft: 2 }} />}
            </button>
            <div className="karaoke-timeline">
              <input
                type="range"
                className="slider-timeline karaoke-slider"
                min={0}
                max={duration || 100}
                step={0.25}
                value={Math.min(currentTime, duration || 100)}
                onChange={(e) => seek(parseFloat(e.target.value))}
                aria-label="Seek"
              />
              <div className="fp-times karaoke-times">
                <span>{fmt(currentTime)}</span>
                <span>-{fmt(Math.max(0, duration - currentTime))}</span>
              </div>
            </div>
          </div>

          <div className="karaoke-fader">
            <div className="karaoke-fader-label">
              <IconMic size={16} />
              <span>Vocals</span>
              <b>{Math.round(vocalLevel * 100)}%</b>
            </div>
            <input
              type="range"
              className="slider-volume wide"
              min={0}
              max={1}
              step={0.05}
              value={vocalLevel}
              onChange={(e) => setVocalLevel(parseFloat(e.target.value))}
              aria-label="Vocal level"
            />
            <div className="karaoke-fader-hints">
              <span>Karaoke</span>
              <span>Full mix</span>
            </div>
          </div>

          <div className="karaoke-downloads">
            <a className="btn-secondary btn-iconed" href={instUrl} download>
              <IconDownload size={16} /> Instrumental
            </a>
            <a className="btn-secondary btn-iconed" href={vocalsUrl} download>
              <IconDownload size={16} /> Vocals
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
