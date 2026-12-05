/**
 * Авторизация в интерфейсе (PRD §12, §10):
 * в `users` нет открытого пароля, неверный пароль — ошибка, короткий пароль
 * при регистрации отклоняется, данные разных пользователей не смешиваются.
 */
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  activeTimerCard,
  activeTimerCards,
  authForm,
  currentUserId,
  loginThroughUi,
  logoutThroughUi,
  openCreateTimerDialog,
  registerThroughUi,
  renderApp,
  setupUser,
  storedActiveTimers,
  storedCustomTimers,
  storedSets,
  storedUsers,
  waitForText,
} from './utils';

const PASSWORD = 'кухня-пароль';

describe('Авторизация: регистрация и вход', () => {
  it('регистрация сохраняет соль и хеш пароля, открытого пароля в users нет', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);

    const raw = window.localStorage.getItem('users') ?? '';
    expect(raw).not.toContain(PASSWORD);

    const users = storedUsers();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ username: 'Аня' });
    const record = users[0] as unknown as Record<string, unknown>;
    expect(record.password).toBeUndefined();
    expect(record.passwordSalt).toEqual(expect.any(String));
    expect(record.passwordHash).toEqual(expect.any(String));

    expect(JSON.parse(window.localStorage.getItem('session') ?? 'null')).toEqual({
      userId: users[0].id,
    });
  });

  it('вход с неверным паролем даёт понятную ошибку и не пускает в приложение', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await logoutThroughUi(user);

    await user.type(screen.getByLabelText('Имя пользователя'), 'Аня');
    await user.type(screen.getByLabelText('Пароль'), 'неверный-пароль');
    await user.click(within(authForm()).getByRole('button', { name: 'Вход' }));

    await waitForText('Неверное имя или пароль');
    expect(screen.queryByRole('heading', { name: 'Библиотека' })).toBeNull();
    expect(window.localStorage.getItem('session')).toBeNull();
  });

  it('пароль короче 8 символов при регистрации отклоняется', async () => {
    const user = setupUser();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Регистрация' }));
    await user.type(screen.getByLabelText('Имя пользователя'), 'Боб');
    await user.type(screen.getByLabelText('Пароль'), '1234567');
    await user.click(within(authForm()).getByRole('button', { name: 'Регистрация' }));

    await waitForText('Пароль должен быть не короче 8 символов');
    expect(storedUsers()).toHaveLength(0);
    expect(window.localStorage.getItem('session')).toBeNull();
  });
});

describe('Авторизация: данные пользователей раздельные', () => {
  it('второй пользователь не видит таймеры и наборы первого', async () => {
    const user = setupUser();
    renderApp();

    await registerThroughUi(user, 'Аня', PASSWORD);
    const firstUser = currentUserId();

    await openCreateTimerDialog(user);
    await user.type(screen.getByLabelText('Название'), 'Мой чай');
    await user.type(screen.getByLabelText('Минуты'), '7');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Сохранить' }));
    await user.click(screen.getByRole('button', { name: 'Запустить: Рис' }));
    await user.click(screen.getByRole('button', { name: 'Удалить: Рыбный ужин' }));

    await logoutThroughUi(user);
    await registerThroughUi(user, 'Боб', PASSWORD);
    const secondUser = currentUserId();

    expect(secondUser).not.toBe(firstUser);
    // У второго свои (пустые) списки и наборы по умолчанию.
    expect(activeTimerCards()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Удалить: Мой чай' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Запустить: Рыбный ужин' })).toBeInTheDocument();
    expect(storedCustomTimers(secondUser)).toHaveLength(0);
    expect(storedActiveTimers(secondUser)).toHaveLength(0);
    expect(storedSets(secondUser).map((set) => set.name)).toEqual(['Ужин', 'Рыбный ужин']);

    // Данные первого пользователя не тронуты.
    expect(storedCustomTimers(firstUser).map((timer) => timer.name)).toEqual(['Мой чай']);
    expect(storedActiveTimers(firstUser)).toHaveLength(1);
    expect(storedSets(firstUser).map((set) => set.name)).toEqual(['Ужин']);
  });

  it('после выхода и повторного входа данные первого пользователя на месте', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Запустить: Яйца вкрутую' }));
    const userId = currentUserId();

    await logoutThroughUi(user);
    expect(screen.queryByRole('heading', { name: 'Библиотека' })).toBeNull();

    await loginThroughUi(user, 'Аня', PASSWORD);

    expect(currentUserId()).toBe(userId);
    expect(activeTimerCard('Яйца вкрутую')).toBeInTheDocument();
    expect(storedActiveTimers(userId)).toHaveLength(1);
    expect(storedSets(userId).map((set) => set.name)).toEqual(['Ужин', 'Рыбный ужин']);
  });
});
