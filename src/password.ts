/**
 * Хранение паролей: PBKDF2-HMAC-SHA-256 через Web Crypto (`crypto.subtle`).
 *
 * В записи пользователя лежит только необратимый хеш с солью: открытый пароль
 * никуда не сохраняется (ни в `users`, ни в `session`, ни в консоль).
 * Параметры схемы (SECURITY-AUDIT.md, §1):
 * - функция вывода ключа — PBKDF2-HMAC-SHA-256;
 * - итераций — не меньше 210 000;
 * - соль — 16 случайных байт на каждого пользователя;
 * - длина ключа — 32 байта, соль и хеш хранятся в base64;
 * - версия схемы (`PASSWORD_SCHEME_VERSION`) — чтобы её можно было поднять в будущем.
 */

/** Текущая версия схемы хранения пароля. */
export const PASSWORD_SCHEME_VERSION = 1;

/** Количество итераций PBKDF2 (нижняя граница — 210 000). */
export const PBKDF2_ITERATIONS = 210_000;

/** Длина соли в байтах. */
const SALT_BYTES = 16;

/** Длина производного ключа в байтах (256 бит). */
const HASH_BYTES = 32;

/** То, что реально попадает в запись пользователя. */
export interface PasswordRecord {
  /** Версия схемы хранения. */
  version: number;
  /** Соль в base64 (16 байт). */
  salt: string;
  /** Хеш PBKDF2 в base64. */
  hash: string;
  /** Число итераций, с которым посчитан этот хеш. */
  iterations: number;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return window.btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** True, если браузер даёт Web Crypto (нужен защищённый контекст: https или localhost). */
export function isPasswordCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.crypto?.subtle?.deriveBits === 'function';
}

/** Сравнение байт без раннего выхода — не даёт узнать длину совпадающего префикса. */
function timingSafeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index];
  return diff === 0;
}

/** Выводит ключ PBKDF2-HMAC-SHA-256 из пароля и соли. */
async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<Uint8Array> {
  const subtle = window.crypto.subtle;
  const baseKey = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    HASH_BYTES * 8
  );
  return new Uint8Array(bits);
}

/** Считает новую запись пароля: случайная соль 16 байт + PBKDF2 с 210 000 итераций. */
export async function createPasswordRecord(password: string): Promise<PasswordRecord> {
  const salt = window.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  return {
    version: PASSWORD_SCHEME_VERSION,
    salt: toBase64(salt),
    hash: toBase64(hash),
    iterations: PBKDF2_ITERATIONS,
  };
}

/** Проверяет пароль по сохранённой записи; открытый пароль нигде не сохраняется. */
export async function verifyPassword(password: string, record: PasswordRecord): Promise<boolean> {
  if (!record.salt || !record.hash) return false;
  const iterations = Number.isInteger(record.iterations) && record.iterations > 0
    ? record.iterations
    : PBKDF2_ITERATIONS;
  const salt = fromBase64(record.salt);
  const expected = fromBase64(record.hash);
  const actual = await deriveKey(password, salt, iterations);
  return timingSafeEqual(actual, expected);
}
