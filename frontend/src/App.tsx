import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addTrackToPlaylist,
  createPlaylist,
  fetchLibraryTracks,
  fetchPlaylists,
  fetchPlaylistTracks,
  login,
  register,
  removeTrack,
  saveTrack,
  searchTracks,
  separateTrackByUrl,
  setAuthToken,
  setUnauthorizedHandler,
} from './api';
import { getAiStaticBase } from './config';
import { AuthModal, type AuthMode } from './components/AuthModal';
import { ContextMenu, type MenuItem } from './components/ContextMenu';
import { FullPlayer } from './components/FullPlayer';
import { LyricsOverlay } from './components/LyricsOverlay';
import { MobileTabBar } from './components/MobileTabBar';
import { MiniPlayer, PlayerLCD } from './components/PlayerLCD';
import { PlaylistPicker } from './components/PlaylistPicker';
import { QueuePanel } from './components/QueuePanel';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import type { TrackActions } from './components/trackActions';
import { upgradeCovers } from './covers';
import { DEFAULT_TRACKS, GENRE_TILES } from './data/defaults';
import { usePlayerEngine } from './hooks/usePlayerEngine';
import {
  IconBrowse,
  IconClose,
  IconHeart,
  IconHeartFill,
  IconNext,
  IconPlaylistAdd,
  IconQueue,
  IconUser,
} from './icons';
import { fetchLyrics } from './lyrics';
import { extractPalette, hashPalette } from './palette';
import { applyTheme, loadRecents, loadSettings, pushRecent, saveSettings } from './storage';
import {
  albumKeyOf,
  albumNameOf,
  playlistRowToTrack,
  savedToTrack,
  type AlbumGroup,
  type ArtistGroup,
  type GenreTile,
  type LyricLine,
  type Palette,
  type PlaylistRow,
  type SavedTrack,
  type Track,
  type ViewState,
} from './types';
import { Browse } from './views/Browse';
import { DetailView } from './views/DetailView';
import { LibraryView, type LibrarySegment } from './views/LibraryView';
import { ListenNow } from './views/ListenNow';
import { SearchView } from './views/SearchView';

interface MenuState {
  x: number;
  y: number;
  track: Track;
  list: Track[];
  index: number;
}

