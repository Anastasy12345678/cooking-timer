import type { User } from './types';

/**
 * Прототип авторизации без сервера: пользователи и сеанс живут в localStorage.
 * Пароль хранится как есть (без хеширования) — это осознанное ограничение PRD §9.
 */
const USERS_KEY = 'users';
const SESSION_KEY = 'session';

export type AuthError =
  | 'nameRequired'
  | 'passwordRequired'
  | 'userExists'
  | 'badCredentials'
  | 'userNotFound';

export type AuthResult = { ok: true; user: User } | { ok: false; error: AuthError };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage недоступен (приватный режим / квота) — работаем в памяти */
  }
}

function readUsers(): User[] {
  const value = read(USERS_KEY);
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is User =>
      isRecord(item) &&
      typeof item.id === 'string' &&
      typeof item.username === 'string' &&
      typeof item.password === 'string'
  );
}

function normalize(username: string): string {
  return username.trim().toLowerCase();
}

export function loadSession(): User | null {
  const value = read(SESSION_KEY);
  if (!isRecord(value) || typeof value.userId !== 'string') return null;
  return readUsers().find((user) => user.id === value.userId) ?? null;
}

function saveSession(userId: string): void {
  write(SESSION_KEY, { userId });
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function registerUser(username: string, password: string): AuthResult {
  const name = username.trim();
  if (!name) return { ok: false, error: 'nameRequired' };
  if (!password) return { ok: false, error: 'passwordRequired' };

  const users = readUsers();
  if (users.some((user) => normalize(user.username) === normalize(name))) {
    return { ok: false, error: 'userExists' };
  }

  const user: User = { id: crypto.randomUUID(), username: name, password };
  write(USERS_KEY, [...users, user]);
  saveSession(user.id);
  return { ok: true, user };
}

/** Поиск пользователя по имени (без учёта регистра) — для шага «Забыли пароль?». */
export function findUser(username: string): User | null {
  const name = username.trim();
  if (!name) return null;
  return readUsers().find((user) => normalize(user.username) === normalize(name)) ?? null;
}

/**
 * Заглушка сброса пароля: личность не проверяется, письмо не отправляется,
 * новый пароль просто перезаписывается в users (как есть, без хеширования).
 */
export function resetPassword(username: string, password: string): AuthResult {
  const name = username.trim();
  if (!name) return { ok: false, error: 'nameRequired' };
  if (!password) return { ok: false, error: 'passwordRequired' };

  const users = readUsers();
  const index = users.findIndex((user) => normalize(user.username) === normalize(name));
  if (index === -1) return { ok: false, error: 'userNotFound' };

  const user: User = { ...users[index], password };
  const next = [...users];
  next[index] = user;
  write(USERS_KEY, next);
  return { ok: true, user };
}

export function loginUser(username: string, password: string): AuthResult {
  const name = username.trim();
  if (!name) return { ok: false, error: 'nameRequired' };
  if (!password) return { ok: false, error: 'passwordRequired' };

  const user = readUsers().find(
    (item) => normalize(item.username) === normalize(name) && item.password === password
  );
  if (!user) return { ok: false, error: 'badCredentials' };

  saveSession(user.id);
  return { ok: true, user };
}
