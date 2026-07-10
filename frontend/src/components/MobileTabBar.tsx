import { IconBrowse, IconLibrary, IconListen, IconMic, IconSearch } from '../icons';
import type { ViewState } from '../types';

interface MobileTabBarProps {
  view: ViewState;
  onNavigate(view: ViewState): void;
}

export function MobileTabBar({ view, onNavigate }: MobileTabBarProps) {
  const tab = (
    target: ViewState,
    label: string,
    icon: React.ReactNode,
    active: boolean
  ) => (
    <button className={`tab-item ${active ? 'active' : ''}`} onClick={() => onNavigate(target)}>
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <nav className="mobile-tabbar" aria-label="Main navigation">
      {tab({ name: 'listen' }, 'Listen Now', <IconListen size={22} />, view.name === 'listen')}
      {tab({ name: 'browse' }, 'Browse', <IconBrowse size={22} />, view.name === 'browse' || view.name === 'genre')}
      {tab(
        { name: 'library', param: 'songs' },
        'Library',
        <IconLibrary size={22} />,
        view.name === 'library' || view.name === 'playlist'
      )}
      {tab({ name: 'karaoke' }, 'Karaoke', <IconMic size={22} />, view.name === 'karaoke')}
      {tab({ name: 'search' }, 'Search', <IconSearch size={22} />, view.name === 'search')}
    </nav>
  );
}
