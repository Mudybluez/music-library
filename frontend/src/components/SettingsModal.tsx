import { APP_NAME } from '../config';
import {
  IconClose,
  IconLogout,
  IconTransitionCut,
  IconTransitionFade,
  IconTransitionMix,
  IconUser,
} from '../icons';
import type { AppSettings, ThemeMode, TransitionMode } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  username: string | null;
  onChange(settings: AppSettings): void;
  onClose(): void;
  onLogout(): void;
  onOpenAuth(): void;
}

const THEMES: { value: ThemeMode; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const TRANSITIONS: {
  value: TransitionMode;
  label: string;
  description: string;
  Icon: typeof IconTransitionCut;
}[] = [
  {
    value: 'off',
    label: 'No transition',
    description: 'Tracks switch instantly with a clean cut.',
    Icon: IconTransitionCut,
  },
  {
    value: 'fade',
    label: 'Smooth fade',
    description: 'Current track fades out, the next one fades in.',
    Icon: IconTransitionFade,
  },
  {
    value: 'mix',
    label: 'DJ mix',
    description: 'Tracks overlap and blend like a live DJ set.',
    Icon: IconTransitionMix,
  },
];

function Toggle({ checked, onToggle, label }: { checked: boolean; onToggle(): void; label: string }) {
  return (
    <button className={`toggle ${checked ? 'on' : ''}`} onClick={onToggle} role="switch" aria-checked={checked} aria-label={label}>
      <span className="toggle-knob" />
    </button>
  );
}

export function SettingsModal({ open, settings, username, onChange, onClose, onLogout, onOpenAuth }: SettingsModalProps) {
  if (!open) return null;

  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
    onChange({ ...settings, [key]: value });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-card modal-card settings-card" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close icon-btn" onClick={onClose} aria-label="Close">
          <IconClose size={18} />
        </button>
        <h2 className="settings-title">Settings</h2>

        <div className="settings-section">
          <div className="settings-label">Account</div>
          {username ? (
            <div className="settings-row">
              <div className="settings-row-main">
                <span className="user-avatar">{username.charAt(0).toUpperCase()}</span>
                <span>{username}</span>
              </div>
              <button className="btn-text danger" onClick={onLogout}>
                <IconLogout size={15} /> Log Out
              </button>
            </div>
          ) : (
            <div className="settings-row">
              <div className="settings-row-main">
                <IconUser size={18} />
                <span>Not signed in</span>
              </div>
              <button
                className="btn-text"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
              >
                Sign In
              </button>
            </div>
          )}
        </div>

        <div className="settings-section">
          <div className="settings-label">Appearance</div>
          <div className="settings-row">
            <span>Theme</span>
            <div className="segmented small">
              {THEMES.map((t) => (
                <button
                  key={t.value}
                  className={settings.theme === t.value ? 'active' : ''}
                  onClick={() => set('theme', t.value)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-label">Playback</div>
          <div className="settings-row">
            <span>Autoplay next track</span>
            <Toggle checked={settings.autoplayNext} onToggle={() => set('autoplayNext', !settings.autoplayNext)} label="Autoplay next track" />
          </div>
          <div className="settings-row">
            <span>Track transition</span>
            <div className="transition-picker" role="radiogroup" aria-label="Track transition">
              {TRANSITIONS.map(({ value, label, description, Icon }) => (
                <button
                  key={value}
                  className={`transition-opt ${settings.transition === value ? 'active' : ''}`}
                  role="radio"
                  aria-checked={settings.transition === value}
                  aria-label={label}
                  onClick={() => set('transition', value)}
                >
                  <Icon size={20} />
                  <span className="bubble" role="tooltip">
                    <b>{label}</b>
                    <i>{description}</i>
                  </span>
                </button>
              ))}
            </div>
          </div>
          {settings.transition !== 'off' && (
            <div className="settings-row">
              <span>Transition duration</span>
              <div className="settings-slider">
                <input
                  type="range"
                  min={2}
                  max={12}
                  step={1}
                  value={settings.crossfadeSeconds}
                  onChange={(e) => set('crossfadeSeconds', parseInt(e.target.value, 10))}
                  aria-label="Transition duration in seconds"
                />
                <span className="settings-value">{settings.crossfadeSeconds}s</span>
              </div>
            </div>
          )}
          <div className="settings-row">
            <span>Lyrics visualizer</span>
            <Toggle checked={settings.visualizer} onToggle={() => set('visualizer', !settings.visualizer)} label="Lyrics visualizer" />
          </div>
        </div>

        <div className="settings-about">
          {APP_NAME} · Lossless Player & AI Karaoke · Self-hosted diploma build
        </div>
      </div>
    </div>
  );
}
