/**
 * Юнит-тесты хеширования паролей (src/password.ts):
 * соль у каждого своя, верный пароль подтверждается, неверный — нет.
 */
import { describe, expect, it } from 'vitest';
import {
  PBKDF2_ITERATIONS,
  PASSWORD_SCHEME_VERSION,
  createPasswordRecord,
  isPasswordCryptoAvailable,
  verifyPassword,
} from '../password';

const PASSWORD = 'кухонный-пароль';

describe('password.ts: запись пароля', () => {
  it('доступен Web Crypto (crypto.subtle подставлен из node:crypto)', () => {
    expect(isPasswordCryptoAvailable()).toBe(true);
  });

  it('считает хеш PBKDF2 с версией схемы и числом итераций', async () => {
    const record = await createPasswordRecord(PASSWORD);

    expect(record.version).toBe(PASSWORD_SCHEME_VERSION);
    expect(record.iterations).toBe(PBKDF2_ITERATIONS);
    expect(record.iterations).toBeGreaterThanOrEqual(210_000);
    // 16 байт соли и 32 байта хеша в base64.
    expect(window.atob(record.salt)).toHaveLength(16);
    expect(window.atob(record.hash)).toHaveLength(32);
  });

  it('не хранит открытый пароль в записи', async () => {
    const record = await createPasswordRecord(PASSWORD);
    const serialized = JSON.stringify(record);
    expect(serialized).not.toContain(PASSWORD);
  });

  it('для одного пароля выдаёт разные соли и разные хеши', async () => {
    const first = await createPasswordRecord(PASSWORD);
    const second = await createPasswordRecord(PASSWORD);

    expect(first.salt).not.toBe(second.salt);
    expect(first.hash).not.toBe(second.hash);
  });
});

describe('password.ts: проверка пароля', () => {
  it('подтверждает верный пароль', async () => {
    const record = await createPasswordRecord(PASSWORD);
    await expect(verifyPassword(PASSWORD, record)).resolves.toBe(true);
  });

  it('отклоняет неверный пароль', async () => {
    const record = await createPasswordRecord(PASSWORD);
    await expect(verifyPassword('другой-пароль', record)).resolves.toBe(false);
    await expect(verifyPassword(`${PASSWORD} `, record)).resolves.toBe(false);
    await expect(verifyPassword('', record)).resolves.toBe(false);
  });

  it('отклоняет запись без соли или хеша', async () => {
    const record = await createPasswordRecord(PASSWORD);
    await expect(verifyPassword(PASSWORD, { ...record, salt: '' })).resolves.toBe(false);
    await expect(verifyPassword(PASSWORD, { ...record, hash: '' })).resolves.toBe(false);
  });

  it('проверяет по числу итераций из записи, если оно некорректно — берёт 210 000', async () => {
    const record = await createPasswordRecord(PASSWORD);
    // Некорректное число итераций откатывается к значению по умолчанию — пароль всё равно верный.
    await expect(verifyPassword(PASSWORD, { ...record, iterations: 0 })).resolves.toBe(true);
    await expect(verifyPassword('неверный', { ...record, iterations: Number.NaN })).resolves.toBe(false);
  });
});
