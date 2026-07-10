import type { FormEvent } from 'react';
import { APP_NAME } from '../config';
import {
  IconBrowse,
  IconLibrary,
  IconListen,
  IconMic,
  IconNote,
  IconPlus,
  IconSearch,
  IconSettings,
  IconUser,
} from '../icons';
import type { PlaylistRow, ViewState } from '../types';

interface SidebarProps {
  view: ViewState;
  playlists: PlaylistRow[];
  username: string | null;
  searchValue: string;
  onSearchChange(value: string): void;
  onSearchSubmit(): void;
  onNavigate(view: ViewState): void;
  onNewPlaylist(): void;
  onOpenSettings(): void;
  onOpenAuth(): void;
}

export function Sidebar({
  view,
  playlists,
  username,
  searchValue,
  onSearchChange,
  onSearchSubmit,
  onNavigate,
  onNewPlaylist,
  onOpenSettings,
  onOpenAuth,
}: SidebarProps) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearchSubmit();
  };

  const navItem = (
    target: ViewState,
    label: string,
    icon: React.ReactNode,
    match: (v: ViewState) => boolean
  ) => (
    <button className={`nav-item ${match(view) ? 'active' : ''}`} onClick={() => onNavigate(target)}>
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <aside className="sidebar">
      <div className="brand-lockup">
        <img src="/favicon.svg" alt="" className="brand-mark" />
        <span className="brand-name">{APP_NAME}</span>
      </div>

      <form className="side-search" onSubmit={submit} role="search">
        <IconSearch size={15} />
        <input
          type="text"
          placeholder="Search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Search music"
        />
      </form>

      <nav className="side-section">
        {navItem({ name: 'listen' }, 'Listen Now', <IconListen size={19} />, (v) => v.name === 'listen')}
        {navItem({ name: 'browse' }, 'Browse', <IconBrowse size={19} />, (v) => v.name === 'browse' || v.name === 'genre')}
        {navItem({ name: 'karaoke' }, 'Karaoke', <IconMic size={19} />, (v) => v.name === 'karaoke')}
      </nav>

      <div className="side-label">Library</div>
      <nav className="side-section">
        {navItem({ name: 'library', param: 'playlists' }, 'Playlists', <IconNote size={19} />, (v) => v.name === 'library' && v.param === 'playlists')}
        {navItem({ name: 'library', param: 'artists' }, 'Artists', <IconUser size={19} />, (v) => v.name === 'library' && v.param === 'artists')}
        {navItem({ name: 'library', param: 'albums' }, 'Albums', <IconBrowse size={19} />, (v) => v.name === 'library' && v.param === 'albums')}
        {navItem({ name: 'library', param: 'songs' }, 'Songs', <IconLibrary size={19} />, (v) => v.name === 'library' && (v.param === 'songs' || !v.param))}
      </nav>

      {username && (
        <>
          <div className="side-label">
            Playlists
            <button className="side-label-action" onClick={onNewPlaylist} aria-label="New playlist">
              <IconPlus size={14} />
            </button>
          </div>
          <nav className="side-section side-playlists">
            {playlists.map((p) => (
              <button
                key={p.id}
                className={`nav-item small ${view.name === 'playlist' && view.param === String(p.id) ? 'active' : ''}`}
                onClick={() => onNavigate({ name: 'playlist', param: String(p.id), param2: p.name })}
              >
                <IconNote size={15} />
                <span>{p.name}</span>
              </button>
            ))}
            {!playlists.length && <div className="side-empty">No playlists yet</div>}
          </nav>
        </>
      )}

      <div className="side-footer">
        {username ? (
          <button className="user-chip as-button" onClick={onOpenSettings}>
            <span className="user-avatar">{username.charAt(0).toUpperCase()}</span>
            <span className="user-name">{username}</span>
          </button>
        ) : (
          <button className="btn-primary" style={{ width: '100%' }} onClick={onOpenAuth}>
            Sign In
          </button>
        )}
        <button className="icon-btn" onClick={onOpenSettings} aria-label="Settings" title="Settings">
          <IconSettings size={19} />
        </button>
      </div>
    </aside>
  );
}
