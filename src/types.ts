export type Lang = 'ru' | 'en';

/** Тема оформления (DESIGN.md §0): задаётся атрибутом data-theme на <html>. */
export type Theme = 'minimal' | 'food' | 'dream';

export type PermissionState = 'granted' | 'denied' | 'default';

export type TimerStatus = 'running' | 'paused' | 'done';

export interface CustomTimer {
  id: string;
  name: string;
  durationSec: number;
}

export interface ActiveTimer {
  id: string;
  name: string;
  durationSec: number;
  endTime: number;
  pausedAt?: number;
  remainingMs?: number;
  status: TimerStatus;
  isCustom?: boolean;
}

/**
 * Набор таймеров пользователя (PRD §4 п.13, §6): хранится в `sets.<userId>`,
 * `timerIds` — id пресетов (`src/presets.ts`) и/или своих таймеров (`customTimers`).
 */
export interface TimerSet {
  id: string;
  name: string;
  timerIds: string[];
}

export interface Settings {
  lang: Lang;
  vibration: boolean;
  notificationPermission: PermissionState;
  theme: Theme;
}

export interface AppState {
  customTimers: CustomTimer[];
  activeTimers: ActiveTimer[];
  timerSets: TimerSet[];
  settings: Settings;
}

/**
 * Пользователь прототипа авторизации (без сервера).
 * Пароль не хранится: только соль, хеш PBKDF2, число итераций и версия схемы
 * (`src/password.ts`). Открытый пароль из старых версий живёт лишь до первого входа.
 */
export interface User {
  id: string;
  username: string;
  /** Версия схемы хранения пароля (1 — PBKDF2-HMAC-SHA-256). */
  passwordVersion: number;
  /** Соль в base64, 16 случайных байт. */
  passwordSalt: string;
  /** Хеш PBKDF2 в base64. */
  passwordHash: string;
  /** Число итераций, с которым посчитан хеш. */
  passwordIterations: number;
  /** Устаревший открытый пароль: удаляется при первом успешном входе. */
  legacyPassword?: string;
}
