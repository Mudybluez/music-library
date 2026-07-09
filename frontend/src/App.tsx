import React, { useState, useEffect, useRef } from 'react';

interface Track {
  id: string; // YouTube Video ID
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  url: string;
  duration: string;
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

// Curated default tracks with real YouTube IDs and synced lyrics
const DEFAULT_TRACKS: Track[] = [
  {
    id: "J2X5mJ3HDYE", // The Weeknd - Blinding Lights
    title: "Blinding Lights",
    artist: "The Weeknd",
    album: "After Hours",
    duration: "3:22",
    url: "https://www.youtube.com/watch?v=J2X5mJ3HDYE",
    coverUrl: "https://img.youtube.com/vi/J2X5mJ3HDYE/0.jpg",
    gradientStart: "#8e0e00",
    gradientEnd: "#1f1c18",
    lyrics: [
      { time: 0, text: "🎵 (Synth Intro) 🎵" },
      { time: 6, text: "Yeah..." },
      { time: 9, text: "I've been tryna call" },
      { time: 14, text: "I've been on my own for long enough" },
      { time: 19, text: "Maybe you can show me how to love, maybe" },
      { time: 27, text: "I'm going through withdrawals" },
      { time: 31, text: "You don't even have to do too much" },
      { time: 35, text: "You can turn me on with just a touch, baby" },
      { time: 42, text: "I look around and Sin City's cold and empty" },
      { time: 49, text: "No one's around to judge me" },
      { time: 53, text: "I can't see clearly when you're gone" },
      { time: 57, text: "I said, ooh, I'm blinded by the lights" },
      { time: 65, text: "No, I can't sleep until I feel your touch" },
      { time: 72, text: "I said, ooh, I'm drowning in the night" },
      { time: 79, text: "Oh, when I'm like this, you're the one I trust" }
    ]
  },
  {
    id: "kJQP7kiw5Fk", // Luis Fonsi - Despacito
    title: "Despacito",
    artist: "Luis Fonsi ft. Daddy Yankee",
    album: "Vida",
    duration: "4:41",
    url: "https://www.youtube.com/watch?v=kJQP7kiw5Fk",
    coverUrl: "https://img.youtube.com/vi/kJQP7kiw5Fk/0.jpg",
    gradientStart: "#ff9900",
    gradientEnd: "#111111",
    lyrics: [
      { time: 0, text: "🎵 (Acoustic Guitar Intro) 🎵" },
      { time: 10, text: "Sí, sabes que ya llevo un rato mirándote" },
      { time: 15, text: "Tengo que bailar contigo hoy" },
      { time: 20, text: "Vi que tu mirada ya estaba llamándome" },
      { time: 25, text: "Muéstrame el camino que yo voy" },
      { time: 30, text: "Tú, tú eres el imán y yo soy el metal" },
      { time: 35, text: "Me voy acercando y voy armando el plan" }
    ]
  }
];

const formatTime = (secs: number) => {
  const mins = Math.floor(secs / 60);
  const remainder = Math.floor(secs % 60);
  return `${mins}:${remainder < 10 ? '0' : ''}${remainder}`;
};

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

  // DJ & Video toggles
  const [activeTab, setActiveTab] = useState('browse');
  const [showLyrics, setShowLyrics] = useState(false);
  const [currentLyricIndex, setCurrentLyricIndex] = useState(0);
  const [showVideoClip, setShowVideoClip] = useState(false);

  const activeTrack = currentTrackList[currentTrackIndex] || DEFAULT_TRACKS[0];

  // YouTube Player Ref
  const ytPlayerRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameIdRef = useRef<number | null>(null);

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

