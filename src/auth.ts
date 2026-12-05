import type { User } from './types';
import { PASSWORD_MIN_LENGTH, USERNAME_MAX_LENGTH } from './limits';
import { createPasswordRecord, isPasswordCryptoAvailable, verifyPassword } from './password';

/**
 * Прототип авторизации без сервера: пользователи и сеанс живут в localStorage.
 *
 * Пароль **не** хранится: в записи пользователя лежат только соль, хеш PBKDF2,
 * число итераций и версия схемы (`src/password.ts`). Если у старого пользователя
 * пароль ещё лежит открытым текстом (`legacyPassword`), он пересчитывается в хеш
 * при первом успешном входе и сразу удаляется из хранилища. В сеанс (`session`)
 * пароль не попадает никогда — там только `userId`.
 */
const USERS_KEY = 'users';
const SESSION_KEY = 'session';

export type AuthError =
  | 'nameRequired'
  | 'passwordRequired'
  | 'userExists'
  | 'badCredentials'
  | 'userNotFound'
  | 'usernameTooLong'
  | 'passwordTooShort'
  /** Браузер не даёт Web Crypto (нет защищённого контекста) — хешировать нечем. */
  | 'cryptoUnavailable';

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

/**
 * Читает `users` и отбрасывает всё, что не похоже на пользователя.
 * Принимаются две формы записи: с хешем (актуальная) и со старым открытым паролем
 * (`legacyPassword`) — только чтобы такой пользователь мог войти и мигрировать.
 */
function readUsers(): User[] {
  const value = read(USERS_KEY);
  if (!Array.isArray(value)) return [];

  const users: User[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== 'string' || typeof item.username !== 'string') continue;

    const hashed =
      typeof item.passwordHash === 'string' &&
      item.passwordHash.length > 0 &&
      typeof item.passwordSalt === 'string' &&
      item.passwordSalt.length > 0;

    if (hashed) {
      users.push({
        id: item.id,
        username: item.username,
        passwordVersion: typeof item.passwordVersion === 'number' ? item.passwordVersion : 1,
        passwordSalt: item.passwordSalt as string,
        passwordHash: item.passwordHash as string,
        passwordIterations:
          typeof item.passwordIterations === 'number' && item.passwordIterations > 0
            ? item.passwordIterations
            : 0,
      });
      continue;
    }

    // Устаревшая запись: пароль открытым текстом. Храним как `legacyPassword`
    // (а не как `password`), чтобы отличить её от актуальной схемы.
    if (typeof item.password === 'string' && item.password.length > 0) {
      users.push({
        id: item.id,
        username: item.username,
        passwordVersion: 0,
        passwordSalt: '',
        passwordHash: '',
        passwordIterations: 0,
        legacyPassword: item.password,
      });
    }
  }
  return users;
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

/** Проверки имени пользователя: обязательное, после trim, не длиннее 32 символов. */
function validateUsername(raw: string): AuthError | null {
  const name = raw.trim();
  if (!name) return 'nameRequired';
  if (name.length > USERNAME_MAX_LENGTH) return 'usernameTooLong';
  return null;
}

/** Проверки нового пароля (только регистрация и смена) — не короче 8 символов. */
function validateNewPassword(password: string): AuthError | null {
  if (!password) return 'passwordRequired';
  if (password.length < PASSWORD_MIN_LENGTH) return 'passwordTooShort';
  return null;
}

export async function registerUser(username: string, password: string): Promise<AuthResult> {
  const usernameError = validateUsername(username);
  if (usernameError) return { ok: false, error: usernameError };
  const passwordError = validateNewPassword(password);
  if (passwordError) return { ok: false, error: passwordError };
  if (!isPasswordCryptoAvailable()) return { ok: false, error: 'cryptoUnavailable' };

  const name = username.trim();
  const users = readUsers();
  if (users.some((user) => normalize(user.username) === normalize(name))) {
    return { ok: false, error: 'userExists' };
  }

  try {
    const record = await createPasswordRecord(password);
    const user: User = {
      id: crypto.randomUUID(),
      username: name,
      passwordVersion: record.version,
      passwordSalt: record.salt,
      passwordHash: record.hash,
      passwordIterations: record.iterations,
    };
    write(USERS_KEY, [...users, user]);
    saveSession(user.id);
    return { ok: true, user };
  } catch {
    return { ok: false, error: 'cryptoUnavailable' };
  }
}

