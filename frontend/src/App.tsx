import React, { useState, useEffect, useRef } from 'react';

interface Track {
  id: string; // Archive.org identifier
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  url: string; // Resolve URL or direct URL
  gradientStart?: string;
  gradientEnd?: string;
  lyrics?: { time: number; text: string }[];
}

interface SavedTrack {
  id: number;
  track_id: string;
  title: string;
  artist: string;
  album: string;
  url: string;
  cover_url: string;
  duration: string;
}

// Curated default tracks as fallback/browse landing
const DEFAULT_TRACKS: Track[] = [
  {
    id: "opensource_audio_midnight_chill",
    title: "Midnight Chillout",
    artist: "Aura Soundscape",
    album: "Neon Dreams",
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
    id: "opensource_audio_urban_horizon",
    title: "Urban Horizon",
    artist: "Lofi Beats Collective",
    album: "Coffee & Vinyl",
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
  }
];

function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [libraryTracks, setLibraryTracks] = useState<SavedTrack[]>([]);
  const [currentTrackList, setCurrentTrackList] = useState<Track[]>(DEFAULT_TRACKS);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  
  // Auth state
  const [token, setToken] = useState<string | null>(localStorage.getItem('jwt_token'));
  const [username, setUsername] = useState<string | null>(localStorage.getItem('username'));
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // DJ Crossfade & Advanced controls
  const [isCrossfadeEnabled, setIsCrossfadeEnabled] = useState(true);
  const [vocalRemovalLevel, setVocalRemovalLevel] = useState(0); // 0 to 1
  const [activeTab, setActiveTab] = useState('browse');
  const [showLyrics, setShowLyrics] = useState(false);
  const [currentLyricIndex, setCurrentLyricIndex] = useState(0);
  
  // AI separation state
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiVocalUrl, setAiVocalUrl] = useState<string | null>(null);
  const [aiInstUrl, setAiInstUrl] = useState<string | null>(null);
  const [aiBpm, setAiBpm] = useState<number | null>(null);

  const activeTrack = currentTrackList[currentTrackIndex] || DEFAULT_TRACKS[0];

  // Web Audio API refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameIdRef = useRef<number | null>(null);

  // Splitter/Merger nodes for live phase cancellation
  const originalGainLRef = useRef<GainNode | null>(null);
  const originalGainRRef = useRef<GainNode | null>(null);
  const vocalCancelLRef = useRef<GainNode | null>(null);
  const vocalCancelRRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  // HTML5 audio elements for AI stems
  const vocalElementRef = useRef<HTMLAudioElement | null>(null);
  const instElementRef = useRef<HTMLAudioElement | null>(null);
  const vocalSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const instSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const vocalGainNodeRef = useRef<GainNode | null>(null);
  const instGainNodeRef = useRef<GainNode | null>(null);

  // API Base URLs resolver
  const getApiUrl = (service: 'auth' | 'library' | 'search' | 'ai') => {
    if (import.meta.env.PROD) {
      if (service === 'auth') return '/api/auth';
      if (service === 'library') return '/api/library';
      if (service === 'search') return '/api/search';
      if (service === 'ai') return '/api';
    }
    if (service === 'auth') return 'http://localhost:5001/api/auth';
    if (service === 'library') return 'http://localhost:5001/api/library';
    if (service === 'search') return 'http://localhost:5002/api/search';
    if (service === 'ai') return 'http://localhost:5003/api';
    return '';
  };

  // Helper to fetch saved tracks
  const fetchLibrary = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${getApiUrl('library')}/tracks`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setLibraryTracks(data);
      }
    } catch (err) {
      console.error("Failed to fetch library", err);
    }
  };

  useEffect(() => {
    if (token) {
      fetchLibrary();
    }
  }, [token]);

  // Audio setup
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
      if (animationFrameIdRef.current) cancelAnimationFrame(animationFrameIdRef.current);
    };
  }, [currentTrackIndex, currentTrackList]);

  // Reset AI stems and load track source
  useEffect(() => {
    setAiVocalUrl(null);
    setAiInstUrl(null);
    setAiBpm(null);
    
    // Stop stem audio if running
    if (vocalElementRef.current) { vocalElementRef.current.pause(); vocalElementRef.current = null; }
    if (instElementRef.current) { instElementRef.current.pause(); instElementRef.current = null; }

    if (audioElementRef.current) {
      const wasPlaying = isPlaying;
      
      // Resolve direct stream URL if it needs resolution (Archive.org links)
      if (activeTrack.url.includes('/resolve')) {
        audioElementRef.current.src = activeTrack.url;
      } else {
        audioElementRef.current.src = activeTrack.url;
      }
      
      audioElementRef.current.load();
      if (wasPlaying) {
        audioElementRef.current.play().catch(err => console.log("Playback failed:", err));
      } else {
        setCurrentTime(0);
      }
    }
  }, [currentTrackIndex, currentTrackList]);

  // Sync lyrics tracking
  useEffect(() => {
    const lines = activeTrack.lyrics || [];
    if (!lines.length) return;
    let activeIndex = 0;
    for (let i = 0; i < lines.length; i++) {
      if (currentTime >= lines[i].time) {
        activeIndex = i;
      }
    }
    setCurrentLyricIndex(activeIndex);

    if (showLyrics) {
      const activeElement = document.getElementById(`lyric-line-${activeIndex}`);
      if (activeElement) {
        activeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [currentTime, showLyrics, currentTrackIndex]);

  // Web Audio Setup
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
      const invertGain = ctx.createGain();
      invertGain.gain.value = -1;

      const masterGain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      // Store refs
      originalGainLRef.current = originalGainL;
      originalGainRRef.current = originalGainR;
      vocalCancelLRef.current = vocalCancelL;
      vocalCancelRRef.current = vocalCancelR;
      masterGainRef.current = masterGain;
      analyserNodeRef.current = analyser;

      // Connections:
      source.connect(splitter);

      // Path A: Original Stereo
      splitter.connect(originalGainL, 0);
      splitter.connect(originalGainR, 1);
      originalGainL.connect(merger, 0, 0);
      originalGainR.connect(merger, 0, 1);

      // Path B: Voice Cancellation (L - R)
      splitter.connect(vocalCancelL, 0);
      vocalCancelL.connect(merger, 0, 0);
      vocalCancelL.connect(merger, 0, 1);

      splitter.connect(vocalCancelR, 1);
      vocalCancelR.connect(invertGain);
      invertGain.connect(merger, 0, 0);
      invertGain.connect(merger, 0, 1);

      // Connect to Output
      merger.connect(analyser);
      analyser.connect(masterGain);
      masterGain.connect(ctx.destination);

      updateAudioProcessorMix(vocalRemovalLevel);
      startVisualizer();
    }
  };

  // Set up visualizer canvas drawing
  const startVisualizer = () => {
    const canvas = canvasRef.current;
    const analyser = analyserNodeRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationFrameIdRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(0, 0, 0, 0)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 2.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 1.5;

        // Draw soft Apple Music pink/red glow bars
        const red = 250;
        const green = 36;
        const blue = 60;
        const alpha = barHeight / 180;

        ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
        ctx.fillRect(x, canvas.height - barHeight, barWidth - 2, barHeight);

        x += barWidth;
      }
    };
    draw();
  };

  // Adjust Phase Cancellation or Stem Mixes
  const updateAudioProcessorMix = (vocalRemoval: number) => {
    if (aiVocalUrl && aiInstUrl) {
      // If we have AI Stems, we dynamically adjust volumes of the two separate audio elements
      if (vocalGainNodeRef.current && instGainNodeRef.current) {
        vocalGainNodeRef.current.gain.value = 1 - vocalRemoval;
        instGainNodeRef.current.gain.value = 1; // Always play instrumental
      }
      return;
    }

    // Fallback: Phase inversion live DSP
    const origMix = 1 - vocalRemoval;
    const cancelMix = vocalRemoval * 0.7;

    if (originalGainLRef.current) originalGainLRef.current.gain.value = origMix;
    if (originalGainRRef.current) originalGainRRef.current.gain.value = origMix;
    if (vocalCancelLRef.current) vocalCancelLRef.current.gain.value = cancelMix;
    if (vocalCancelRRef.current) vocalCancelRRef.current.gain.value = cancelMix;
  };

  useEffect(() => {
    updateAudioProcessorMix(vocalRemovalLevel);
  }, [vocalRemovalLevel, aiVocalUrl]);

  // Adjust volume
  useEffect(() => {
    if (audioElementRef.current) {
      audioElementRef.current.volume = isMuted ? 0 : volume;
    }
    if (vocalElementRef.current) vocalElementRef.current.volume = isMuted ? 0 : volume;
    if (instElementRef.current) instElementRef.current.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  // Play/Pause handler
  const handlePlayPause = () => {
    initWebAudio();
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }

    // Handle AI stems if active
    if (aiVocalUrl && aiInstUrl && vocalElementRef.current && instElementRef.current) {
      if (isPlaying) {
        vocalElementRef.current.pause();
        instElementRef.current.pause();
        setIsPlaying(false);
      } else {
        vocalElementRef.current.play();
        instElementRef.current.play();
        setIsPlaying(true);
      }
      return;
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
    if (isCrossfadeEnabled && masterGainRef.current && audioContextRef.current) {
      const ctx = audioContextRef.current;
      const gain = masterGainRef.current.gain;
      gain.setValueAtTime(gain.value, ctx.currentTime);
      gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
      
      setTimeout(() => {
        setCurrentTrackIndex((prevIndex) => (prevIndex + 1) % currentTrackList.length);
        gain.setValueAtTime(0, ctx.currentTime);
        gain.linearRampToValueAtTime(1, ctx.currentTime + 0.6);
      }, 400);
    } else {
      setCurrentTrackIndex((prevIndex) => (prevIndex + 1) % currentTrackList.length);
    }
    setIsPlaying(true);
  };

  const handlePrevTrack = () => {
    initWebAudio();
    if (currentTime > 5) {
      if (audioElementRef.current) {
        audioElementRef.current.currentTime = 0;
      }
    } else {
      setCurrentTrackIndex((prevIndex) => (prevIndex - 1 + currentTrackList.length) % currentTrackList.length);
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (audioElementRef.current) {
      audioElementRef.current.currentTime = val;
    }
    if (vocalElementRef.current) vocalElementRef.current.currentTime = val;
    if (instElementRef.current) instElementRef.current.currentTime = val;
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery) return;
    try {
      const res = await fetch(`${getApiUrl('search')}?q=${encodeURIComponent(searchQuery)}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data);
        setCurrentTrackList(data);
        setCurrentTrackIndex(0);
        setIsPlaying(false);
      }
    } catch (err) {
      console.error("Search failed", err);
    }
  };

  // Save Track to Library
  const handleSaveToLibrary = async (track: Track) => {
    if (!token) {
      setShowAuthModal(true);
      return;
    }
    try {
      const res = await fetch(`${getApiUrl('library')}/tracks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          track_id: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          url: track.url,
          cover_url: track.coverUrl,
          duration: '3:00'
        })
      });
      if (res.ok) {
        fetchLibrary();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Remove Track from Library
  const handleRemoveFromLibrary = async (trackId: string) => {
    try {
      const res = await fetch(`${getApiUrl('library')}/tracks/${trackId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        fetchLibrary();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Trigger Local AI Audio Processing (FastAPI)
  const handleProcessWithAI = async () => {
    if (!audioContextRef.current) initWebAudio();
    setIsProcessingAI(true);

    try {
      // 1. Analyze BPM
      const analyzeRes = await fetch(`${getApiUrl('ai')}/api/analyze?url=${encodeURIComponent(activeTrack.url)}`, {
        method: 'POST'
      });
      if (analyzeRes.ok) {
        const analysis = await analyzeRes.json();
        setAiBpm(analysis.bpm);
      }

      // 2. Separate Vocals
      const separateRes = await fetch(`${getApiUrl('ai')}/api/separate?url=${encodeURIComponent(activeTrack.url)}`, {
        method: 'POST'
      });
      if (separateRes.ok) {
        const separation = await separateRes.json();
        setAiVocalUrl(separation.vocalsUrl);
        setAiInstUrl(separation.instrumentalUrl);

        // Pause main element
        if (audioElementRef.current) audioElementRef.current.pause();

        // Create audio tags for stems
        const vocalAudio = new Audio(separation.vocalsUrl);
        vocalAudio.crossOrigin = "anonymous";
        const instAudio = new Audio(separation.instrumentalUrl);
        instAudio.crossOrigin = "anonymous";

        vocalElementRef.current = vocalAudio;
        instElementRef.current = instAudio;

        // Synchronized playback
        vocalAudio.currentTime = currentTime;
        instAudio.currentTime = currentTime;

        // Connect Stems to Web Audio API for mixing
        const ctx = audioContextRef.current!;
        const vocalSrc = ctx.createMediaElementSource(vocalAudio);
        const instSrc = ctx.createMediaElementSource(instAudio);

        const vocalGain = ctx.createGain();
        const instGain = ctx.createGain();

        vocalSourceNodeRef.current = vocalSrc;
        instSourceNodeRef.current = instSrc;
        vocalGainNodeRef.current = vocalGain;
        instGainNodeRef.current = instGain;

        // Stem routes: Vocal/Inst -> GainNode -> Destination
        vocalSrc.connect(vocalGain);
        instSrc.connect(instGain);

        vocalGain.connect(analyserNodeRef.current!);
        instGain.connect(analyserNodeRef.current!);

        // Start playing stems
        if (isPlaying) {
          vocalAudio.play();
          instAudio.play();
        }

        updateAudioProcessorMix(vocalRemovalLevel);
      }
    } catch (err) {
      console.error("AI Processing failed", err);
    } finally {
      setIsProcessingAI(false);
    }
  };

  // Auth Submit
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = authMode === 'login' ? 'login' : 'register';
    
    try {
      const res = await fetch(`${getApiUrl('auth')}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: authUsername, password: authPassword })
      });
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem('jwt_token', data.token);
        localStorage.setItem('username', data.username);
        setToken(data.token);
        setUsername(data.username);
        setShowAuthModal(false);
        setAuthUsername('');
        setAuthPassword('');
      } else {
        setAuthError(data.error || 'Authentication failed');
      }
    } catch (err) {
      setAuthError('Connection server error');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('username');
    setToken(null);
    setUsername(null);
    setLibraryTracks([]);
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainder = Math.floor(secs % 60);
    return `${mins}:${remainder < 10 ? '0' : ''}${remainder}`;
  };

  return (
    <div className="app-container">
      {/* Background */}
      <div className="dynamic-bg-container">
        <div 
          className="dynamic-bg-gradient" 
          style={{
            ['--dynamic-gradient-start' as any]: activeTrack.gradientStart || '#fa243c',
            ['--dynamic-gradient-end' as any]: activeTrack.gradientEnd || '#120024',
          }}
        />
      </div>

      {/* Sidebar */}
      <div className="sidebar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '20px' }}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="var(--primary)">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 14.5c0 .83-.67 1.5-1.5 1.5s-1.5-.67-1.5-1.5.67-1.5 1.5-1.5 1.5.67 1.5 1.5zm-1.02-3.5c-.27 0-.52-.11-.7-.3l-3.48-3.48c-.39-.39-.39-1.02 0-1.41.39-.39 1.02-.39 1.41 0l2.77 2.77 6.18-6.18c.39-.39 1.02-.39 1.41 0 .39.39.39 1.02 0 1.41l-6.89 6.89c-.18.19-.43.3-.7.3z"/>
          </svg>
          <span style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'var(--font-display)', letterSpacing: '-0.3px' }}>Apple Music</span>
        </div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button 
            onClick={() => { setActiveTab('browse'); setCurrentTrackList(searchResults.length ? searchResults : DEFAULT_TRACKS); }} 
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
            onClick={() => {
              setActiveTab('library');
              if (token) {
                const mapped: Track[] = libraryTracks.map(t => ({
                  id: t.track_id,
                  title: t.title,
                  artist: t.artist,
                  album: t.album,
                  url: t.url,
                  coverUrl: t.cover_url
                }));
                setCurrentTrackList(mapped.length ? mapped : []);
              }
            }} 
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

        {/* User profile footer */}
        <div style={{ marginTop: 'auto', paddingTop: '20px', borderTop: '1px solid var(--border-color)' }}>
          {username ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ fontSize: '14px', fontWeight: 600 }}>👤 {username}</div>
              <button 
                onClick={handleLogout}
                style={{ width: '100%', padding: '8px', border: 'none', background: 'rgba(0,0,0,0.05)', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 500 }}
              >
                Log Out
              </button>
            </div>
          ) : (
            <button 
              onClick={() => { setAuthMode('login'); setShowAuthModal(true); }}
              style={{ width: '100%', padding: '10px', backgroundColor: 'var(--primary)', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        {/* Search header bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', gap: '20px' }}>
          <form onSubmit={handleSearch} style={{ flex: 1, maxWidth: '400px', display: 'flex' }}>
            <input 
              type="text" 
              placeholder="Search artists, songs from Archive.org..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ 
                width: '100%', padding: '10px 16px', borderRadius: '24px 0 0 24px', border: '1px solid var(--border-color)', 
                background: 'rgba(255,255,255,0.3)', outline: 'none', backdropFilter: 'blur(10px)'
              }}
            />
            <button 
              type="submit"
              style={{ 
                padding: '10px 20px', borderRadius: '0 24px 24px 0', border: 'none', backgroundColor: 'var(--primary)', 
                color: '#fff', fontWeight: 600, cursor: 'pointer' 
              }}
            >
              Search
            </button>
          </form>
          
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 600 }}>Hi-Res Lossless</span>
          </div>
        </div>

        {/* Tab display */}
        {activeTab === 'browse' ? (
          <div>
            <h2 style={{ marginBottom: '16px' }}>{searchResults.length ? 'Search Results' : 'Curated Lossless Tracks'}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '24px' }}>
              {currentTrackList.map((track, index) => {
                const isSaved = libraryTracks.some(t => t.track_id === track.id);
                return (
                  <div 
                    key={track.id} 
                    className="glass-card" 
                    style={{ padding: '16px', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '12px', position: 'relative' }}
                  >
                    <img 
                      src={track.coverUrl} 
                      alt={track.title} 
                      onClick={() => {
                        setCurrentTrackIndex(index);
                        setIsPlaying(true);
                      }}
                      style={{ width: '100%', aspectRatio: '1/1', objectFit: 'cover', borderRadius: '12px', cursor: 'pointer' }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{track.title}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{track.artist}</div>
                    </div>
                    {/* Add to library button */}
                    <button 
                      onClick={() => isSaved ? handleRemoveFromLibrary(track.id) : handleSaveToLibrary(track)}
                      style={{ 
                        position: 'absolute', top: '24px', right: '24px', border: 'none', background: 'rgba(255,255,255,0.85)', 
                        width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' 
                      }}
                    >
                      {isSaved ? '❤️' : '➕'}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* AI Control Center */}
            <div className="glass-card" style={{ marginTop: '40px', padding: '24px', borderRadius: '16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px' }}>
              <div>
                <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>🎤 AI Karaoke Stems</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  Splits track vocally using Python FastAPI and local STFT side-subtraction. Drag slider to mix vocal isolation.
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
                  <button 
                    onClick={handleProcessWithAI}
                    disabled={isProcessingAI}
                    style={{ 
                      padding: '10px 18px', backgroundColor: 'var(--text-primary)', color: 'var(--bg-base)', border: 'none', 
                      borderRadius: '20px', cursor: 'pointer', fontWeight: 600, fontSize: '13px' 
                    }}
                  >
                    {isProcessingAI ? '⚡ Processing stems...' : '✨ Process with AI Stems'}
                  </button>
                  {aiBpm && (
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--primary)' }}>Tempo: {aiBpm} BPM</span>
                  )}
                </div>
              </div>

              <div>
                <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>🎛️ DJ Crossfade Settings</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  Configure smooth transitions using Web Audio GainNode scheduling when shifting tracks.
                </p>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: 500 }}>
                  <input 
                    type="checkbox" 
                    checked={isCrossfadeEnabled} 
                    onChange={(e) => setIsCrossfadeEnabled(e.target.checked)}
                    style={{ accentColor: 'var(--primary)' }}
                  />
                  Enable Auto Crossfade
                </label>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <h2 style={{ marginBottom: '16px' }}>My Saved Library</h2>
            {currentTrackList.length === 0 ? (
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
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '24px' }}>
                {currentTrackList.map((track, index) => (
                  <div 
                    key={track.id} 
                    className="glass-card" 
                    style={{ padding: '16px', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '12px', position: 'relative' }}
                  >
                    <img 
                      src={track.coverUrl} 
                      alt={track.title} 
                      onClick={() => {
                        setCurrentTrackIndex(index);
                        setIsPlaying(true);
                      }}
                      style={{ width: '100%', aspectRatio: '1/1', objectFit: 'cover', borderRadius: '12px', cursor: 'pointer' }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '15px' }}>{track.title}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{track.artist}</div>
                    </div>
                    <button 
                      onClick={() => handleRemoveFromLibrary(track.id)}
                      style={{ 
                        position: 'absolute', top: '24px', right: '24px', border: 'none', background: 'rgba(255,255,255,0.85)', 
                        width: '28px', height: '28px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' 
                      }}
                    >
                      💔
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Lyrics Overlay with audio wave canvas */}
      <div className={`lyrics-overlay ${showLyrics ? 'active' : ''}`}>
        <button 
          onClick={() => setShowLyrics(false)}
          style={{ position: 'absolute', top: '30px', right: '30px', background: 'none', border: 'none', color: '#fff', fontSize: '32px', cursor: 'pointer', zIndex: 100 }}
        >
          ✕
        </button>

        {/* Dynamic visualizer spectrum at the bottom */}
        <canvas 
          ref={canvasRef} 
          width={window.innerWidth} 
          height={300} 
          style={{ position: 'absolute', bottom: 0, left: 0, right: 0, width: '100%', height: '300px', pointerEvents: 'none', opacity: 0.7 }}
        />
        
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
          {activeTrack.lyrics ? (
            activeTrack.lyrics.map((line, index) => (
              <div 
                key={index}
                id={`lyric-line-${index}`}
                className={`lyric-line ${index === currentLyricIndex ? 'active' : index < currentLyricIndex ? 'past' : ''}`}
                onClick={() => {
                  if (audioElementRef.current) {
                    audioElementRef.current.currentTime = line.time;
                    setCurrentTime(line.time);
                  }
                  if (vocalElementRef.current) vocalElementRef.current.currentTime = line.time;
                  if (instElementRef.current) instElementRef.current.currentTime = line.time;
                }}
              >
                {line.text}
              </div>
            ))
          ) : (
            <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: '24px', textAlign: 'center', marginTop: '100px' }}>
              Lyrics not synchronized for this item.
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Player Bar */}
      <div className="player-bar">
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

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <button onClick={handlePrevTrack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6L18 18V6z"/>
              </svg>
            </button>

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

            <button onClick={handleNextTrack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 18l8.5-6L6 6zm9-12v12h2V6z"/>
              </svg>
            </button>
          </div>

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

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '20px' }}>
          <button 
            onClick={() => setShowLyrics(!showLyrics)}
            style={{ 
              background: 'none', border: 'none', cursor: 'pointer', 
              color: showLyrics ? 'var(--primary)' : 'var(--text-primary)',
              fontSize: '18px', display: 'flex', alignItems: 'center' 
            }}
          >
            💬
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button 
              onClick={() => setIsMuted(!isMuted)} 
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-primary)', display: 'flex', alignItems: 'center' }}
            >
              {isMuted || volume === 0 ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.21.05-.42.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.03c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>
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

      {/* Auth Modal Overlay */}
      {showAuthModal && (
        <div style={{ 
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', 
          backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 
        }}>
          <div className="glass-card" style={{ padding: '32px', borderRadius: '20px', width: '320px', position: 'relative' }}>
            <button 
              onClick={() => setShowAuthModal(false)}
              style={{ position: 'absolute', top: '15px', right: '15px', border: 'none', background: 'none', cursor: 'pointer', fontSize: '18px' }}
            >
              ✕
            </button>
            <h2 style={{ marginBottom: '24px', textAlign: 'center' }}>
              {authMode === 'login' ? 'Sign In' : 'Create Account'}
            </h2>
            <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <input 
                type="text" 
                placeholder="Username"
                value={authUsername}
                onChange={(e) => setAuthUsername(e.target.value)}
                style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none' }}
                required
              />
              <input 
                type="password" 
                placeholder="Password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                style={{ padding: '12px 16px', borderRadius: '8px', border: '1px solid var(--border-color)', outline: 'none' }}
                required
              />
              {authError && (
                <div style={{ color: 'var(--primary)', fontSize: '12px', fontWeight: 600, textAlign: 'center' }}>{authError}</div>
              )}
              <button 
                type="submit"
                style={{ padding: '12px', backgroundColor: 'var(--primary)', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}
              >
                {authMode === 'login' ? 'Log In' : 'Sign Up'}
              </button>
            </form>
            <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '13px', color: 'var(--text-secondary)' }}>
              {authMode === 'login' ? "Don't have an account? " : "Already have an account? "}
              <span 
                onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                style={{ color: 'var(--primary)', fontWeight: 600, cursor: 'pointer' }}
              >
                {authMode === 'login' ? 'Sign Up' : 'Log In'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
