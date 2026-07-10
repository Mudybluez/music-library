// Playback engine: owns the playback model — source context, user "Up Next"
// queue, shuffle, repeat, autoplay — on top of TWO YouTube IFrame players
// (deck A / deck B). Track changes with crossfade enabled are mixed like a
// DJ transition: the next track starts on the standby deck at zero volume
// while the current one keeps playing, and an equal-power gain ramp swaps
// them over the configured duration.

import { useEffect, useRef, useState } from 'react';
import type { AppSettings, RepeatMode, Track } from '../types';

const POLL_MS = 250;
const RAMP_STEP_MS = 50;

interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
  cueVideoById(opts: { videoId: string; startSeconds?: number }): void;
  setVolume(volume: number): void;
  getCurrentTime(): number;
  getDuration(): number;
}

type DeckKey = 'a' | 'b';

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
  /** Which deck is audible — App shows this deck's iframe in video mode. */
  activeDeck: DeckKey;
  /** Karaoke: separated stems replace the YT audio for the current track. */
  karaokeActive: boolean;
  vocalLevel: number;
  activateKaraoke(vocalsUrl: string, instrumentalUrl: string): void;
  deactivateKaraoke(): void;
  setVocalLevel(v: number): void;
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
  const [activeDeck, setActiveDeck] = useState<DeckKey>('a');
  const [karaokeActive, setKaraokeActive] = useState(false);
  const [vocalLevel, setVocalLevelState] = useState(0.15);

  const decksRef = useRef<{ a: YTPlayer | null; b: YTPlayer | null }>({ a: null, b: null });
  // Karaoke stem elements (vocal + instrumental), created lazily.
  const stemsRef = useRef<{ vocal: HTMLAudioElement; inst: HTMLAudioElement } | null>(null);
  const karaokeActiveRef = useRef(false);
  const readyRef = useRef<{ a: boolean; b: boolean }>({ a: false, b: false });
  const activeDeckRef = useRef<DeckKey>('a');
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

  const activePlayer = () => decksRef.current[activeDeckRef.current];
  const standbyKey = (): DeckKey => (activeDeckRef.current === 'a' ? 'b' : 'a');

  function cancelRamp() {
    if (rampTimerRef.current !== null) {
      window.clearInterval(rampTimerRef.current);
      rampTimerRef.current = null;
    }
  }

  /**
   * Equal-power crossfade ramp: fades `incoming` from 0 to the user volume
   * while `outgoing` (when present) fades to 0, then runs `done`.
   */
  function ramp(incoming: YTPlayer | null, outgoing: YTPlayer | null, ms: number, done?: () => void) {
    cancelRamp();
    const steps = Math.max(1, Math.round(ms / RAMP_STEP_MS));
    let step = 0;
    rampTimerRef.current = window.setInterval(() => {
      step++;
      const t = Math.min(1, step / steps);
      const target = effectiveVolume();
      // Equal-power curves keep the perceived loudness flat mid-transition.
      incoming?.setVolume(Math.round(target * Math.sin((t * Math.PI) / 2)));
      outgoing?.setVolume(Math.round(target * Math.cos((t * Math.PI) / 2)));
      if (step >= steps) {
        cancelRamp();
        done?.();
      }
    }, RAMP_STEP_MS);
  }

  function announce(track: Track) {
    setCurrent(track);
    setCurrentTime(0);
    setDuration(parseDuration(track.duration));
    advancedFromRef.current = null;
  }

  // ---- Karaoke stems ----

  function ensureStems() {
    if (!stemsRef.current) {
      const vocal = new Audio();
      const inst = new Audio();
      vocal.preload = 'auto';
      inst.preload = 'auto';
      inst.onended = () => {
        if (karaokeActiveRef.current) {
          vocal.pause();
          handleEnded();
        }
      };
      stemsRef.current = { vocal, inst };
    }
    return stemsRef.current;
  }

  function stopKaraoke() {
    if (!karaokeActiveRef.current) return;
    const stems = stemsRef.current;
    stems?.vocal.pause();
    stems?.inst.pause();
    karaokeActiveRef.current = false;
    setKaraokeActive(false);
  }

  function activateKaraoke(vocalsUrl: string, instrumentalUrl: string) {
    const player = activePlayer();
    const stems = ensureStems();
    const position = player && readyRef.current[activeDeckRef.current] ? player.getCurrentTime() : 0;

    cancelRamp();
    player?.pauseVideo();
    decksRef.current[standbyKey()]?.pauseVideo();

    stems.vocal.src = vocalsUrl;
    stems.inst.src = instrumentalUrl;
    stems.vocal.currentTime = position;
    stems.inst.currentTime = position;
    stems.inst.volume = stateRef.current.muted ? 0 : stateRef.current.volume;
    stems.vocal.volume = stateRef.current.muted ? 0 : stateRef.current.volume * vocalLevel;

    karaokeActiveRef.current = true;
    setKaraokeActive(true);

    // Entering karaoke always starts singing from the current position.
    void Promise.all([stems.inst.play(), stems.vocal.play()])
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }

  function deactivateKaraoke() {
    if (!karaokeActiveRef.current) return;
    const stems = stemsRef.current;
    const position = stems?.inst.currentTime ?? 0;
    const wasPlaying = stateRef.current.isPlaying;
    stopKaraoke();
    const player = activePlayer();
    if (player && readyRef.current[activeDeckRef.current]) {
      player.seekTo(position, true);
      player.setVolume(effectiveVolume());
      if (wasPlaying) player.playVideo();
    }
  }

  /** Plain (non-mixed) start on the active deck. */
  function startTrack(track: Track, play: boolean) {
    stopKaraoke(); // stems belong to the previous track
    announce(track);
    const player = activePlayer();
    if (!player || !readyRef.current[activeDeckRef.current]) return;
    cancelRamp();
    // Silence whatever the standby deck may be doing.
    decksRef.current[standbyKey()]?.pauseVideo();
    if (play) {
      player.loadVideoById({ videoId: track.id, startSeconds: 0 });
      player.setVolume(effectiveVolume());
      setIsPlaying(true);
      onTrackStartRef.current?.(track);
    } else {
      player.cueVideoById({ videoId: track.id, startSeconds: 0 });
      setIsPlaying(false);
    }
  }

  /** DJ transition: overlap the outgoing and incoming decks. */
  function crossfadeTo(track: Track) {
    stopKaraoke();
    const outKey = activeDeckRef.current;
    const inKey = standbyKey();
    const outgoing = decksRef.current[outKey];
    const incoming = decksRef.current[inKey];
    if (!incoming || !readyRef.current[inKey]) {
      startTrack(track, true);
      return;
    }

    announce(track);
    // The incoming deck becomes the audible one immediately: polling and
    // seek/volume controls follow it while the old deck fades out under it.
    activeDeckRef.current = inKey;
    setActiveDeck(inKey);

    incoming.setVolume(0);
    incoming.loadVideoById({ videoId: track.id, startSeconds: 0 });
    setIsPlaying(true);

    const ms = Math.max(1000, stateRef.current.settings.crossfadeSeconds * 1000);
    ramp(incoming, outgoing, ms, () => {
      outgoing?.pauseVideo();
      outgoing?.setVolume(effectiveVolume());
    });

    onTrackStartRef.current?.(track);
  }

  /** Smooth single-deck handover: fade the current track out, then the
   *  next one in — no overlap. */
  function fadeTo(track: Track) {
    stopKaraoke();
    const player = activePlayer();
    if (!player || !readyRef.current[activeDeckRef.current]) {
      startTrack(track, true);
      return;
    }
    announce(track);
    setIsPlaying(true);
    decksRef.current[standbyKey()]?.pauseVideo();
    const half = Math.max(400, (stateRef.current.settings.crossfadeSeconds * 1000) / 2);
    ramp(null, player, half, () => {
      player.loadVideoById({ videoId: track.id, startSeconds: 0 });
      ramp(player, null, half);
    });
    onTrackStartRef.current?.(track);
  }

  /** Route a track change through the configured transition mode. */
  function transition(track: Track, play: boolean) {
    const { settings: st, isPlaying: playing } = stateRef.current;
    if (!play || !playing || st.transition === 'off') {
      startTrack(track, play);
    } else if (st.transition === 'mix' && readyRef.current[standbyKey()]) {
      crossfadeTo(track);
    } else if (st.transition === 'fade') {
      fadeTo(track);
    } else {
      startTrack(track, play);
    }
  }

  function pickNextIndex(manual: boolean): number | null {
    const { sourceList: list, sourceIndex: idx, shuffle: sh, repeat: rp } = stateRef.current;
    if (!list.length) return null;
    if (sh) {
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
      transition(head, true);
      return;
    }
    const nextIdx = pickNextIndex(manual);
    if (nextIdx === null) {
      setIsPlaying(false);
      activePlayer()?.pauseVideo();
      return;
    }
    setSourceIndex(nextIdx);
    transition(list[nextIdx], true);
  }

  function handleEnded() {
    const { repeat: rp, settings: st } = stateRef.current;
    if (rp === 'one') {
      activePlayer()?.seekTo(0, true);
      activePlayer()?.playVideo();
      return;
    }
    if (st.autoplayNext || rp === 'all') {
      advance(false);
    } else {
      setIsPlaying(false);
    }
  }

  // ---- YouTube IFrame bootstrap (two decks) ----
  useEffect(() => {
    const init = () => {
      const YT = (window as any).YT;
      if (!YT?.Player || decksRef.current.a) return;

      const mkDeck = (key: DeckKey, videoId?: string) =>
        new YT.Player(`youtube-player-${key}`, {
          height: '100%',
          width: '100%',
          videoId,
          playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1 },
          events: {
            onReady: (event: { target: YTPlayer }) => {
              readyRef.current[key] = true;
              event.target.setVolume(effectiveVolume());
              if (key === 'a') {
                const d = event.target.getDuration();
                if (d) setDuration(d);
              }
            },
            onStateChange: (event: { data: number; target: YTPlayer }) => {
              // Only the audible deck drives UI state; the fading deck's
              // pause/end events must not flip isPlaying or re-advance.
              if (key !== activeDeckRef.current) return;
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

      // Deck B is created with the same cued video: a YT player constructed
      // WITHOUT a videoId may never fire onReady, which left the deck
      // permanently "not ready" — crossfades then fell back to an instant
      // cut instead of mixing.
      decksRef.current.a = mkDeck('a', stateRef.current.current?.id);
      decksRef.current.b = mkDeck('b', stateRef.current.current?.id);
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
    // Both YT player instances are intentionally kept for the app lifetime —
    // destroying them would reload the iframes on every remount.
  }, []);

  // ---- Time polling + crossfade early-advance ----
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!stateRef.current.isPlaying) return;
      // Karaoke: the stems are the source of truth for time/duration.
      if (karaokeActiveRef.current) {
        const inst = stemsRef.current?.inst;
        if (inst) {
          setCurrentTime(inst.currentTime);
          if (inst.duration && Number.isFinite(inst.duration)) setDuration(inst.duration);
        }
        return; // no crossfade early-advance while singing
      }
      const player = activePlayer();
      if (!player || !readyRef.current[activeDeckRef.current]) return;
      const time = player.getCurrentTime();
      const dur = player.getDuration();
      setCurrentTime(time);
      if (dur) setDuration(dur);

      // Start the transition before the outgoing track ends: the DJ mix
      // needs the overlap window, the fade needs room to ramp down.
      const { settings: st, repeat: rp, current: cur } = stateRef.current;
      if (
        st.transition !== 'off' &&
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

  // Keep the audible deck's volume in sync when not mid-ramp.
  useEffect(() => {
    if (karaokeActiveRef.current && stemsRef.current) {
      stemsRef.current.inst.volume = muted ? 0 : volume;
      stemsRef.current.vocal.volume = muted ? 0 : volume * vocalLevel;
      return;
    }
    if (rampTimerRef.current === null) {
      const player = activePlayer();
      if (player && readyRef.current[activeDeckRef.current]) {
        player.setVolume(muted ? 0 : Math.round(volume * 100));
      }
    }
  }, [volume, muted, activeDeck, vocalLevel, karaokeActive]);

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
    activeDeck,
    karaokeActive,
    vocalLevel,
    activateKaraoke,
    deactivateKaraoke,
    setVocalLevel(v) {
      setVocalLevelState(v);
      if (karaokeActiveRef.current && stemsRef.current) {
        stemsRef.current.vocal.volume = stateRef.current.muted ? 0 : stateRef.current.volume * v;
      }
    },
    playContext(list, index) {
      setSourceList(list);
      setSourceIndex(index);
      const track = list[index];
      if (track) transition(track, true);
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
      transition(track, true);
    },
    next() {
      advance(true);
    },
    prev() {
      const player = activePlayer();
      if (stateRef.current.isPlaying && player && player.getCurrentTime() > 3) {
        player.seekTo(0, true);
        setCurrentTime(0);
        return;
      }
      const { sourceList: list, sourceIndex: idx } = stateRef.current;
      if (!list.length) return;
      const prevIdx = (idx - 1 + list.length) % list.length;
      setSourceIndex(prevIdx);
      transition(list[prevIdx], true);
    },
    togglePlay() {
      if (karaokeActiveRef.current && stemsRef.current) {
        const { vocal, inst } = stemsRef.current;
        if (stateRef.current.isPlaying) {
          vocal.pause();
          inst.pause();
          setIsPlaying(false);
        } else {
          vocal.currentTime = inst.currentTime;
          void Promise.all([inst.play(), vocal.play()]).then(() => setIsPlaying(true));
        }
        return;
      }
      const player = activePlayer();
      if (!player || !readyRef.current[activeDeckRef.current]) return;
      if (stateRef.current.isPlaying) {
        cancelRamp();
        decksRef.current[standbyKey()]?.pauseVideo();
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
      if (karaokeActiveRef.current && stemsRef.current) {
        stemsRef.current.inst.currentTime = seconds;
        stemsRef.current.vocal.currentTime = seconds;
        return;
      }
      activePlayer()?.seekTo(seconds, true);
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