  // Load YouTube API
  useEffect(() => {
    if ((window as any).YT) {
      initPlayer();
      return;
    }

    // Only load script if not loaded
    if (!document.getElementById('youtube-iframe-api')) {
      const tag = document.createElement('script');
      tag.id = 'youtube-iframe-api';
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);
    }

    (window as any).onYouTubeIframeAPIReady = () => {
      initPlayer();
    };
  }, []);

  const initPlayer = () => {
    if (ytPlayerRef.current) return;

    ytPlayerRef.current = new (window as any).YT.Player('youtube-player', {
      height: '100%',
      width: '100%',
      videoId: activeTrack.id,
      playerVars: {
        autoplay: 0,
        controls: 0, // Hide native controls for custom Kassym Music look
        disablekb: 1,
        fs: 0,
        rel: 0,
        modestbranding: 1
      },
      events: {
        onReady: (event: any) => {
          event.target.setVolume(volume * 100);
          setDuration(event.target.getDuration());
        },
        onStateChange: (event: any) => {
          // YT.PlayerState.PLAYING is 1
          if (event.data === 1) {
            setIsPlaying(true);
            setDuration(event.target.getDuration());
          } else {
            setIsPlaying(false);
          }
        }
      }
    });
  };

  // Sync volume with YouTube Player
  useEffect(() => {
    if (ytPlayerRef.current && ytPlayerRef.current.setVolume) {
      ytPlayerRef.current.setVolume(isMuted ? 0 : volume * 100);
    }
  }, [volume, isMuted]);

  // Track Index changes
  useEffect(() => {
    if (ytPlayerRef.current && ytPlayerRef.current.loadVideoById) {
      ytPlayerRef.current.loadVideoById({
        videoId: activeTrack.id,
        startSeconds: 0
      });
      if (isPlaying) {
        ytPlayerRef.current.playVideo();
      } else {
        ytPlayerRef.current.pauseVideo();
        setCurrentTime(0);
      }
    }
  }, [currentTrackIndex, currentTrackList]);

  // Handle time update polling
  useEffect(() => {
    const interval = setInterval(() => {
      if (ytPlayerRef.current && ytPlayerRef.current.getCurrentTime && isPlaying) {
        const time = ytPlayerRef.current.getCurrentTime();
        setCurrentTime(time);
      }
    }, 250);

    return () => clearInterval(interval);
  }, [isPlaying]);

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

  // Start animated sine wave visualizer on canvas
  useEffect(() => {
    if (showLyrics) {
      startVisualizer();
    } else {
      if (animationFrameIdRef.current) cancelAnimationFrame(animationFrameIdRef.current);
    }
    return () => {
      if (animationFrameIdRef.current) cancelAnimationFrame(animationFrameIdRef.current);
    };
  }, [showLyrics, isPlaying]);

  const startVisualizer = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let phase = 0;

    const draw = () => {
      animationFrameIdRef.current = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!isPlaying) {
        // Draw static baseline
        ctx.beginPath();
        ctx.moveTo(0, canvas.height / 2);
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.strokeStyle = 'rgba(134, 59, 255, 0.1)';
        ctx.lineWidth = 2;
        ctx.stroke();
        return;
      }

      // Draw multi-layered moving sine waves for the live audio visualizer
      const waves = [
        { amplitude: 45, frequency: 0.008, speed: 0.08, color: 'rgba(134, 59, 255, 0.45)' },
        { amplitude: 25, frequency: 0.015, speed: 0.12, color: 'rgba(71, 191, 255, 0.35)' },
        { amplitude: 15, frequency: 0.02, speed: 0.05, color: 'rgba(255, 255, 255, 0.2)' }
      ];

      waves.forEach(w => {
        ctx.beginPath();
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 3;

        for (let x = 0; x < canvas.width; x++) {
          const y = (canvas.height / 2) + Math.sin(x * w.frequency + phase * w.speed) * w.amplitude;
          if (x === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      });

      phase += 1;
    };

    draw();
  };

  // Play/Pause handler
  const handlePlayPause = () => {
    if (ytPlayerRef.current) {
      if (isPlaying) {
        ytPlayerRef.current.pauseVideo();
        setIsPlaying(false);
      } else {
        ytPlayerRef.current.playVideo();
        setIsPlaying(true);
      }
    }
  };

  const handleNextTrack = () => {
    setCurrentTrackIndex((prevIndex) => (prevIndex + 1) % currentTrackList.length);
    setIsPlaying(true);
  };

  const handlePrevTrack = () => {
    if (currentTime > 5) {
      if (ytPlayerRef.current && ytPlayerRef.current.seekTo) {
        ytPlayerRef.current.seekTo(0);
        setCurrentTime(0);
      }
    } else {
      setCurrentTrackIndex((prevIndex) => (prevIndex - 1 + currentTrackList.length) % currentTrackList.length);
      setIsPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (ytPlayerRef.current && ytPlayerRef.current.seekTo) {
      ytPlayerRef.current.seekTo(val, true);
    }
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
        setIsPlaying(true);
        setShowVideoClip(false);
      }
    } catch (err) {
      console.error("Search failed", err);
    }
  };

  // Save Track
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
          duration: track.duration
        })
      });
      if (res.ok) {
        fetchLibrary();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Remove Track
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

  const openLibraryTab = () => {
    setActiveTab('library');
    if (token) {
      const mapped: Track[] = libraryTracks.map(t => ({
        id: t.track_id,
        title: t.title,
        artist: t.artist,
        album: t.album,
        url: t.url,
        coverUrl: t.cover_url,
        duration: t.duration
      }));
      setCurrentTrackList(mapped.length ? mapped : []);
    }
  };

  const openBrowseTab = () => {
    setActiveTab('browse');
    setCurrentTrackList(searchResults.length ? searchResults : DEFAULT_TRACKS);
  };

  // Reusable track card
  const renderTrackCard = (track: Track, index: number, saved: boolean) => (
    <div
      key={track.id}
      className="glass-card track-card"
      onClick={() => { setCurrentTrackIndex(index); setIsPlaying(true); }}
    >
      <div className="track-cover-wrap">
        <img src={track.coverUrl} alt={track.title} />
        <div className="play-overlay">
          <div className="play-fab">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '2px' }}>
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="track-title">{track.title}</div>
        <div className="track-artist">{track.artist}</div>
      </div>
      <button
        className="save-btn"
        onClick={(e) => {
          e.stopPropagation();
          if (saved) {
            handleRemoveFromLibrary(track.id);
          } else {
            handleSaveToLibrary(track);
          }
        }}
        title={saved ? 'Remove from library' : 'Save to library'}
      >
        {saved ? '❤️' : '➕'}
      </button>
    </div>
  );

  const BrandLogo = () => (
    <div className="brand-lockup">
      <img src="/favicon.svg" alt="Kassym Music" className="brand-mark" />
      <span className="brand-name">Kassym Music</span>
    </div>
  );

  return (
    <div className="app-container">
      {/* Background */}
      <div className="dynamic-bg-container">
        <div
          className="dynamic-bg-gradient"
          style={{
            ['--dynamic-gradient-start' as any]: activeTrack.gradientStart || '#863bff',
            ['--dynamic-gradient-end' as any]: activeTrack.gradientEnd || '#47bfff',
          }}
        />
      </div>

      {/* Sidebar */}
      <div className="sidebar">
        <BrandLogo />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <button onClick={openBrowseTab} className={`nav-item ${activeTab === 'browse' ? 'active' : ''}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
            </svg>
            <span>Listen Now</span>
          </button>
          <button onClick={openLibraryTab} className={`nav-item ${activeTab === 'library' ? 'active' : ''}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4z" />
            </svg>
            <span>Your Library</span>
          </button>
        </div>

        <div style={{ marginTop: 'auto', paddingTop: '20px', borderTop: '1px solid var(--border-color)' }}>
          {username ? (
            <div>
              <div className="user-chip">
                <div className="user-avatar">{username.charAt(0).toUpperCase()}</div>
                <span>{username}</span>
              </div>
              <button onClick={handleLogout} className="btn-ghost">Log Out</button>
            </div>
          ) : (
            <button
              onClick={() => { setAuthMode('login'); setShowAuthModal(true); }}
              className="btn-primary"
              style={{ width: '100%' }}
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        <div className="topbar">
          <form onSubmit={handleSearch} className="search-form">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-tertiary)" strokeWidth="2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3-3" />
            </svg>
            <input
              type="text"
              placeholder="Search music, artists, albums..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button type="submit" className="search-btn">Search</button>
          </form>

          <span className="quality-badge">✦ Hi-Res Lossless</span>
        </div>

        {/* Tab display */}
        {activeTab === 'browse' ? (
          <div>
            <h2 className="section-title">{searchResults.length ? 'Search Results' : 'Curated Lossless'}</h2>
            <p className="section-sub">
              {searchResults.length ? `Streaming results for “${searchQuery}”` : 'Handpicked tracks in pristine quality'}
            </p>
            <div className="track-grid">
              {currentTrackList.map((track, index) => {
                const isSaved = libraryTracks.some(t => t.track_id === track.id);
                return renderTrackCard(track, index, isSaved);
              })}
            </div>

            {/* Embedded YouTube Video Container (Hidden by default unless clip mode is on) */}
            <div
              style={{
                position: showVideoClip ? 'fixed' : 'absolute',
                top: showVideoClip ? '10%' : '-1000px',
                left: showVideoClip ? '10%' : '-1000px',
                width: showVideoClip ? '80%' : '1px',
                height: showVideoClip ? '70%' : '1px',
                zIndex: showVideoClip ? 1000 : -100,
                opacity: showVideoClip ? 1 : 0,
                pointerEvents: showVideoClip ? 'auto' : 'none',
                backgroundColor: '#000',
                borderRadius: '16px',
                overflow: 'hidden',
                boxShadow: '0 24px 48px rgba(0,0,0,0.6)',
                transition: 'opacity 0.4s ease'
              }}
            >
              <button
                onClick={() => setShowVideoClip(false)}
                style={{
                  position: 'absolute', top: '15px', right: '15px', border: 'none', background: 'rgba(0,0,0,0.6)',
                  color: '#fff', padding: '6px 12px', borderRadius: '12px', cursor: 'pointer', zIndex: 1002, fontWeight: 600
                }}
              >
                Hide Clip ✕
              </button>
              <div id="youtube-player" style={{ width: '100%', height: '100%' }}></div>
            </div>
          </div>
        ) : (
          <div>
            <h2 className="section-title">Your Library</h2>
            <p className="section-sub">Saved tracks and albums, always one tap away</p>
            {currentTrackList.length === 0 ? (
              <div className="glass-card empty-state">
                <div className="emoji">🎧</div>
                <h3>Your library is empty</h3>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '12px' }}>Save tracks and albums to access them here.</p>
                <button onClick={openBrowseTab} className="btn-primary">Browse music</button>
              </div>
            ) : (
              <div className="track-grid">
                {currentTrackList.map((track, index) => renderTrackCard(track, index, true))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mobile bottom navigation */}
      <div className="mobile-nav">
        <button onClick={openBrowseTab} className={`nav-item ${activeTab === 'browse' ? 'active' : ''}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
          </svg>
          <span>Listen</span>
        </button>
        <button onClick={openLibraryTab} className={`nav-item ${activeTab === 'library' ? 'active' : ''}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4z" />
          </svg>
          <span>Library</span>
        </button>
        {username ? (
          <button onClick={handleLogout} className="nav-item">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M10 17v-2H3V9h7V7l5 5-5 5zm2-14a9 9 0 1 1 0 18v-2a7 7 0 1 0 0-14V3z" />
            </svg>
            <span>Log Out</span>
          </button>
        ) : (
          <button onClick={() => { setAuthMode('login'); setShowAuthModal(true); }} className="nav-item">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-5 0-9 2.5-9 5.5V22h18v-2.5c0-3-4-5.5-9-5.5z" />
            </svg>
            <span>Sign In</span>
          </button>
        )}
      </div>

      {/* Floating Lyrics Overlay with moving wave visualizer */}
      <div className={`lyrics-overlay ${showLyrics ? 'active' : ''}`}>
        <button
          onClick={() => setShowLyrics(false)}
          style={{ position: 'absolute', top: '30px', right: '30px', background: 'none', border: 'none', color: '#fff', fontSize: '32px', cursor: 'pointer', zIndex: 1001 }}
        >
          ✕
        </button>

        {/* Moving sine wave visualizer */}
        <canvas
          ref={canvasRef}
          width={window.innerWidth}
          height={300}
          style={{ position: 'absolute', bottom: 0, left: 0, right: 0, width: '100%', height: '300px', pointerEvents: 'none', opacity: 0.7 }}
        />

        <div className="lyrics-now-playing">
          <img src={activeTrack.coverUrl} alt={activeTrack.title} />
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
                  if (ytPlayerRef.current && ytPlayerRef.current.seekTo) {
                    ytPlayerRef.current.seekTo(line.time, true);
                    setCurrentTime(line.time);
                  }
                }}
              >
                {line.text}
              </div>
            ))
          ) : (
            <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: '24px', textAlign: 'center', marginTop: '100px' }}>
              Lyrics not synchronized for this track.
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Player Bar */}
      <div className="player-bar">
        <div className="player-track">
          <img src={activeTrack.coverUrl} alt={activeTrack.title} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', overflow: 'hidden' }}>
            <div style={{ fontWeight: 600, fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeTrack.title}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{activeTrack.artist}</div>
          </div>
        </div>

        <div className="player-center">
          <div className="player-controls">
            <button onClick={handlePrevTrack} className="icon-btn" title="Previous">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6L18 18V6z"/>
              </svg>
            </button>

            <button onClick={handlePlayPause} className="btn-play-pause" title={isPlaying ? 'Pause' : 'Play'}>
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

            <button onClick={handleNextTrack} className="icon-btn" title="Next">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 18l8.5-6L6 6zm9-12v12h2V6z"/>
              </svg>
            </button>
          </div>

          <div className="timeline-row">
            <span className="time-label" style={{ textAlign: 'right' }}>{formatTime(currentTime)}</span>
            <input
              type="range"
              className="slider-timeline"
              min="0"
              max={duration || 100}
              value={currentTime}
              onChange={handleSeek}
            />
            <span className="time-label">{formatTime(duration)}</span>
          </div>
        </div>

        <div className="player-right">
          {/* Watch Video Clip Toggle */}
          <button
            onClick={() => setShowVideoClip(!showVideoClip)}
            className={`icon-btn ${showVideoClip ? 'is-active' : ''}`}
            title="Toggle music video clip"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm6 4v8l6-4z"/>
            </svg>
          </button>

          <button
            onClick={() => setShowLyrics(!showLyrics)}
            className={`icon-btn ${showLyrics ? 'is-active' : ''}`}
            title="Toggle lyrics"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <path d="M4 4h16v12H5.17L4 17.17V4zm3 3v2h10V7H7zm0 4v2h7v-2H7z"/>
            </svg>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button onClick={() => setIsMuted(!isMuted)} className="icon-btn" title={isMuted ? 'Unmute' : 'Mute'}>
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
              className="slider-volume"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(e) => {
                setVolume(parseFloat(e.target.value));
                setIsMuted(false);
              }}
            />
          </div>
        </div>
      </div>

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="glass-card modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setShowAuthModal(false)}
              style={{ position: 'absolute', top: '15px', right: '15px', border: 'none', background: 'none', cursor: 'pointer', fontSize: '18px', color: 'var(--text-secondary)' }}
            >
              ✕
            </button>
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <img src="/favicon.svg" alt="Kassym Music" style={{ width: '40px', height: '40px', marginBottom: '10px' }} />
              <h2>{authMode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            </div>
            <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <input
                type="text"
                className="modal-input"
                placeholder="Username"
                value={authUsername}
                onChange={(e) => setAuthUsername(e.target.value)}
                required
              />
              <input
                type="password"
                className="modal-input"
                placeholder="Password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                required
              />
              {authError && (
                <div style={{ color: 'var(--primary)', fontSize: '12px', fontWeight: 600, textAlign: 'center' }}>{authError}</div>
              )}
              <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '4px' }}>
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
