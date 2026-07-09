import { useEffect, useRef, type ReactNode } from 'react';

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick(): void;
  separator?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose(): void;
}

const MENU_WIDTH = 230;

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const left = Math.min(x, window.innerWidth - MENU_WIDTH - 12);
  const estHeight = items.length * 40 + 12;
  const top = Math.min(y, window.innerHeight - estHeight - 12);

  return (
    <div className="menu-backdrop" onClick={onClose} onContextMenu={(e) => e.preventDefault()}>
      <div
        ref={ref}
        className="context-menu"
        style={{ left, top, width: MENU_WIDTH }}
        onClick={(e) => e.stopPropagation()}
        role="menu"
      >
        {items.map((item, i) =>
          item.separator ? (
            <div key={i} className="menu-separator" />
          ) : (
            <button
              key={i}
              className="menu-item"
              role="menuitem"
              onClick={() => {
                item.onClick();
                onClose();
              }}
            >
              <span className="menu-icon">{item.icon}</span>
              {item.label}
            </button>
          )
        )}
      </div>
    </div>
  );
}
