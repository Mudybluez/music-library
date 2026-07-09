import React, { useState, useEffect, useRef } from 'react';

interface Track {
  id: number;
  title: string;
  artist: string;
  album: string;
  duration: string;
  url: string;
  coverUrl: string;
  gradientStart: string;
  gradientEnd: string;
  lyrics: { time: number; text: string }[];
}

const TRACKS: Track[] = [
  {
    id: 1,
    title: "Midnight Chillout",
    artist: "Aura Soundscape",
    album: "Neon Dreams",
    duration: "6:12",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    coverUrl: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=300&h=300&fit=crop",
    gradientStart: "#ff5e62",
    gradientEnd: "#ff9966",
    lyrics: [
      { time: 0, text: "🎵 (Instrumental Intro) 🎵" },
      { time: 10, text: "Walking through the neon streets..." },
      { time: 15, text: "Feel the rain beneath my feet" },
      { time: 20, text: "Underneath the purple lights" },
      { time: 25, text: "We will fly into the night" },
      { time: 30, text: "Take my hand and feel the flow" },
      { time: 35, text: "Where we end up, we don't know" },
      { time: 40, text: "🎵 (Synthwave Solo) 🎵" }
    ]
  },
  {
    id: 2,
    title: "Urban Horizon",
    artist: "Lofi Beats Collective",
    album: "Coffee & Vinyl",
    duration: "7:05",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
    coverUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&h=300&fit=crop",
    gradientStart: "#3a7bd5",
    gradientEnd: "#3a6073",
    lyrics: [
      { time: 0, text: "🎵 (Chill Saxophone Intro) 🎵" },
      { time: 12, text: "Grab your cup, watch the sun go down" },
      { time: 18, text: "Silent whispers in the busy town" },
      { time: 24, text: "Lofi chords echoing in my mind" },
      { time: 30, text: "Looking back at the years behind" },
      { time: 36, text: "Time is ticking but we stand still" },
      { time: 42, text: "Sipping coffee on the window sill" }
    ]
  },
  {
    id: 3,
    title: "Golden Hour Jam",
    artist: "Sunset Horizon",
    album: "Summer Vibes",
    duration: "5:44",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
    coverUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300&h=300&fit=crop",
    gradientStart: "#f857a6",
    gradientEnd: "#ff5858",
    lyrics: [
      { time: 0, text: "🎵 (Acoustic Guitar Intro) 🎵" },
      { time: 8, text: "Summer air, warm and sweet" },
      { time: 14, text: "Dancing barefoot on the street" },
      { time: 20, text: "Sun is setting in your eyes" },
      { time: 26, text: "Golden colors paint the skies" },
      { time: 32, text: "Keep this moment in a frame" },
      { time: 38, text: "Whispering your lovely name" }
    ]
  }
];

