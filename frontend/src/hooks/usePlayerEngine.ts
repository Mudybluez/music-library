// Playback engine: wraps the YouTube IFrame player and owns the playback
// model — source context, user "Up Next" queue, shuffle, repeat, autoplay
// and the volume-ramp crossfade between tracks.

import { useEffect, useRef, useState } from 'react';
import type { AppSettings, RepeatMode, Track } from '../types';

const POLL_MS = 250;
const RAMP_STEP_MS = 60;

interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
  cueVideoById(opts: { videoId: string; startSeconds?: number }): void;
  setVolume(volume: number): void;
  getCurrentTime(): number;
  getDuration(): number;
}

export interface PlayerEngine {
  current: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  upNext: Track[];
  sourceList: Track[];
  sourceIndex: number;
  playContext(list: Track[], index: number): void;
  enqueueNext(track: Track): void;
  enqueueLast(track: Track): void;
  removeFromUpNext(index: number): void;
  clearUpNext(): void;
  playUpNextAt(index: number): void;
  next(): void;
  prev(): void;
  togglePlay(): void;
  seek(seconds: number): void;
  setVolume(v: number): void;
  toggleMute(): void;
  toggleShuffle(): void;
  cycleRepeat(): void;
}

function parseDuration(text: string): number {
  const parts = text.split(':').map((p) => parseInt(p, 10));
  if (parts.some(Number.isNaN)) return 0;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function usePlayerEngine(
  initialList: Track[],
  settings: AppSettings,
  onTrackStart?: (track: Track) => void
): PlayerEngine {
  const [sourceList, setSourceList] = useState<Track[]>(initialList);
  const [sourceIndex, setSourceIndex] = useState(0);
  const [upNext, setUpNext] = useState<Track[]>([]);
  const [current, setCurrent] = useState<Track | null>(initialList[0] ?? null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialList[0] ? parseDuration(initialList[0].duration) : 0);
  const [volume, setVolumeState] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');

  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const rampTimerRef = useRef<number | null>(null);
  // Track id we already auto-advanced from (crossfade early-advance guard).
  const advancedFromRef = useRef<string | null>(null);
  // Latest state snapshot for interval/event callbacks.
  const stateRef = useRef({
    sourceList,
    sourceIndex,
    upNext,
    current,
    isPlaying,
    volume,
    muted,
    shuffle,
    repeat,
    settings,
  });
  stateRef.current = { sourceList, sourceIndex, upNext, current, isPlaying, volume, muted, shuffle, repeat, settings };

  const onTrackStartRef = useRef(onTrackStart);
  onTrackStartRef.current = onTrackStart;

  const effectiveVolume = () =>
    stateRef.current.muted ? 0 : Math.round(stateRef.current.volume * 100);

  function cancelRamp() {
    if (rampTimerRef.current !== null) {
      window.clearInterval(rampTimerRef.current);
      rampTimerRef.current = null;
    }
  }

  function rampVolume(from: number, to: number, ms: number, done?: () => void) {
    cancelRamp();
    const player = playerRef.current;
    if (!player) {
      done?.();
      return;
    }
    const steps = Math.max(1, Math.round(ms / RAMP_STEP_MS));
    let step = 0;
    player.setVolume(from);
    rampTimerRef.current = window.setInterval(() => {
      step++;
      const v = from + ((to - from) * step) / steps;
      player.setVolume(Math.max(0, Math.min(100, v)));
      if (step >= steps) {
        cancelRamp();
        done?.();
      }
    }, RAMP_STEP_MS);
  }

  function startTrack(track: Track, play: boolean) {
    const player = playerRef.current;
    setCurrent(track);
    setCurrentTime(0);
    setDuration(parseDuration(track.duration));
    advancedFromRef.current = null;

    if (!player || !readyRef.current) return;

    const { settings: st, isPlaying: playing } = stateRef.current;
    const doLoad = () => {
      if (play) {
        player.loadVideoById({ videoId: track.id, startSeconds: 0 });
        if (st.crossfade) {
          rampVolume(0, effectiveVolume(), Math.min(2500, (st.crossfadeSeconds * 1000) / 2));
        } else {
          player.setVolume(effectiveVolume());
        }
        setIsPlaying(true);
      } else {
        player.cueVideoById({ videoId: track.id, startSeconds: 0 });
        setIsPlaying(false);
      }
    };

    if (play && st.crossfade && playing) {
      rampVolume(effectiveVolume(), 0, Math.min(1200, (st.crossfadeSeconds * 1000) / 3), doLoad);
    } else {
      cancelRamp();
      doLoad();
    }

    if (play) onTrackStartRef.current?.(track);
  }

  function pickNextIndex(manual: boolean): number | null {
    const { sourceList: list, sourceIndex: idx, shuffle: sh, repeat: rp } = stateRef.current;
    if (!list.length) return null;
    if (sh) {
      // Random index different from the current one.
      if (list.length === 1) return rp === 'all' || manual ? 0 : null;
      let n = idx;
      while (n === idx) n = Math.floor(Math.random() * list.length);
      return n;
    }
    const nextIdx = idx + 1;
    if (nextIdx < list.length) return nextIdx;
    if (rp === 'all' || manual) return 0;
    return null; // end of context
  }

  function advance(manual: boolean) {
    const { upNext: queue, sourceList: list } = stateRef.current;
    if (queue.length) {
      const [head, ...rest] = queue;
      setUpNext(rest);
      startTrack(head, true);
      return;
    }
    const nextIdx = pickNextIndex(manual);
    if (nextIdx === null) {
      setIsPlaying(false);
      playerRef.current?.pauseVideo();
      return;
    }
    setSourceIndex(nextIdx);
    startTrack(list[nextIdx], true);
  }

  function handleEnded() {
    const { repeat: rp, settings: st } = stateRef.current;
    if (rp === 'one') {
      playerRef.current?.seekTo(0, true);
      playerRef.current?.playVideo();
      return;
    }
    if (st.autoplayNext || rp === 'all') {
      advance(false);
    } else {
      setIsPlaying(false);
    }
  }

  // ---- YouTube IFrame bootstrap ----
  useEffect(() => {
    const init = () => {
      if (playerRef.current) return;
      const YT = (window as any).YT;
      if (!YT?.Player) return;
      playerRef.current = new YT.Player('youtube-player', {
        height: '100%',
        width: '100%',
        videoId: stateRef.current.current?.id,
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1 },
        events: {
          onReady: (event: { target: YTPlayer }) => {
            readyRef.current = true;
            event.target.setVolume(effectiveVolume());
            const d = event.target.getDuration();
            if (d) setDuration(d);
          },
          onStateChange: (event: { data: number; target: YTPlayer }) => {
            if (event.data === 1) {
              setIsPlaying(true);
              const d = event.target.getDuration();
              if (d) setDuration(d);
            } else if (event.data === 0) {
              handleEnded();
            } else if (event.data === 2) {
              setIsPlaying(false);
            }
          },
        },
      }) as YTPlayer;
    };

    if ((window as any).YT?.Player) {
      init();
      return;
    }
    if (!document.getElementById('youtube-iframe-api')) {
      const tag = document.createElement('script');
      tag.id = 'youtube-iframe-api';
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    }
    const prev = (window as any).onYouTubeIframeAPIReady;
    (window as any).onYouTubeIframeAPIReady = () => {
      prev?.();
      init();
    };
    // The YT player instance is intentionally kept for the app lifetime —
    // destroying it would reload the iframe on every remount.
  }, []);

  // ---- Time polling + crossfade early-advance ----
  useEffect(() => {
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || !readyRef.current || !stateRef.current.isPlaying) return;
      const time = player.getCurrentTime();
      const dur = player.getDuration();
      setCurrentTime(time);
      if (dur) setDuration(dur);

      const { settings: st, repeat: rp, current: cur } = stateRef.current;
      if (
        st.crossfade &&
        rp !== 'one' &&
        st.autoplayNext &&
        dur > st.crossfadeSeconds + 2 &&
        dur - time <= st.crossfadeSeconds &&
        cur &&
        advancedFromRef.current !== cur.id
      ) {
        advancedFromRef.current = cur.id;
        advance(false);
      }
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Keep player volume in sync when not ramping.
  useEffect(() => {
    if (rampTimerRef.current === null && playerRef.current && readyRef.current) {
      playerRef.current.setVolume(muted ? 0 : Math.round(volume * 100));
    }
  }, [volume, muted]);

  return {
    current,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeat,
    upNext,
    sourceList,
    sourceIndex,
    playContext(list, index) {
      setSourceList(list);
      setSourceIndex(index);
      const track = list[index];
      if (track) startTrack(track, true);
    },
    enqueueNext(track) {
      setUpNext((q) => [track, ...q]);
    },
    enqueueLast(track) {
      setUpNext((q) => [...q, track]);
    },
    removeFromUpNext(index) {
      setUpNext((q) => q.filter((_, i) => i !== index));
    },
    clearUpNext() {
      setUpNext([]);
    },
    playUpNextAt(index) {
      const track = stateRef.current.upNext[index];
      if (!track) return;
      setUpNext((q) => q.slice(index + 1));
      startTrack(track, true);
    },
    next() {
      advance(true);
    },
    prev() {
      const player = playerRef.current;
      if (stateRef.current.isPlaying && player && player.getCurrentTime() > 3) {
        player.seekTo(0, true);
        setCurrentTime(0);
        return;
      }
      const { sourceList: list, sourceIndex: idx } = stateRef.current;
      if (!list.length) return;
      const prevIdx = (idx - 1 + list.length) % list.length;
      setSourceIndex(prevIdx);
      startTrack(list[prevIdx], true);
    },
    togglePlay() {
      const player = playerRef.current;
      if (!player || !readyRef.current) return;
      if (stateRef.current.isPlaying) {
        player.pauseVideo();
        setIsPlaying(false);
      } else {
        player.setVolume(effectiveVolume());
        player.playVideo();
        setIsPlaying(true);
        if (stateRef.current.current) onTrackStartRef.current?.(stateRef.current.current);
      }
    },
    seek(seconds) {
      setCurrentTime(seconds);
      playerRef.current?.seekTo(seconds, true);
    },
    setVolume(v) {
      setVolumeState(v);
      setMuted(false);
    },
    toggleMute() {
      setMuted((m) => !m);
    },
    toggleShuffle() {
      setShuffle((s) => !s);
    },
    cycleRepeat() {
      setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
    },
  };
}