/** Есть ли такой пользователь — для шага «Забыли пароль?». Хеш наружу не отдаётся. */
export function userExists(username: string): boolean {
  const name = username.trim();
  if (!name) return false;
  return readUsers().some((user) => normalize(user.username) === normalize(name));
}

/**
 * Сброс пароля — заглушка без сервера и без письма: личность не проверяется,
 * но новый пароль сохраняется уже хешем (PBKDF2), открытым текстом — никогда.
 */
export async function resetPassword(username: string, password: string): Promise<AuthResult> {
  const usernameError = validateUsername(username);
  if (usernameError) return { ok: false, error: usernameError };
  const passwordError = validateNewPassword(password);
  if (passwordError) return { ok: false, error: passwordError };
  if (!isPasswordCryptoAvailable()) return { ok: false, error: 'cryptoUnavailable' };

  const name = username.trim();
  const users = readUsers();
  const index = users.findIndex((user) => normalize(user.username) === normalize(name));
  if (index === -1) return { ok: false, error: 'userNotFound' };

  try {
    const record = await createPasswordRecord(password);
    const user: User = {
      id: users[index].id,
      username: users[index].username,
      passwordVersion: record.version,
      passwordSalt: record.salt,
      passwordHash: record.hash,
      passwordIterations: record.iterations,
    };
    const next = [...users];
    next[index] = user;
    write(USERS_KEY, next);
    return { ok: true, user };
  } catch {
    return { ok: false, error: 'cryptoUnavailable' };
  }
}

/**
 * Вход. Сообщение об ошибке одинаковое для «нет такого пользователя» и
 * «неверный пароль» (`badCredentials`) — чтобы нельзя было перебрать имена.
 * Старый пароль открытым текстом проверяется один раз и сразу заменяется хешем.
 */
export async function loginUser(username: string, password: string): Promise<AuthResult> {
  const name = username.trim();
  if (!name) return { ok: false, error: 'nameRequired' };
  if (!password) return { ok: false, error: 'passwordRequired' };
  if (!isPasswordCryptoAvailable()) return { ok: false, error: 'cryptoUnavailable' };

  const users = readUsers();
  const index = users.findIndex((user) => normalize(user.username) === normalize(name));
  if (index === -1 || name.length > USERNAME_MAX_LENGTH) {
    return { ok: false, error: 'badCredentials' };
  }

  const stored = users[index];
  try {
    if (stored.legacyPassword !== undefined && !stored.passwordHash) {
      // Миграция: старый пользователь с паролем открытым текстом.
      if (stored.legacyPassword !== password) return { ok: false, error: 'badCredentials' };
      const record = await createPasswordRecord(password);
      const migrated: User = {
        id: stored.id,
        username: stored.username,
        passwordVersion: record.version,
        passwordSalt: record.salt,
        passwordHash: record.hash,
        passwordIterations: record.iterations,
      };
      const next = [...users];
      next[index] = migrated;
      write(USERS_KEY, next);
      saveSession(migrated.id);
      return { ok: true, user: migrated };
    }

    const matches = await verifyPassword(password, {
      version: stored.passwordVersion,
      salt: stored.passwordSalt,
      hash: stored.passwordHash,
      iterations: stored.passwordIterations,
    });
    if (!matches) return { ok: false, error: 'badCredentials' };

    saveSession(stored.id);
    return { ok: true, user: stored };
  } catch {
    return { ok: false, error: 'cryptoUnavailable' };
  }
}
