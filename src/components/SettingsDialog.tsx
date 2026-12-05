import { useTimers } from '../context/TimerContext';
import { THEMES } from '../themes';
import type { Theme } from '../types';
import { CheckIcon } from './Icons';
import { Switch } from './ui/switch';

/** Содержимое модального окна настроек: тема оформления и вибрация (язык — в шапке). */
export function SettingsDialog() {
  const { state, t, setVibration, setTheme } = useTimers();

  const themeLabels: Record<Theme, string> = {
    minimal: t.themeMinimal,
    food: t.themeFood,
    dream: t.themeDream,
  };

  return (
    <div className="settings-list">
      <div className="settings-block">
        <span className="settings-row__label">{t.theme}</span>
        <div className="theme-options" role="group" aria-label={t.theme}>
          {THEMES.map((theme) => {
            const isActive = state.settings.theme === theme;
            return (
              <button
                key={theme}
                type="button"
                className={`theme-option${isActive ? ' theme-option--active' : ''}`}
                aria-pressed={isActive}
                onClick={() => setTheme(theme)}
              >
                {/* Превью берёт токены своей темы через data-theme на самом элементе. */}
                <span className="theme-option__preview" data-theme={theme}>
                  <span className="theme-option__swatch theme-option__swatch--bg" />
                  <span className="theme-option__swatch theme-option__swatch--surface" />
                  <span className="theme-option__swatch theme-option__swatch--accent" />
                </span>
                <span className="theme-option__name">{themeLabels[theme]}</span>
                {isActive && (
                  <span className="theme-option__check">
                    <CheckIcon />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="settings-row">
        <span className="settings-row__label">{t.vibration}</span>
        <Switch
          checked={state.settings.vibration}
          onCheckedChange={setVibration}
          aria-label={t.vibration}
        />
      </div>
    </div>
  );
}
