import type { ActiveTimer, AppState, CustomTimer, Settings, TimerSet } from './types';
import { DEFAULT_TIMER_SETS } from './presets';
import { MAX_STORED_ITEMS, NAME_MAX_LENGTH, TIMER_MAX_DURATION_SEC } from './limits';

// Ключи по PRD (§6): данные таймеров и настроек хранятся отдельно для каждого пользователя.
const keyFor = (userId: string) =>
  ({
    custom: `customTimers.${userId}`,
    active: `activeTimers.${userId}`,
    settings: `settings.${userId}`,
    sets: `sets.${userId}`,
  }) as const;

// Старые ключи (до появления пользователей) читаем один раз для миграции.
const LEGACY_KEYS = {
  custom: ['customTimers', 'kitchenTimer.customTimers'],
  active: ['activeTimers', 'kitchenTimer.activeTimers'],
  settings: ['settings', 'kitchenTimer.settings'],
} as const;

const DEFAULT_SETTINGS: Settings = {
  lang: 'ru',
  vibration: true,
  notificationPermission: 'default',
  theme: 'minimal',
};

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be unavailable (private mode / quota) — app keeps working in memory */
  }
}

/**
 * Читает данные пользователя по его ключу; если ключа ещё нет,
 * один раз переносит данные из старых общих ключей (миграция без потери данных).
 */
function readWithMigration(key: string, legacyKeys: readonly string[]): unknown {
  const own = read(key);
  if (own !== null) return own;
  for (const legacy of legacyKeys) {
    const value = read(legacy);
    if (value !== null) {
      write(key, value);
      remove(legacy);
      return value;
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Конечное число в допустимом диапазоне — отсекает NaN, Infinity и мусор из хранилища. */
function isFiniteNumberInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

/** Имя из хранилища: обрезаем пробелы и длину, пустое имя не принимаем. */
function parseName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim().slice(0, NAME_MAX_LENGTH);
  return name ? name : null;
}

/** Массивы из хранилища ограничиваем по количеству записей (защита от мусора). */
function takeItems(value: unknown[]): unknown[] {
  return value.slice(0, MAX_STORED_ITEMS);
}

/** Свои таймеры из недоверенного значения (`localStorage` или файл импорта). */
export function parseCustomTimers(value: unknown): CustomTimer[] {
  if (!Array.isArray(value)) return [];
  return takeItems(value)
    .map((item) => {
      if (!isRecord(item) || typeof item.id !== 'string') return null;
      const name = parseName(item.name);
      if (!name || !isFiniteNumberInRange(item.durationSec, 1, TIMER_MAX_DURATION_SEC)) return null;
      return { id: item.id, name, durationSec: Math.round(item.durationSec) };
    })
    .filter((timer): timer is CustomTimer => timer !== null);
}

function parseActiveTimers(value: unknown, now: number): ActiveTimer[] {
  if (!Array.isArray(value)) return [];
  return takeItems(value)
    .map((item): ActiveTimer | null => {
      if (!isRecord(item) || typeof item.id !== 'string') return null;
      const name = parseName(item.name);
      if (!name) return null;
      if (!isFiniteNumberInRange(item.durationSec, 1, TIMER_MAX_DURATION_SEC)) return null;
      if (!isFiniteNumberInRange(item.endTime, 0, Number.MAX_SAFE_INTEGER)) return null;
      if (item.status !== 'running' && item.status !== 'paused' && item.status !== 'done') return null;

      const timer: ActiveTimer = {
        id: item.id,
        name,
        durationSec: Math.round(item.durationSec),
        endTime: item.endTime,
        status: item.status,
      };
      if (typeof item.isCustom === 'boolean') timer.isCustom = item.isCustom;
      if (isFiniteNumberInRange(item.pausedAt, 0, Number.MAX_SAFE_INTEGER)) timer.pausedAt = item.pausedAt;
      if (isFiniteNumberInRange(item.remainingMs, 0, Number.MAX_SAFE_INTEGER)) {
        timer.remainingMs = item.remainingMs;
      }
      return timer;
    })
    .filter((timer): timer is ActiveTimer => timer !== null)
    .map((timer) => {
      // Пока вкладка была закрыта, таймер мог дойти до нуля:
      // помечаем «Готово» без звука, вибрации и уведомления.
      if (timer.status === 'running' && timer.endTime <= now) {
        return { ...timer, status: 'done' as const, remainingMs: 0 };
      }
      if (timer.status === 'paused' && typeof timer.remainingMs !== 'number') {
        return { ...timer, remainingMs: Math.max(0, timer.endTime - (timer.pausedAt ?? now)) };
      }
      return timer;
    });
}

/** Настройки из недоверенного значения: каждое поле проверяется, плохое — значение по умолчанию. */
export function parseSettings(value: unknown): Settings {
  if (!isRecord(value)) return { ...DEFAULT_SETTINGS };
  return {
    lang: value.lang === 'en' ? 'en' : 'ru',
    vibration: typeof value.vibration === 'boolean' ? value.vibration : DEFAULT_SETTINGS.vibration,
    notificationPermission:
      value.notificationPermission === 'granted' || value.notificationPermission === 'denied'
        ? value.notificationPermission
        : 'default',
    theme: value.theme === 'food' || value.theme === 'dream' ? value.theme : DEFAULT_SETTINGS.theme,
  };
}

/** Наборы из недоверенного значения (`localStorage` или файл импорта). */
export function parseTimerSets(value: unknown): TimerSet[] {
  if (!Array.isArray(value)) return [];
  return takeItems(value)
    .map((item): TimerSet | null => {
      if (!isRecord(item) || typeof item.id !== 'string') return null;
      const name = parseName(item.name);
      if (!name || !Array.isArray(item.timerIds)) return null;
      const timerIds = takeItems(item.timerIds).filter((id): id is string => typeof id === 'string');
      return { id: item.id, name, timerIds };
    })
    .filter((set): set is TimerSet => set !== null);
}

/**
 * Наборы живут в отдельном ключе пользователя. Если ключа ещё нет (первая загрузка),
 * один раз заполняем его встроенными «Ужин» и «Рыбный ужин» — дальше их можно
 * менять и удалять, повторной заливки не будет (пустой список тоже сохраняется).
 */
function loadTimerSets(userId: string): TimerSet[] {
  const key = keyFor(userId).sets;
  const stored = read(key);
  if (stored === null) {
    const seeded = DEFAULT_TIMER_SETS.map((set) => ({ ...set, timerIds: [...set.timerIds] }));
    write(key, seeded);
    return seeded;
  }
  return parseTimerSets(stored);
}

export function loadState(userId: string): AppState {
  const now = Date.now();
  const keys = keyFor(userId);
  return {
    customTimers: parseCustomTimers(readWithMigration(keys.custom, LEGACY_KEYS.custom)),
    activeTimers: parseActiveTimers(readWithMigration(keys.active, LEGACY_KEYS.active), now),
    timerSets: loadTimerSets(userId),
    settings: parseSettings(readWithMigration(keys.settings, LEGACY_KEYS.settings)),
  };
}

export function saveCustomTimers(userId: string, timers: CustomTimer[]): void {
  write(keyFor(userId).custom, timers);
}

export function saveActiveTimers(userId: string, timers: ActiveTimer[]): void {
  write(keyFor(userId).active, timers);
}

export function saveSettings(userId: string, settings: Settings): void {
  write(keyFor(userId).settings, settings);
}

export function saveTimerSets(userId: string, sets: TimerSet[]): void {
  write(keyFor(userId).sets, sets);
}