function App() {
  // ---- Settings & theme ----
  const [settings, setSettings] = useState(loadSettings);
  useEffect(() => {
    applyTheme(settings.theme);
    saveSettings(settings);
  }, [settings]);

  // ---- Auth ----
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('jwt_token'));
  const [username, setUsername] = useState<string | null>(() => localStorage.getItem('username'));
  const [authOpen, setAuthOpen] = useState(false);
  setAuthToken(token);

  // ---- Catalog / library data ----
  const [curated, setCurated] = useState<Track[]>(DEFAULT_TRACKS);
  const [recents, setRecents] = useState<Track[]>(loadRecents);
  const [savedRows, setSavedRows] = useState<SavedTrack[]>([]);
  const [libraryTracks, setLibraryTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistRow[]>([]);
  const [playlistTracks, setPlaylistTracks] = useState<{ id: number; tracks: Track[]; loading: boolean }>({
    id: -1,
    tracks: [],
    loading: false,
  });

  // ---- Search & genre stations ----
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [genre, setGenre] = useState<{ tile: GenreTile | null; tracks: Track[]; loading: boolean }>({
    tile: null,
    tracks: [],
    loading: false,
  });

  // ---- Navigation ----
  const [view, setView] = useState<ViewState>({ name: 'listen' });
  const [, setStack] = useState<ViewState[]>([]);
  const contentRef = useRef<HTMLElement | null>(null);

  const navigate = (next: ViewState, replace = false) => {
    setStack((s) => (replace ? s : [...s, view]));
    setView(next);
    contentRef.current?.scrollTo({ top: 0 });
  };
  const goBack = () => {
    setStack((s) => {
      if (!s.length) {
        setView({ name: 'listen' });
        return s;
      }
      setView(s[s.length - 1]);
      return s.slice(0, -1);
    });
  };

  // ---- Player engine ----
  const engine = usePlayerEngine(DEFAULT_TRACKS, settings, (track) => {
    setRecents(pushRecent(track));
  });
  const engineRef = useRef(engine);
  engineRef.current = engine;

  // ---- Overlays ----
  const [fullOpen, setFullOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [videoOn, setVideoOn] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  // ---- Live lyrics (LRCLIB) for tracks without bundled lyrics ----
  const [lyricsMap, setLyricsMap] = useState<Record<string, LyricLine[]>>({});

  // ---- Karaoke (per-track stem separation, cached) ----
  const [karaokeLoading, setKaraokeLoading] = useState(false);
  const [karaokeError, setKaraokeError] = useState('');
  const stemsCacheRef = useRef<Record<string, { vocalsUrl: string; instrumentalUrl: string }>>({});

  // ---- Palette (dynamic blurred background from cover art) ----
  const [palette, setPalette] = useState<Palette>({ start: '#863bff', end: '#47bfff' });
  const currentId = engine.current?.id ?? null;
  const currentCover = engine.current?.coverUrl ?? null;
  useEffect(() => {
    const cur = engineRef.current.current;
    if (!cur) return;
    let alive = true;
    setPalette(
      cur.gradientStart && cur.gradientEnd
        ? { start: cur.gradientStart, end: cur.gradientEnd }
        : hashPalette(cur.id)
    );
    extractPalette(cur.coverUrl, cur.id).then((p) => {
      if (alive) setPalette(p);
    });
    return () => {
      alive = false;
    };
  }, [currentId, currentCover]);

  // Resolve lyrics for the current track as soon as it starts.
  useEffect(() => {
    const cur = engineRef.current.current;
    if (!cur || cur.lyrics?.length) return;
    let alive = true;
    fetchLyrics(cur).then((lines) => {
      if (alive && lines) setLyricsMap((m) => (m[cur.id] ? m : { ...m, [cur.id]: lines }));
    });
    return () => {
      alive = false;
    };
  }, [currentId]);

  /** Current track with live-resolved lyrics merged in. */
  const currentWithLyrics: Track | null = engine.current
    ? engine.current.lyrics?.length
      ? engine.current
      : { ...engine.current, lyrics: lyricsMap[engine.current.id] }
    : null;

  /** Toggle karaoke for the CURRENT track: separate its audio server-side
   *  (cached per track), then swap playback to the stems in place. */
  const toggleKaraoke = async () => {
    if (engine.karaokeActive) {
      engine.deactivateKaraoke();
      return;
    }
    const track = engineRef.current.current;
    if (!track || karaokeLoading) return;
    setKaraokeError('');

    const cached = stemsCacheRef.current[track.id];
    if (cached) {
      engine.activateKaraoke(cached.vocalsUrl, cached.instrumentalUrl);
      return;
    }

    setKaraokeLoading(true);
    try {
      const result = await separateTrackByUrl(track.url);
      const base = getAiStaticBase();
      const stems = {
        vocalsUrl: `${base}${result.vocalsUrl}`,
        instrumentalUrl: `${base}${result.instrumentalUrl}`,
      };
      stemsCacheRef.current[track.id] = stems;
      // Only engage if the same track is still playing after the wait.
      if (engineRef.current.current?.id === track.id) {
        engine.activateKaraoke(stems.vocalsUrl, stems.instrumentalUrl);
      }
    } catch (err) {
      setKaraokeError(err instanceof Error ? err.message : 'Karaoke separation failed');
    } finally {
      setKaraokeLoading(false);
    }
  };

  // ---- Bootstrapping ----
  useEffect(() => {
    upgradeCovers(DEFAULT_TRACKS, setCurated);
    setUnauthorizedHandler(() => {
      handleLogout();
      setAuthOpen(true);
    });
    // Space toggles playback (unless typing).
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) return;
      e.preventDefault();
      engineRef.current.togglePlay();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const refreshLibrary = async () => {
    const rows = await fetchLibraryTracks();
    setSavedRows(rows);
    const tracks = rows.map(savedToTrack);
    setLibraryTracks(tracks);
    upgradeCovers(tracks, setLibraryTracks);
  };
  const refreshPlaylists = async () => {
    setPlaylists(await fetchPlaylists());
  };

  useEffect(() => {
    if (!token) return;
    refreshLibrary().catch(() => {});
    refreshPlaylists().catch(() => {});
  }, [token]);

  // ---- Auth handlers ----
  const handleAuth = async (mode: AuthMode, user: string, password: string) => {
    const res = mode === 'login' ? await login(user, password) : await register(user, password);
    localStorage.setItem('jwt_token', res.token);
    localStorage.setItem('username', res.username);
    setToken(res.token);
    setUsername(res.username);
    setAuthOpen(false);
  };

  const handleLogout = () => {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('username');
    setToken(null);
    setUsername(null);
    setSavedRows([]);
    setLibraryTracks([]);
    setPlaylists([]);
    setSettingsOpen(false);
  };

  // ---- Search ----
  const runSearch = async (query: string) => {
    if (!query.trim()) return;
    navigate({ name: 'search' }, view.name === 'search');
    setSearchLoading(true);
    setSearchError('');
    try {
      const results = await searchTracks(query.trim());
      setSearchResults(results);
      upgradeCovers(results, setSearchResults);
      if (!results.length) setSearchError('No results found. Try a different query.');
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed');
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  // ---- Genre stations ----
  const openGenre = async (tile: GenreTile) => {
    navigate({ name: 'genre', param: tile.name });
    setGenre({ tile, tracks: [], loading: true });
    try {
      const results = await searchTracks(tile.query);
      setGenre({ tile, tracks: results, loading: false });
      upgradeCovers(results, (tracks) => setGenre((g) => (g.tile?.name === tile.name ? { ...g, tracks } : g)));
    } catch {
      setGenre({ tile, tracks: [], loading: false });
    }
  };

  // ---- Playlists ----
  const openPlaylist = async (playlist: PlaylistRow) => {
    navigate({ name: 'playlist', param: String(playlist.id), param2: playlist.name });
    setPlaylistTracks({ id: playlist.id, tracks: [], loading: true });
    try {
      const rows = await fetchPlaylistTracks(playlist.id);
      const tracks = rows.map(playlistRowToTrack);
      setPlaylistTracks({ id: playlist.id, tracks, loading: false });
      upgradeCovers(tracks, (t) => setPlaylistTracks((p) => (p.id === playlist.id ? { ...p, tracks: t } : p)));
    } catch {
      setPlaylistTracks({ id: playlist.id, tracks: [], loading: false });
    }
  };

  const handleCreatePlaylist = async (name: string) => {
    await createPlaylist(name);
    await refreshPlaylists();
  };

  const handlePickPlaylist = async (playlist: PlaylistRow) => {
    if (pickerTrack) {
      await addTrackToPlaylist(playlist.id, pickerTrack);
      if (playlistTracks.id === playlist.id) await openPlaylist(playlist);
    }
    setPickerOpen(false);
    setPickerTrack(null);
  };

  // ---- Track actions ----
  const savedIds = useMemo(() => new Set(savedRows.map((r) => r.track_id)), [savedRows]);

  const toggleSave = async (track: Track) => {
    if (!token) {
      setAuthOpen(true);
      return;
    }
    try {
      if (savedIds.has(track.id)) {
        await removeTrack(track.id);
      } else {
        await saveTrack(track);
      }
      await refreshLibrary();
    } catch {
      /* surfaced via 401 handler when relevant */
    }
  };

  const actions: TrackActions = {
    playContext: engine.playContext,
    enqueueNext: engine.enqueueNext,
    enqueueLast: engine.enqueueLast,
    isSaved: (t) => savedIds.has(t.id),
    toggleSave,
    addToPlaylist: (t) => {
      if (!token) {
        setAuthOpen(true);
        return;
      }
      setPickerTrack(t);
      setPickerOpen(true);
    },
    openAlbum: (t) => navigate({ name: 'album', param: albumKeyOf(t) }),
    openArtist: (artist) => navigate({ name: 'artist', param: artist }),
    openMenu: (e, track, list, index) => {
      e.preventDefault();
      setMenu({ x: e.clientX, y: e.clientY, track, list, index });
    },
  };

  const menuItems: MenuItem[] = menu
    ? [
        { label: 'Play Next', icon: <IconNext size={16} />, onClick: () => engine.enqueueNext(menu.track) },
        { label: 'Add to Queue', icon: <IconQueue size={16} />, onClick: () => engine.enqueueLast(menu.track) },
        { label: '', separator: true, onClick: () => {} },
        savedIds.has(menu.track.id)
          ? { label: 'Remove from Library', icon: <IconHeartFill size={16} />, onClick: () => toggleSave(menu.track) }
          : { label: 'Add to Library', icon: <IconHeart size={16} />, onClick: () => toggleSave(menu.track) },
        { label: 'Add to Playlist…', icon: <IconPlaylistAdd size={16} />, onClick: () => actions.addToPlaylist(menu.track) },
        { label: '', separator: true, onClick: () => {} },
        { label: 'Go to Album', icon: <IconBrowse size={16} />, onClick: () => actions.openAlbum(menu.track) },
        { label: 'Go to Artist', icon: <IconUser size={16} />, onClick: () => actions.openArtist(menu.track.artist) },
      ]
    : [];

  // ---- Derived pools for detail views ----
  const trackPool = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...searchResults, ...genre.tracks, ...curated, ...libraryTracks, ...recents]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return [...map.values()];
  }, [searchResults, genre.tracks, curated, libraryTracks, recents]);

  const openAlbumGroup = (album: AlbumGroup) => navigate({ name: 'album', param: album.key });
  const openArtistGroup = (artist: ArtistGroup) => navigate({ name: 'artist', param: artist.name });

  // ---- View rendering ----
  const renderView = () => {
    switch (view.name) {
      case 'listen':
        return <ListenNow curated={curated} recents={recents} actions={actions} onOpenAlbum={openAlbumGroup} />;
      case 'browse':
        return <Browse tiles={GENRE_TILES} onOpenGenre={openGenre} />;
      case 'search':
        return (
          <SearchView
            query={searchQuery}
            results={searchResults}
            loading={searchLoading}
            error={searchError}
            currentId={currentId}
            isPlaying={engine.isPlaying}
            actions={actions}
            onQueryChange={setSearchQuery}
            onSubmit={() => runSearch(searchQuery)}
            onOpenAlbum={openAlbumGroup}
            onOpenArtist={openArtistGroup}
          />
        );
      case 'library':
        return (
          <LibraryView
            segment={(view.param as LibrarySegment) || 'songs'}
            savedTracks={libraryTracks}
            playlists={playlists}
            username={username}
            currentId={currentId}
            isPlaying={engine.isPlaying}
            actions={actions}
            onSegment={(s) => navigate({ name: 'library', param: s }, true)}
            onOpenAlbum={openAlbumGroup}
            onOpenArtist={openArtistGroup}
            onOpenPlaylist={openPlaylist}
            onNewPlaylist={() => {
              setPickerTrack(null);
              setPickerOpen(true);
            }}
            onOpenAuth={() => setAuthOpen(true)}
          />
        );
      case 'album': {
        const tracks = trackPool.filter((t) => albumKeyOf(t) === view.param);
        const first = tracks[0];
        return (
          <DetailView
            kind="Album"
            title={first ? albumNameOf(first) : 'Album'}
            subtitle={first?.artist}
            coverUrl={first?.coverUrl}
            tracks={tracks}
            currentId={currentId}
            isPlaying={engine.isPlaying}
            actions={actions}
            onBack={goBack}
          />
        );
      }
      case 'artist': {
        const tracks = trackPool.filter((t) => t.artist === view.param);
        return (
          <DetailView
            kind="Artist"
            title={view.param || 'Artist'}
            coverUrl={tracks[0]?.coverUrl}
            tracks={tracks}
            currentId={currentId}
            isPlaying={engine.isPlaying}
            actions={actions}
            onBack={goBack}
          />
        );
      }
      case 'playlist':
        return (
          <DetailView
            kind="Playlist"
            title={view.param2 || playlists.find((p) => String(p.id) === view.param)?.name || 'Playlist'}
            gradient={['#863bff', '#47bfff']}
            tracks={playlistTracks.tracks}
            loading={playlistTracks.loading}
            currentId={currentId}
            isPlaying={engine.isPlaying}
            actions={actions}
            onBack={goBack}
          />
        );
      case 'genre':
        return (
          <DetailView
            kind="Genre"
            title={view.param || 'Genre'}
            gradient={genre.tile ? [genre.tile.from, genre.tile.to] : undefined}
            tracks={genre.tracks}
            loading={genre.loading}
            currentId={currentId}
            isPlaying={engine.isPlaying}
            actions={actions}
            onBack={goBack}
          />
        );
    }
  };

  const viewKey = `${view.name}:${view.param ?? ''}`;

  return (
    <div className="app-shell">
      <div className="dynamic-bg-container">
        <div
          className="dynamic-bg-gradient"
          style={{
            ['--dynamic-gradient-start' as string]: palette.start,
            ['--dynamic-gradient-end' as string]: palette.end,
          }}
        />
      </div>

      <Sidebar
        view={view}
        playlists={playlists}
        username={username}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={() => runSearch(searchQuery)}
        onNavigate={(v) => navigate(v)}
        onNewPlaylist={() => {
          setPickerTrack(null);
          setPickerOpen(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <div className="main-column">
        <PlayerLCD
          engine={engine}
          queueOpen={queueOpen}
          lyricsOpen={lyricsOpen}
          videoOn={videoOn}
          karaokeLoading={karaokeLoading}
          onToggleQueue={() => setQueueOpen((o) => !o)}
          onToggleLyrics={() => setLyricsOpen((o) => !o)}
          onToggleVideo={() => setVideoOn((o) => !o)}
          onToggleKaraoke={() => void toggleKaraoke()}
          onExpand={() => setFullOpen(true)}
        />
        <main className="content" ref={contentRef}>
          <div className="view-anim" key={viewKey}>
            {renderView()}
          </div>
        </main>
      </div>

      <QueuePanel open={queueOpen} engine={engine} onClose={() => setQueueOpen(false)} />

      <MiniPlayer engine={engine} onExpand={() => setFullOpen(true)} />
      <MobileTabBar view={view} onNavigate={(v) => navigate(v)} />

      <FullPlayer
        open={fullOpen}
        engine={engine}
        palette={palette}
        saved={engine.current ? savedIds.has(engine.current.id) : false}
        videoOn={videoOn}
        karaokeLoading={karaokeLoading}
        onToggleSave={() => engine.current && toggleSave(engine.current)}
        onClose={() => setFullOpen(false)}
        onOpenQueue={() => setQueueOpen(true)}
        onOpenLyrics={() => setLyricsOpen(true)}
        onToggleVideo={() => setVideoOn((o) => !o)}
        onToggleKaraoke={() => void toggleKaraoke()}
      />

      {karaokeError && (
        <div className="toast error" role="alert" onClick={() => setKaraokeError('')}>
          {karaokeError}
        </div>
      )}

      <LyricsOverlay
        open={lyricsOpen}
        track={currentWithLyrics}
        currentTime={engine.currentTime}
        isPlaying={engine.isPlaying}
        visualizer={settings.visualizer}
        palette={palette}
        onSeek={engine.seek}
        onClose={() => setLyricsOpen(false)}
      />

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />}

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} onSubmit={handleAuth} />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        username={username}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
        onLogout={handleLogout}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <PlaylistPicker
        open={pickerOpen}
        track={pickerTrack}
        playlists={playlists}
        onPick={handlePickPlaylist}
        onCreate={handleCreatePlaylist}
        onClose={() => {
          setPickerOpen(false);
          setPickerTrack(null);
        }}
      />

      {/* Persistent YouTube iframe decks — never unmounted, only shown/hidden.
          Two decks enable the DJ crossfade overlap; only the audible one is
          visible in video mode. */}
      <div className={`yt-holder ${videoOn ? 'visible' : ''}`}>
        <button className="yt-close" onClick={() => setVideoOn(false)}>
          <IconClose size={16} /> Hide Video
        </button>
        <div className="yt-decks">
          <div id="youtube-player-a" className={engine.activeDeck === 'a' ? 'yt-active' : 'yt-standby'} />
          <div id="youtube-player-b" className={engine.activeDeck === 'b' ? 'yt-active' : 'yt-standby'} />
        </div>
      </div>
    </div>
  );
}

export default App;
