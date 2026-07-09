// "Add to playlist" picker + inline playlist creation. Also reused as the
// plain "New Playlist" dialog when no track is supplied.

import { useState, type FormEvent } from 'react';
import { IconClose, IconNote, IconPlus } from '../icons';
import type { PlaylistRow, Track } from '../types';

interface PlaylistPickerProps {
  open: boolean;
  track: Track | null;
  playlists: PlaylistRow[];
  onPick(playlist: PlaylistRow): Promise<void> | void;
  onCreate(name: string): Promise<void>;
  onClose(): void;
}

export function PlaylistPicker({ open, track, playlists, onPick, onCreate, onClose }: PlaylistPickerProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError('');
    try {
      await onCreate(name.trim());
      setName('');
      setCreating(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setBusy(false);
    }
  };

  const pick = async (p: PlaylistRow) => {
    setBusy(true);
    setError('');
    try {
      await onPick(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add track');
      setBusy(false);
      return;
    }
    setBusy(false);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-card modal-card" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close icon-btn" onClick={onClose} aria-label="Close">
          <IconClose size={18} />
        </button>
        <h2 className="settings-title">{track ? 'Add to Playlist' : 'New Playlist'}</h2>
        {track && (
          <div className="picker-track">
            <img src={track.coverUrl} alt="" />
            <div>
              <div className="q-title">{track.title}</div>
              <div className="q-artist">{track.artist}</div>
            </div>
          </div>
        )}

        {track && playlists.length > 0 && (
          <div className="picker-list">
            {playlists.map((p) => (
              <button key={p.id} className="picker-item" disabled={busy} onClick={() => pick(p)}>
                <IconNote size={17} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        )}

        {creating || !track ? (
          <form onSubmit={create} className="modal-form" style={{ marginTop: 12 }}>
            <input
              className="modal-input"
              placeholder="Playlist name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
            />
            <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>
              {busy ? 'Creating…' : 'Create Playlist'}
            </button>
          </form>
        ) : (
          <button className="picker-item new" onClick={() => setCreating(true)}>
            <IconPlus size={17} />
            <span>New Playlist…</span>
          </button>
        )}

        {error && <div className="modal-error" role="alert">{error}</div>}
      </div>
    </div>
  );
}
