import type { ActiveTimer, AppState, CustomTimer, Settings, TimerSet } from './types';
import { DEFAULT_TIMER_SETS } from './presets';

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

function parseCustomTimers(value: unknown): CustomTimer[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is CustomTimer =>
      isRecord(item) &&
      typeof item.id === 'string' &&
      typeof item.name === 'string' &&
      typeof item.durationSec === 'number' &&
      item.durationSec > 0
  );
}

function parseActiveTimers(value: unknown, now: number): ActiveTimer[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is ActiveTimer =>
        isRecord(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.durationSec === 'number' &&
        typeof item.endTime === 'number' &&
        (item.status === 'running' || item.status === 'paused' || item.status === 'done')
    )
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

function parseSettings(value: unknown): Settings {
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

function parseTimerSets(value: unknown): TimerSet[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is TimerSet =>
        isRecord(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.timerIds) &&
        item.timerIds.every((id) => typeof id === 'string')
    )
    .map((set) => ({ id: set.id, name: set.name, timerIds: [...set.timerIds] }));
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