function App() {
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  
  // DJ Crossfade & Advanced controls
  const [crossfadeDuration, setCrossfadeDuration] = useState(4); // seconds
  const [isCrossfadeEnabled, setIsCrossfadeEnabled] = useState(true);
  const [vocalRemovalLevel, setVocalRemovalLevel] = useState(0); // 0 (original) to 1 (karaoke phase-cancelled)
  const [activeTab, setActiveTab] = useState('browse');
  const [showLyrics, setShowLyrics] = useState(false);
  const [currentLyricIndex, setCurrentLyricIndex] = useState(0);

  const activeTrack = TRACKS[currentTrackIndex];

  // Web Audio API refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  
  // Phase Cancellation (Vocal Splitter) nodes
  const splitterNodeRef = useRef<ChannelSplitterNode | null>(null);
  const mergerNodeRef = useRef<ChannelMergerNode | null>(null);
  const originalGainLRef = useRef<GainNode | null>(null);
  const originalGainRRef = useRef<GainNode | null>(null);
  const vocalCancelLRef = useRef<GainNode | null>(null);
  const vocalCancelRRef = useRef<GainNode | null>(null);
  const invertGainRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  // Initialize Audio Element and hook it up to Web Audio API
  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = "anonymous";
    audioElementRef.current = audio;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const handleLoadedMetadata = () => {
      setDuration(audio.duration || 0);
    };

    const handleEnded = () => {
      handleNextTrack();
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.pause();
    };
  }, []);

  // Update track source when index changes
  useEffect(() => {
    if (audioElementRef.current) {
      const wasPlaying = isPlaying;
      audioElementRef.current.src = activeTrack.url;
      audioElementRef.current.load();
      if (wasPlaying) {
        audioElementRef.current.play().catch(err => console.log("Playback failed:", err));
      } else {
        setCurrentTime(0);
      }
    }
  }, [currentTrackIndex]);

  // Sync lyrics tracking
  useEffect(() => {
    const lines = activeTrack.lyrics;
    let activeIndex = 0;
    for (let i = 0; i < lines.length; i++) {
      if (currentTime >= lines[i].time) {
        activeIndex = i;
      }
    }
    setCurrentLyricIndex(activeIndex);

    // Auto-scroll lyrics container
    if (showLyrics) {
      const activeElement = document.getElementById(`lyric-line-${activeIndex}`);
      if (activeElement) {
        activeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [currentTime, showLyrics, currentTrackIndex]);

  // Web Audio Setup on User Gesture (Play)
  const initWebAudio = () => {
    if (!audioContextRef.current && audioElementRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;

      const source = ctx.createMediaElementSource(audioElementRef.current);
      sourceNodeRef.current = source;

      // Create Nodes
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);
      
      const originalGainL = ctx.createGain();
      const originalGainR = ctx.createGain();
      
      const vocalCancelL = ctx.createGain();
      const vocalCancelR = ctx.createGain();
      const invertGain = ctx.createGain(); // For phase inversion
      invertGain.gain.value = -1; // Invert Right channel phase

      const masterGain = ctx.createGain();

      // Store refs
      splitterNodeRef.current = splitter;
      mergerNodeRef.current = merger;
      originalGainLRef.current = originalGainL;
      originalGainRRef.current = originalGainR;
      vocalCancelLRef.current = vocalCancelL;
      vocalCancelRRef.current = vocalCancelR;
      invertGainRef.current = invertGain;
      masterGainRef.current = masterGain;

      // Connections:
      // Source -> Splitter
      source.connect(splitter);

      // Path A: Original Stereo Mix
      splitter.connect(originalGainL, 0);
      splitter.connect(originalGainR, 1);
      originalGainL.connect(merger, 0, 0);
      originalGainR.connect(merger, 0, 1);

      // Path B: Karaoke Phase Cancellation (Left - Right)
      // L goes directly to Left and Right of Merger
      splitter.connect(vocalCancelL, 0);
      vocalCancelL.connect(merger, 0, 0);
      vocalCancelL.connect(merger, 0, 1);

      // R goes to Inverted Gain, then to Left and Right of Merger
      splitter.connect(vocalCancelR, 1);
      vocalCancelR.connect(invertGain);
      invertGain.connect(merger, 0, 0);
      invertGain.connect(merger, 0, 1);

      // Merger -> Master Gain -> Destination
      merger.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Initial Mix balances
      updateAudioProcessorMix(vocalRemovalLevel);
    }
  };

  // Adjust Phase Cancellation mix
  const updateAudioProcessorMix = (vocalRemoval: number) => {
    // vocalRemoval slider: 0 means full original mix, 1 means full voice cancelled
    const origMix = 1 - vocalRemoval;
    const cancelMix = vocalRemoval * 0.7; // Cap cancelMix slightly to maintain volume stability

    if (originalGainLRef.current) originalGainLRef.current.gain.value = origMix;
    if (originalGainRRef.current) originalGainRRef.current.gain.value = origMix;
    if (vocalCancelLRef.current) vocalCancelLRef.current.gain.value = cancelMix;
    if (vocalCancelRRef.current) vocalCancelRRef.current.gain.value = cancelMix;
  };

  useEffect(() => {
    updateAudioProcessorMix(vocalRemovalLevel);
  }, [vocalRemovalLevel]);

  // Adjust volume
  useEffect(() => {
    if (audioElementRef.current) {
      audioElementRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  // Play/Pause handler
  const handlePlayPause = () => {
    initWebAudio();
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }

    if (audioElementRef.current) {
      if (isPlaying) {
        audioElementRef.current.pause();
        setIsPlaying(false);
      } else {
        audioElementRef.current.play().catch(err => console.log("Playback failed:", err));
        setIsPlaying(true);
      }
    }
  };

  const handleNextTrack = () => {
    initWebAudio();
    // Simulate DJ crossfade or simply skip
    if (isCrossfadeEnabled && masterGainRef.current && audioContextRef.current) {
      const ctx = audioContextRef.current;
      const gain = masterGainRef.current.gain;
      // Quick crossfade transition
      gain.setValueAtTime(gain.value, ctx.currentTime);
      gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
      
      setTimeout(() => {
        setCurrentTrackIndex((prevIndex) => (prevIndex + 1) % TRACKS.length);
        gain.setValueAtTime(0, ctx.currentTime);
        gain.linearRampToValueAtTime(1, ctx.currentTime + 0.6);
      }, 400);
    } else {
      setCurrentTrackIndex((prevIndex) => (prevIndex + 1) % TRACKS.length);
    }
    setIsPlaying(true);
  };

  const handlePrevTrack = () => {
    initWebAudio();
    if (currentTime > 5) {
      if (audioElementRef.current) audioElementRef.current.currentTime = 0;
    } else {
      setCurrentTrackIndex((prevIndex) => (prevIndex - 1 + TRACKS.length) % TRACKS.length);
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (audioElementRef.current) {
      audioElementRef.current.currentTime = val;
    }
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainder = Math.floor(secs % 60);
    return `${mins}:${remainder < 10 ? '0' : ''}${remainder}`;
  };

  return (
    <div className="app-container">
      {/* Background Gradients */}
      <div className="dynamic-bg-container">
        <div 
          className="dynamic-bg-gradient" 
          style={{
            ['--dynamic-gradient-start' as any]: activeTrack.gradientStart,
            ['--dynamic-gradient-end' as any]: activeTrack.gradientEnd,
          }}
        />
      </div>

      {/* Sidebar navigation */}
      <div className="sidebar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '20px' }}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="var(--primary)">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 14.5c0 .83-.67 1.5-1.5 1.5s-1.5-.67-1.5-1.5.67-1.5 1.5-1.5 1.5.67 1.5 1.5zm-1.02-3.5c-.27 0-.52-.11-.7-.3l-3.48-3.48c-.39-.39-.39-1.02 0-1.41.39-.39 1.02-.39 1.41 0l2.77 2.77 6.18-6.18c.39-.39 1.02-.39 1.41 0 .39.39.39 1.02 0 1.41l-6.89 6.89c-.18.19-.43.3-.7.3z"/>
          </svg>
          <span style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'var(--font-display)', letterSpacing: '-0.3px' }}>Music Library</span>
        </div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button 
            onClick={() => setActiveTab('browse')} 
            className="glass-card" 
            style={{ 
              display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', border: 'none', width: '100%', 
              background: activeTab === 'browse' ? 'rgba(var(--primary-rgb), 0.12)' : 'transparent',
              color: activeTab === 'browse' ? 'var(--primary)' : 'var(--text-primary)',
              textAlign: 'left', fontWeight: 600, cursor: 'pointer', borderRadius: '8px' 
            }}
          >
            <span>🎧 Listen Now</span>
          </button>
          <button 
            onClick={() => setActiveTab('library')} 
            className="glass-card" 
            style={{ 
              display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', border: 'none', width: '100%', 
              background: activeTab === 'library' ? 'rgba(var(--primary-rgb), 0.12)' : 'transparent',
              color: activeTab === 'library' ? 'var(--primary)' : 'var(--text-primary)',
              textAlign: 'left', fontWeight: 600, cursor: 'pointer', borderRadius: '8px' 
            }}
          >
            <span>🗂️ Personal Library</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
          <h1>{activeTab === 'browse' ? 'Listen Now' : 'My Library'}</h1>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Hi-Res Audio</span>
            <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'var(--text-secondary)', display: 'inline-block' }} />
          </div>
        </div>

        {/* Dynamic content depending on activeTab */}
        {activeTab === 'browse' ? (
          <div>
            <h2 style={{ marginBottom: '16px' }}>Curated Lossless Tracks</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '24px' }}>
              {TRACKS.map((track, index) => (
                <div 
                  key={track.id} 
                  className="glass-card" 
                  onClick={() => {
                    setCurrentTrackIndex(index);
                    setIsPlaying(true);
                    if (audioElementRef.current) {
                      audioElementRef.current.play().catch(err => console.log(err));
                    }
                  }}
                  style={{ padding: '16px', cursor: 'pointer', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <img 
                    src={track.coverUrl} 
                    alt={track.title} 
                    style={{ width: '100%', aspectRatio: '1/1', objectFit: 'cover', borderRadius: '12px', boxShadow: '0 8px 16px rgba(0,0,0,0.1)' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '16px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{track.title}</div>
                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{track.artist}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* AI Control Center */}
            <div className="glass-card" style={{ marginTop: '40px', padding: '24px', borderRadius: '16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px' }}>
              <div>
                <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>🎤 AI Karaoke (Vocal Cancel)</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  Locally cancels center-panned vocals in real-time using phase inversion in your browser. Move to "Instrumental" for karaoke.
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600 }}>Vocal</span>
                  <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.05" 
                    value={vocalRemovalLevel} 
                    onChange={(e) => setVocalRemovalLevel(parseFloat(e.target.value))}
                    style={{ flex: 1, accentColor: 'var(--primary)' }}
                  />
                  <span style={{ fontSize: '12px', fontWeight: 600 }}>Instrumental</span>
                </div>
                <div style={{ textAlign: 'center', marginTop: '10px', fontSize: '12px', color: 'var(--primary)', fontWeight: 600 }}>
                  {vocalRemovalLevel > 0.8 ? "Vocal Suppressed (Karaoke Mode)" : vocalRemovalLevel > 0.2 ? "Vocal Reduction Active" : "Original Stereo Sound"}
                </div>
              </div>

              <div>
                <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>🎛️ DJ Crossfade Settings</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  Configures a smooth transition using Web Audio GainNodes when skipping or when a song finishes.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: 500 }}>
                    <input 
                      type="checkbox" 
                      checked={isCrossfadeEnabled} 
                      onChange={(e) => setIsCrossfadeEnabled(e.target.checked)}
                      style={{ accentColor: 'var(--primary)' }}
                    />
                    Enable Auto Crossfade
                  </label>
                  {isCrossfadeEnabled && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Crossfade Time: {crossfadeDuration}s</span>
                      <input 
                        type="range" 
                        min="1" 
                        max="8" 
                        step="1" 
                        value={crossfadeDuration} 
                        onChange={(e) => setCrossfadeDuration(parseInt(e.target.value))}
                        style={{ flex: 1, accentColor: 'var(--primary)' }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="glass-card" style={{ padding: '40px', borderRadius: '16px', textAlign: 'center' }}>
            <h3 style={{ marginBottom: '12px' }}>Your Personal Library is empty</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>Save tracks and albums to access them here.</p>
            <button 
              onClick={() => setActiveTab('browse')}
              style={{ padding: '12px 24px', backgroundColor: 'var(--primary)', color: '#fff', border: 'none', borderRadius: '24px', fontWeight: 600, cursor: 'pointer' }}
            >
              Browse music
            </button>
          </div>
        )}
      </div>

      {/* Floating Lyrics Overlay */}
      <div className={`lyrics-overlay ${showLyrics ? 'active' : ''}`}>
        <button 
          onClick={() => setShowLyrics(false)}
          style={{ position: 'absolute', top: '30px', right: '30px', background: 'none', border: 'none', color: '#fff', fontSize: '32px', cursor: 'pointer' }}
        >
          ✕
        </button>
        
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px', position: 'absolute', left: '80px', top: '10%' }}>
          <img 
            src={activeTrack.coverUrl} 
            alt={activeTrack.title} 
            style={{ width: '220px', height: '220px', borderRadius: '16px', objectFit: 'cover', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}
          />
          <div style={{ color: '#fff', textAlign: 'center' }}>
            <h2 style={{ color: '#fff' }}>{activeTrack.title}</h2>
            <div style={{ color: 'rgba(255,255,255,0.6)', marginTop: '4px' }}>{activeTrack.artist}</div>
          </div>
        </div>

        <div className="lyrics-container">
          {activeTrack.lyrics.map((line, index) => (
            <div 
              key={index}
              id={`lyric-line-${index}`}
              className={`lyric-line ${index === currentLyricIndex ? 'active' : index < currentLyricIndex ? 'past' : ''}`}
              onClick={() => {
                if (audioElementRef.current) {
                  audioElementRef.current.currentTime = line.time;
                  setCurrentTime(line.time);
                }
              }}
            >
              {line.text}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Sticky Player Bar */}
      <div className="player-bar">
        {/* Left: Track Details */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <img 
            src={activeTrack.coverUrl} 
            alt={activeTrack.title} 
            style={{ width: '56px', height: '56px', borderRadius: '8px', objectFit: 'cover' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', overflow: 'hidden' }}>
            <div style={{ fontWeight: 600, fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeTrack.title}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeTrack.artist}</div>
          </div>
        </div>

        {/* Center: Controls & Timeline */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            {/* Prev button */}
            <button onClick={handlePrevTrack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6L18 18V6z"/>
              </svg>
            </button>

            {/* Play/Pause button */}
            <button onClick={handlePlayPause} className="btn-play-pause">
              {isPlaying ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '3px' }}>
                  <path d="M8 5v14l11-7z"/>
                </svg>
              )}
            </button>

            {/* Next button */}
            <button onClick={handleNextTrack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 18l8.5-6L6 6zm9-12v12h2V6z"/>
              </svg>
            </button>
          </div>

          {/* Timeline slider */}
          <div style={{ display: 'flex', alignItems: 'center', width: '100%', gap: '12px', maxWidth: '600px' }}>
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)', minWidth: '30px', textAlign: 'right' }}>{formatTime(currentTime)}</span>
            <input 
              type="range" 
              className="slider-timeline"
              min="0" 
              max={duration || 100} 
              value={currentTime} 
              onChange={handleSeek}
            />
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)', minWidth: '30px' }}>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Right: Volume & Extra toggles */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '20px' }}>
          {/* Lyrics toggle */}
          <button 
            onClick={() => setShowLyrics(!showLyrics)}
            style={{ 
              background: 'none', border: 'none', cursor: 'pointer', 
              color: showLyrics ? 'var(--primary)' : 'var(--text-primary)',
              fontSize: '18px', display: 'flex', alignItems: 'center' 
            }}
            title="Toggle Synced Lyrics"
          >
            💬
          </button>

          {/* Volume slider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button 
              onClick={() => setIsMuted(!isMuted)} 
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)', display: 'flex', alignItems: 'center' }}
            >
              {isMuted || volume === 0 ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.21.05-.42.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.03c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>
                </svg>
              ) : volume < 0.4 ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M7 9v6h4l5 5V4l-5 5H7zm11.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
                </svg>
              )}
            </button>
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.05" 
              value={volume} 
              onChange={(e) => {
                setVolume(parseFloat(e.target.value));
                setIsMuted(false);
              }}
              style={{ width: '80px', accentColor: 'var(--primary)' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
