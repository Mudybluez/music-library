import { GenreCard } from '../components/Cards';
import type { GenreTile } from '../types';

interface BrowseProps {
  tiles: GenreTile[];
  onOpenGenre(tile: GenreTile): void;
}

export function Browse({ tiles, onOpenGenre }: BrowseProps) {
  return (
    <div className="view">
      <h1 className="page-title">Browse</h1>
      <p className="page-sub">Explore genre stations powered by live open-source search.</p>
      <div className="genre-grid">
        {tiles.map((tile) => (
          <GenreCard key={tile.name} tile={tile} onOpen={onOpenGenre} />
        ))}
      </div>
    </div>
  );
}
