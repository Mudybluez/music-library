// Track/album/artist/playlist presentation components (Apple Music style).

import type { ReactNode } from 'react';
import { EqualizerBars, IconHeart, IconHeartFill, IconMore, IconNote, IconPlay, IconShuffle } from '../icons';
import type { AlbumGroup, ArtistGroup, GenreTile, PlaylistRow, Track } from '../types';
import type { TrackActions } from './trackActions';

interface TrackCardProps {
  track: Track;
  list: Track[];
  index: number;
  actions: TrackActions;
}

export function TrackCard({ track, list, index, actions }: TrackCardProps) {
  return (
    <div className="media-card" onClick={() => actions.playContext(list, index)}>
      <div className="media-art">
        <img src={track.coverUrl} alt={track.title} loading="lazy" />
        <div className="media-hover">
          <button
            className="hover-play"
            aria-label={`Play ${track.title}`}
            onClick={(e) => {
              e.stopPropagation();
              actions.playContext(list, index);
            }}
          >
            <IconPlay size={18} style={{ marginLeft: 2 }} />
          </button>
          <button
            className="hover-more"
            aria-label="More options"
            onClick={(e) => {
              e.stopPropagation();
              actions.openMenu(e, track, list, index);
            }}
          >
            <IconMore size={16} />
          </button>
        </div>
      </div>
      <div className="media-meta">
        <div className="media-title">{track.title}</div>
        <button
          className="media-sub link-like"
          onClick={(e) => {
            e.stopPropagation();
            actions.openArtist(track.artist);
          }}
        >
          {track.artist}
        </button>
      </div>
    </div>
  );
}

interface TrackRowProps {
  track: Track;
  list: Track[];
  index: number;
  actions: TrackActions;
  active: boolean;
  playing: boolean;
  showIndex?: boolean;
  showAlbum?: boolean;
}

export function TrackRow({ track, list, index, actions, active, playing, showIndex, showAlbum }: TrackRowProps) {
  const saved = actions.isSaved(track);
  return (
    <div
      className={`track-row ${active ? 'active' : ''}`}
      onDoubleClick={() => actions.playContext(list, index)}
      onClick={() => actions.playContext(list, index)}
    >
      <div className="row-index">
        {active ? <EqualizerBars paused={!playing} /> : showIndex ? index + 1 : null}
        {!active && !showIndex ? <IconNote size={14} /> : null}
      </div>
      <img className="row-art" src={track.coverUrl} alt="" loading="lazy" />
      <div className="row-main">
        <div className="row-title">{track.title}</div>
        <div className="row-artist">{track.artist}</div>
      </div>
      {showAlbum !== false && <div className="row-album">{track.album}</div>}
      <div className="row-duration">{track.duration}</div>
      <button
        className={`row-heart ${saved ? 'saved' : ''}`}
        aria-label={saved ? 'Remove from library' : 'Add to library'}
        onClick={(e) => {
          e.stopPropagation();
          actions.toggleSave(track);
        }}
      >
        {saved ? <IconHeartFill size={16} /> : <IconHeart size={16} />}
      </button>
      <button
        className="row-more"
        aria-label="More options"
        onClick={(e) => {
          e.stopPropagation();
          actions.openMenu(e, track, list, index);
        }}
      >
        <IconMore size={16} />
      </button>
    </div>
  );
}

interface AlbumCardProps {
  album: AlbumGroup;
  onOpen(album: AlbumGroup): void;
  onPlay(album: AlbumGroup): void;
}

export function AlbumCard({ album, onOpen, onPlay }: AlbumCardProps) {
  return (
    <div className="media-card" onClick={() => onOpen(album)}>
      <div className="media-art">
        <img src={album.coverUrl} alt={album.name} loading="lazy" />
        <div className="media-hover">
          <button
            className="hover-play"
            aria-label={`Play ${album.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onPlay(album);
            }}
          >
            <IconPlay size={18} style={{ marginLeft: 2 }} />
          </button>
        </div>
      </div>
      <div className="media-meta">
        <div className="media-title">{album.name}</div>
        <div className="media-sub">{album.artist}</div>
      </div>
    </div>
  );
}

interface ArtistCardProps {
  artist: ArtistGroup;
  onOpen(artist: ArtistGroup): void;
}

export function ArtistCard({ artist, onOpen }: ArtistCardProps) {
  return (
    <div className="media-card artist-card" onClick={() => onOpen(artist)}>
      <div className="media-art round">
        <img src={artist.coverUrl} alt={artist.name} loading="lazy" />
      </div>
      <div className="media-meta center">
        <div className="media-title">{artist.name}</div>
        <div className="media-sub">Artist</div>
      </div>
    </div>
  );
}

interface PlaylistCardProps {
  playlist: PlaylistRow;
  onOpen(playlist: PlaylistRow): void;
}

const PLAYLIST_GRADIENTS = [
  ['#863bff', '#47bfff'],
  ['#ff5f8f', '#b81e5f'],
  ['#37d3ff', '#0b4ea0'],
  ['#ff9d2e', '#a34e00'],
  ['#5fd0a5', '#0c5c46'],
  ['#b06ab3', '#45107a'],
];

export function PlaylistCard({ playlist, onOpen }: PlaylistCardProps) {
  const [from, to] = PLAYLIST_GRADIENTS[playlist.id % PLAYLIST_GRADIENTS.length];
  return (
    <div className="media-card" onClick={() => onOpen(playlist)}>
      <div className="media-art playlist-tile" style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}>
        <IconNote size={44} />
      </div>
      <div className="media-meta">
        <div className="media-title">{playlist.name}</div>
        <div className="media-sub">Playlist</div>
      </div>
    </div>
  );
}

interface GenreCardProps {
  tile: GenreTile;
  onOpen(tile: GenreTile): void;
}

export function GenreCard({ tile, onOpen }: GenreCardProps) {
  return (
    <button
      className="genre-tile"
      style={{ background: `linear-gradient(135deg, ${tile.from}, ${tile.to})` }}
      onClick={() => onOpen(tile)}
    >
      {tile.name}
    </button>
  );
}

interface ShelfProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function Shelf({ title, subtitle, children }: ShelfProps) {
  return (
    <section className="shelf">
      <div className="shelf-head">
        <h3 className="shelf-title">{title}</h3>
        {subtitle && <span className="shelf-sub">{subtitle}</span>}
      </div>
      <div className="shelf-scroll">{children}</div>
    </section>
  );
}

interface PlayAllButtonProps {
  onPlay(): void;
  onShuffle?(): void;
}

export function PlayAllButtons({ onPlay, onShuffle }: PlayAllButtonProps) {
  return (
    <div className="playall-row">
      <button className="btn-primary btn-iconed" onClick={onPlay}>
        <IconPlay size={16} style={{ marginLeft: 1 }} /> Play
      </button>
      {onShuffle && (
        <button className="btn-secondary btn-iconed" onClick={onShuffle}>
          <IconShuffle size={16} /> Shuffle
        </button>
      )}
    </div>
  );
}
