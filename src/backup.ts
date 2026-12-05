/**
 * Экспорт данных пользователя в JSON-файл (PRD §4 п.14).
 *
 * Файл — резервная копия **только данных текущего пользователя**: свои таймеры,
 * наборы и переносимые настройки (язык, вибрация, тема). Записи пользователей,
 * пароль, соль, хеш, сеанс, `userId` и активные таймеры в файл не попадают.
 */
import type { AppState, CustomTimer, Lang, Theme, TimerSet } from './types';

/** Метка приложения в файле бэкапа. */
export const BACKUP_APP_ID = 'kitchen-timer';
/** Версия формата файла. При несовпадении импорт отклоняется. */
export const BACKUP_VERSION = 1;

/** Настройки в файле: только переносимые поля (разрешение на уведомления не переносится). */
export interface BackupSettings {
  lang: Lang;
  vibration: boolean;
  theme: Theme;
}

export interface BackupFileData {
  customTimers: CustomTimer[];
  sets: TimerSet[];
  settings: BackupSettings;
}

export interface BackupFile {
  app: string;
  version: number;
  exportedAt: string;
  data: BackupFileData;
}

/** Содержимое файла бэкапа: только данные пользователя, без учётных записей и сеанса. */
export function buildBackup(
  state: Pick<AppState, 'customTimers' | 'timerSets' | 'settings'>,
  date: Date = new Date()
): BackupFile {
  return {
    app: BACKUP_APP_ID,
    version: BACKUP_VERSION,
    exportedAt: date.toISOString(),
    data: {
      customTimers: state.customTimers.map((timer) => ({
        id: timer.id,
        name: timer.name,
        durationSec: timer.durationSec,
      })),
      sets: state.timerSets.map((set) => ({
        id: set.id,
        name: set.name,
        timerIds: [...set.timerIds],
      })),
      settings: {
        lang: state.settings.lang,
        vibration: state.settings.vibration,
        theme: state.settings.theme,
      },
    },
  };
}

/** Имя файла: kitchen-timer-backup-ГГГГ-ММ-ДД.json (по локальной дате). */
export function backupFileName(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `kitchen-timer-backup-${year}-${month}-${day}.json`;
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}
