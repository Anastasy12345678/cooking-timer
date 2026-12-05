/**
 * Экспорт и импорт данных пользователя в JSON-файл (PRD §4 п.14).
 *
 * Файл — резервная копия **только данных текущего пользователя**: свои таймеры,
 * наборы и переносимые настройки (язык, вибрация, тема). Записи пользователей,
 * пароль, соль, хеш, сеанс, `userId` и активные таймеры в файл не попадают.
 *
 * Импорт — работа с недоверенным вводом:
 * - размер файла ограничивает вызывающая сторона (`IMPORT_FILE_MAX_BYTES`);
 * - JSON разбирается в try/catch, структура проверяется по полям;
 * - значения проходят тот же разбор и очистку, что при чтении `localStorage`
 *   (`parseCustomTimers` / `parseTimerSets` / `parseSettings` из `src/storage.ts`);
 * - новые объекты собираются только из известных полей (без spread чужого объекта) —
 *   это защита от prototype pollution;
 * - все `id` при импорте генерируются заново.
 */
import type { AppState, CustomTimer, Lang, Settings, Theme, TimerSet } from './types';
import { PRESETS } from './presets';
import { parseCustomTimers, parseSettings, parseTimerSets } from './storage';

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

/** Причина, по которой файл не принят. Текст для интерфейса — в `src/i18n.ts`. */
export type BackupError = 'notJson' | 'wrongApp' | 'wrongVersion' | 'badStructure' | 'invalidData';

/** Проверенные данные из файла, готовые к импорту (ещё без новых id). */
export interface ParsedBackup {
  timers: CustomTimer[];
  sets: TimerSet[];
  settings: Settings;
}

export type BackupParseResult =
  | { ok: true; backup: ParsedBackup }
  | { ok: false; error: BackupError };

/** Режим импорта: «Объединить» дополняет данные, «Заменить» — заменяет их. */
export type ImportMode = 'merge' | 'replace';

/** Итоговые данные для записи в состояние + сколько записей реально добавлено. */
export interface ImportPlan {
  customTimers: CustomTimer[];
  timerSets: TimerSet[];
  settings: Settings;
  addedTimers: number;
  addedSets: number;
}

const PRESET_IDS: ReadonlySet<string> = new Set(PRESETS.map((preset) => preset.id));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/** Ключ дубликата: «название + время» (PRD: дубликаты по названию и времени пропускаются). */
function timerKey(name: string, durationSec: number): string {
  return `${normalizeName(name)}|${durationSec}`;
}

function createId(): string {
  return crypto.randomUUID();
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

/**
 * Разбирает текст файла и проверяет его так же строго, как чтение `localStorage`.
 * Если хотя бы одна запись не проходит проверку, файл целиком отклоняется —
 * частично «подпорченный» импорт не должен молча менять данные пользователя.
 */
export function parseBackupFile(text: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'notJson' };
  }

  if (!isRecord(parsed)) return { ok: false, error: 'badStructure' };
  if (parsed.app !== BACKUP_APP_ID) return { ok: false, error: 'wrongApp' };
  if (parsed.version !== BACKUP_VERSION) return { ok: false, error: 'wrongVersion' };
  if (!isRecord(parsed.data)) return { ok: false, error: 'badStructure' };

  const data = parsed.data;
  if (!Array.isArray(data.customTimers) || !Array.isArray(data.sets) || !isRecord(data.settings)) {
    return { ok: false, error: 'badStructure' };
  }

  const timers = parseCustomTimers(data.customTimers);
  if (timers.length !== data.customTimers.length) return { ok: false, error: 'invalidData' };

  const sets = parseTimerSets(data.sets);
  if (sets.length !== data.sets.length) return { ok: false, error: 'invalidData' };

  return { ok: true, backup: { timers, sets, settings: parseSettings(data.settings) } };
}

/**
 * Готовит данные для записи в состояние: новые `id` у таймеров и наборов,
 * ссылки наборов пересчитаны на новые `id` (пресеты остаются как есть).
 *
 * `merge` — дополняет: таймер с таким же названием и временем пропускается
 * (наборы из файла в таком случае ссылаются на уже существующий таймер),
 * набор с таким же названием тоже пропускается, настройки не меняются.
 * `replace` — заменяет свои таймеры и наборы и применяет настройки из файла
 * (кроме разрешения на уведомления — оно принадлежит браузеру).
 */
export function buildImportPlan(
  current: Pick<AppState, 'customTimers' | 'timerSets' | 'settings'>,
  backup: ParsedBackup,
  mode: ImportMode
): ImportPlan {
  const idMap = new Map<string, string>();
  /** Ключ «название + время» → какой id уже занят этим таймером. */
  const idByKey = new Map<string, string>();
  const customTimers: CustomTimer[] = [];

  if (mode === 'merge') {
    for (const timer of current.customTimers) {
      const key = timerKey(timer.name, timer.durationSec);
      if (!idByKey.has(key)) idByKey.set(key, timer.id);
    }
  }

  for (const timer of backup.timers) {
    const key = timerKey(timer.name, timer.durationSec);
    if (mode === 'merge') {
      const existingId = idByKey.get(key);
      if (existingId !== undefined) {
        // Дубликат: наборы из файла должны ссылаться на существующий таймер.
        idMap.set(timer.id, existingId);
        continue;
      }
    }
    const id = createId();
    idMap.set(timer.id, id);
    idByKey.set(key, id);
    customTimers.push({ id, name: timer.name, durationSec: timer.durationSec });
  }

  const mapTimerIds = (timerIds: string[]): string[] => {
    const mapped: string[] = [];
    for (const timerId of timerIds) {
      const next = PRESET_IDS.has(timerId) ? timerId : idMap.get(timerId);
      if (next !== undefined) mapped.push(next);
    }
    return mapped;
  };

  const usedSetNames = new Set<string>();
  if (mode === 'merge') {
    for (const set of current.timerSets) usedSetNames.add(normalizeName(set.name));
  }

  const timerSets: TimerSet[] = [];
  for (const set of backup.sets) {
    const name = normalizeName(set.name);
    if (mode === 'merge' && usedSetNames.has(name)) continue;
    usedSetNames.add(name);
    timerSets.push({ id: createId(), name: set.name, timerIds: mapTimerIds(set.timerIds) });
  }

  // Настройки собираются по полям: чужие/лишние ключи в состояние не попадают.
  const settings: Settings = {
    lang: mode === 'replace' ? backup.settings.lang : current.settings.lang,
    vibration: mode === 'replace' ? backup.settings.vibration : current.settings.vibration,
    theme: mode === 'replace' ? backup.settings.theme : current.settings.theme,
    notificationPermission: current.settings.notificationPermission,
  };

  // «Объединить» оставляет существующие записи и дописывает новые в конец;
  // «Заменить» записывает только то, что было в файле.
  const existingTimers: CustomTimer[] =
    mode === 'merge'
      ? current.customTimers.map((timer) => ({
          id: timer.id,
          name: timer.name,
          durationSec: timer.durationSec,
        }))
      : [];
  const existingSets: TimerSet[] =
    mode === 'merge'
      ? current.timerSets.map((set) => ({ id: set.id, name: set.name, timerIds: [...set.timerIds] }))
      : [];

  return {
    customTimers: [...existingTimers, ...customTimers],
    timerSets: [...existingSets, ...timerSets],
    settings,
    addedTimers: customTimers.length,
    addedSets: timerSets.length,
  };
}
