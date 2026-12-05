/**
 * Юнит-тесты авторизации и миграции старых записей (src/auth.ts):
 * пароль никогда не хранится открытым текстом, старая запись с открытым
 * паролем заменяется хешем при первом успешном входе.
 */
import { describe, expect, it } from 'vitest';
import { loginUser, registerUser, resetPassword, userExists } from '../auth';
import { verifyPassword } from '../password';
import type { User } from '../types';

const PASSWORD = 'кухня-пароль';

function readUsers(): Record<string, unknown>[] {
  const raw = window.localStorage.getItem('users');
  return raw ? (JSON.parse(raw) as Record<string, unknown>[]) : [];
}

/** Запись в формате прошлых версий приложения: пароль открытым текстом. */
function writeLegacyUser(password: string): void {
  window.localStorage.setItem(
    'users',
    JSON.stringify([{ id: 'legacy-1', username: 'Старый', password }])
  );
}

describe('auth.ts: регистрация и вход', () => {
  it('регистрация сохраняет только соль и хеш, сеанс — только userId', async () => {
    const result = await registerUser('Аня', PASSWORD);
    expect(result.ok).toBe(true);

    const raw = window.localStorage.getItem('users') ?? '';
    expect(raw).not.toContain(PASSWORD);

    const [user] = readUsers();
    expect(user).not.toHaveProperty('password');
    expect(user.passwordSalt).toEqual(expect.any(String));
    expect(user.passwordHash).toEqual(expect.any(String));
    expect(user.passwordIterations).toBe(210_000);

    expect(JSON.parse(window.localStorage.getItem('session') ?? 'null')).toEqual({
      userId: user.id,
    });
  });

  it('повторная регистрация того же имени отклоняется', async () => {
    await registerUser('Аня', PASSWORD);
    const second = await registerUser('аня', 'другой-пароль');
    expect(second).toEqual({ ok: false, error: 'userExists' });
  });

  it('верный пароль пускает, неверный — общая ошибка badCredentials', async () => {
    await registerUser('Аня', PASSWORD);
    window.localStorage.removeItem('session');

    const wrong = await loginUser('Аня', 'неверный-пароль');
    expect(wrong).toEqual({ ok: false, error: 'badCredentials' });
    expect(window.localStorage.getItem('session')).toBeNull();

    const ok = await loginUser('Аня', PASSWORD);
    expect(ok.ok).toBe(true);
    expect(window.localStorage.getItem('session')).not.toBeNull();
  });

  it('сброс пароля (заглушка) тоже пишет хеш, а не открытый текст', async () => {
    await registerUser('Аня', PASSWORD);
    const result = await resetPassword('Аня', 'новый-пароль');
    expect(result.ok).toBe(true);

    const raw = window.localStorage.getItem('users') ?? '';
    expect(raw).not.toContain('новый-пароль');
    expect(userExists('аня')).toBe(true);
  });
});

describe('auth.ts: миграция старого пользователя с открытым паролем', () => {
  it('при верном пароле заменяет открытый пароль на хеш и не теряет данные', async () => {
    writeLegacyUser('старый-пароль');

    const result = await loginUser('Старый', 'старый-пароль');
    expect(result.ok).toBe(true);

    const raw = window.localStorage.getItem('users') ?? '';
    expect(raw).not.toContain('старый-пароль');
    expect(raw).not.toContain('"password"');
    expect(raw).not.toContain('legacyPassword');

    const [migrated] = readUsers() as unknown as User[];
    expect(migrated.id).toBe('legacy-1');
    expect(migrated.username).toBe('Старый');
    expect(migrated.passwordHash.length).toBeGreaterThan(0);
    expect(JSON.parse(window.localStorage.getItem('session') ?? 'null')).toEqual({
      userId: 'legacy-1',
    });

    // Записанный хеш действительно соответствует введённому паролю.
    await expect(
      verifyPassword('старый-пароль', {
        version: migrated.passwordVersion,
        salt: migrated.passwordSalt,
        hash: migrated.passwordHash,
        iterations: migrated.passwordIterations,
      })
    ).resolves.toBe(true);
  });

  it('неверный пароль не мигрирует запись', async () => {
    writeLegacyUser('старый-пароль');

    const result = await loginUser('Старый', 'не тот пароль');
    expect(result).toEqual({ ok: false, error: 'badCredentials' });

    const raw = window.localStorage.getItem('users') ?? '';
    expect(raw).toContain('старый-пароль');
    expect(window.localStorage.getItem('session')).toBeNull();
  });
});
