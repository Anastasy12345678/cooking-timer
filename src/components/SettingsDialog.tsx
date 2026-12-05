import { useTimers } from '../context/TimerContext';
import { THEMES } from '../themes';
import type { Theme } from '../types';
import { backupFileName, buildBackup, serializeBackup } from '../backup';
import { CheckIcon } from './Icons';
import { Switch } from './ui/switch';
import { Button } from './ui/button';

/** Содержимое модального окна настроек: тема оформления, вибрация и блок «Данные». */
export function SettingsDialog() {
  const { state, t, setVibration, setTheme, showToast } = useTimers();
  const isFoodTheme = state.settings.theme === 'food';

  const themeLabels: Record<Theme, string> = {
    minimal: t.themeMinimal,
    food: t.themeFood,
    dream: t.themeDream,
  };

  /** Экспорт: файл kitchen-timer-backup-ГГГГ-ММ-ДД.json через Blob и ссылку с download. */
  const handleExport = () => {
    const file = serializeBackup(buildBackup(state));
    const blob = new Blob([file], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = backupFileName();
    link.rel = 'noopener';
    link.click();
    URL.revokeObjectURL(url);
    showToast(t.exportDone);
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

      {/* Блок «Данные»: экспорт своих таймеров и наборов в файл (PRD §4 п.14). */}
      <div className="settings-block">
        <span className="settings-row__label">{t.data}</span>
        <div className="data-actions">
          <Button
            type="button"
            variant="primary"
            className="h-11 w-auto px-4 text-[15px] font-semibold"
            onClick={handleExport}
          >
            {isFoodTheme && (
              <span className="card-emoji" aria-hidden="true">
                💾
              </span>
            )}
            {t.exportData}
          </Button>
        </div>
        <p className="data-hint">{t.dataHint}</p>
      </div>
    </div>
  );
}
