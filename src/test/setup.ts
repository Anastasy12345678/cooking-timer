/**
 * Общая настройка автотестов (подключается в vite.config.mjs → test.setupFiles).
 *
 * Что делает:
 *  1. подключает matchers jest-dom (`toBeInTheDocument` и т. п.);
 *  2. очищает localStorage перед каждым тестом (тесты независимы друг от друга);
 *  3. добавляет `crypto.subtle` из `node:crypto`, если jsdom его не даёт:
 *     PBKDF2 нужен, чтобы пароли хешировались так же, как в браузере;
 *  4. подменяет браузерные API, которые в jsdom отсутствуют или нежелательны
 *     (AudioContext, Notification, navigator.vibrate, matchMedia) заглушками,
 *     чтобы тесты не издавали звук и не зависели от разрешений системы.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, vi } from 'vitest';

/** Заглушка параметра Web Audio (gain/frequency): свойства есть, звука нет. */
class MockAudioParam {
  value = 0;
  setValueAtTime(): void {}
  linearRampToValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
  cancelScheduledValues(): void {}
}

class MockOscillatorNode {
  type = 'sine';
  frequency = new MockAudioParam();
  detune = new MockAudioParam();
  connect(): void {}
  disconnect(): void {}
  start(): void {}
  stop(): void {}
}

class MockGainNode {
  gain = new MockAudioParam();
  connect(): void {}
  disconnect(): void {}
}

/** Заглушка AudioContext: приложение синтезирует сигнал завершения, тестам звук не нужен. */
class MockAudioContext {
  currentTime = 0;
  state = 'running';
  sampleRate = 48_000;
  destination = {};
  createOscillator(): MockOscillatorNode {
    return new MockOscillatorNode();
  }
  createGain(): MockGainNode {
    return new MockGainNode();
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

/** Заглушка Notification: разрешение всегда «denied», поэтому приложение уходит в toast. */
const MOCK_NOTIFICATION_PERMISSION: NotificationPermission = 'denied';

class MockNotification {
  static permission: NotificationPermission = MOCK_NOTIFICATION_PERMISSION;
  static requestPermission = vi.fn(async (): Promise<NotificationPermission> =>
    MOCK_NOTIFICATION_PERMISSION
  );

  title: string;
  body?: string;

  constructor(title: string, options?: NotificationOptions) {
    this.title = title;
    this.body = options?.body;
  }

  close(): void {}
}

function defineWindowValue(name: string, value: unknown): void {
  Object.defineProperty(window, name, { value, configurable: true, writable: true });
}

/**
 * Node 26 объявляет собственный (экспериментальный) globalThis.localStorage,
 * из-за чего jsdom не подставляет свой Storage и `window.localStorage` оказывается
 * undefined. Простое хранилище в памяти ведёт себя как localStorage в браузере:
 * getItem/setItem/removeItem/clear/length/key, значения — строки.
 */
class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    return this.items.has(key) ? (this.items.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.items.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    this.items.set(String(key), String(value));
  }
}

function ensureStorage(): void {
  // Проверяем через defineProperty-совместимое чтение: Node-овский геттер может вернуть undefined.
  try {
    if (window.localStorage && typeof window.localStorage.getItem === 'function') return;
  } catch {
    /* дальше подставим своё хранилище */
  }
  defineWindowValue('localStorage', new MemoryStorage());
  defineWindowValue('sessionStorage', new MemoryStorage());
}

ensureStorage();

/** jsdom не реализует Web Crypto целиком: подставляем его из Node. */
function installCrypto(): void {
  const subtleAvailable = typeof window.crypto?.subtle?.deriveBits === 'function';
  if (!window.crypto) {
    defineWindowValue('crypto', webcrypto);
    return;
  }
  if (!subtleAvailable) {
    Object.defineProperty(window.crypto, 'subtle', {
      value: webcrypto.subtle,
      configurable: true,
    });
  }
  if (typeof window.crypto.getRandomValues !== 'function') {
    Object.defineProperty(window.crypto, 'getRandomValues', {
      value: webcrypto.getRandomValues.bind(webcrypto),
      configurable: true,
    });
  }
  if (typeof window.crypto.randomUUID !== 'function') {
    Object.defineProperty(window.crypto, 'randomUUID', {
      value: () => webcrypto.randomUUID(),
      configurable: true,
    });
  }
}

installCrypto();
defineWindowValue('AudioContext', MockAudioContext);
defineWindowValue('webkitAudioContext', MockAudioContext);
defineWindowValue('Notification', MockNotification);
defineWindowValue('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
}));

Object.defineProperty(window.navigator, 'vibrate', {
  value: vi.fn(() => true),
  configurable: true,
  writable: true,
});

beforeEach(() => {
  window.localStorage.clear();
  MockNotification.permission = MOCK_NOTIFICATION_PERMISSION;
  vi.clearAllMocks();
});

afterEach(() => {
  // React Testing Library не убирает разметку сам, когда globals выключены.
  cleanup();
});
