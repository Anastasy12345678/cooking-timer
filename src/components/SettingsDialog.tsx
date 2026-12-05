import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useTimers } from '../context/TimerContext';
import { THEMES } from '../themes';
import type { Theme } from '../types';
import { formatSetCount, formatTimerCount } from '../format';
import { IMPORT_FILE_MAX_BYTES } from '../limits';
import {
  backupFileName,
  buildBackup,
  parseBackupFile,
  serializeBackup,
  type BackupError,
  type ImportMode,
  type ParsedBackup,
} from '../backup';
import { CheckIcon } from './Icons';
import { Switch } from './ui/switch';
import { Button } from './ui/button';

/** Текст выбранного файла: `File.text()` там, где он есть, иначе `FileReader`. */
function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsText(file);
  });
}

/** Содержимое модального окна настроек: тема оформления, вибрация и блок «Данные». */
export function SettingsDialog() {
  const { state, t, setVibration, setTheme, importData, showToast } = useTimers();
  const lang = state.settings.lang;
  const isFoodTheme = state.settings.theme === 'food';

  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<ParsedBackup | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const themeLabels: Record<Theme, string> = {
    minimal: t.themeMinimal,
    food: t.themeFood,
    dream: t.themeDream,
  };

  const errorText: Record<BackupError, string> = {
    notJson: t.importNotJson,
    wrongApp: t.importWrongApp,
    wrongVersion: t.importWrongVersion,
    badStructure: t.importBadStructure,
    invalidData: t.importInvalidData,
  };

  /** Экспорт: файл kitchen-timer-backup-ГГГГ-ММ-ДД.json через Blob и ссылку с download. */
  const handleExport = () => {
    try {
      const file = serializeBackup(buildBackup(state));
      const blob = new Blob([file], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = backupFileName();
      link.rel = 'noopener';
      link.click();
      URL.revokeObjectURL(url);
      setImportError(null);
      showToast(t.exportDone);
    } catch {
      setImportError(t.importReadFailed);
    }
  };

  /** Импорт: файл ≤ 1 МБ, разбор с проверкой, затем подтверждение режима. */
  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    // Сбрасываем поле, чтобы повторный выбор того же файла снова вызывал change.
    input.value = '';
    if (!file) return;

    setImportError(null);
    setPendingImport(null);

    if (file.size > IMPORT_FILE_MAX_BYTES) {
      setImportError(t.importTooBig);
      return;
    }

    let text: string;
    try {
      text = await readFileText(file);
    } catch {
      setImportError(t.importReadFailed);
      return;
    }

    const result = parseBackupFile(text);
    if (!result.ok) {
      setImportError(errorText[result.error]);
      return;
    }
    if (result.backup.timers.length === 0 && result.backup.sets.length === 0) {
      setImportError(t.importEmpty);
      return;
    }
    setPendingImport(result.backup);
  };

  const applyImport = (mode: ImportMode) => {
    if (!pendingImport) return;
    const added = importData(pendingImport, mode);
    setPendingImport(null);
    setImportError(null);
    showToast(
      `${t.importDonePrefix} ${formatTimerCount(added.timers, lang)}, ${formatSetCount(added.sets, lang)}`
    );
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

      {/* Блок «Данные»: экспорт своих таймеров и наборов в файл и импорт из файла (PRD §4 п.14). */}
      <div className="settings-block">
        <span className="settings-row__label">{t.data}</span>

        {pendingImport ? (
          <div className="data-confirm">
            <p className="data-confirm__text">
              {`${t.importFoundPrefix} ${formatTimerCount(pendingImport.timers.length, lang)}, ${formatSetCount(pendingImport.sets.length, lang)}`}
            </p>
            <div className="data-actions">
              <Button
                type="button"
                variant="primary"
                className="h-11 w-auto px-4 text-[15px] font-semibold"
                onClick={() => applyImport('merge')}
              >
                {t.importMerge}
              </Button>
              <Button
                type="button"
                variant="surface"
                className="h-11 w-auto px-4 text-[15px] font-semibold"
                onClick={() => applyImport('replace')}
              >
                {t.importReplace}
              </Button>
              <Button
                type="button"
                variant="surface"
                className="h-11 w-auto px-4 text-[15px] font-semibold"
                onClick={() => setPendingImport(null)}
              >
                {t.cancel}
              </Button>
            </div>
          </div>
        ) : (
          <>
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
              <Button
                type="button"
                variant="surface"
                className="h-11 w-auto px-4 text-[15px] font-semibold"
                onClick={() => fileInputRef.current?.click()}
              >
                {isFoodTheme && (
                  <span className="card-emoji" aria-hidden="true">
                    📥
                  </span>
                )}
                {t.importData}
              </Button>
            </div>
            <p className="data-hint">{t.dataHint}</p>
          </>
        )}

        {importError && <p className="error">{importError}</p>}

        {/* Нативное поле выбора файла: визуально скрыто, открывается кнопкой «Импорт из файла». */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="data-file-input"
          data-testid="import-file-input"
          aria-hidden="true"
          tabIndex={-1}
          onChange={handleFileChange}
        />
      </div>
    </div>
  );
}
