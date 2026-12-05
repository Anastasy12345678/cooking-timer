/**
 * Smoke-тест приложения (проверка, что оно отрисовывается без ошибок):
 * виден экран входа и его основные элементы, в консоли нет console.error.
 */
import { screen, within } from '@testing-library/react';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { authForm, registerThroughUi, renderApp, setupUser, waitForUi } from './utils';

// Перехватываем console.error на весь файл: любая ошибка React/предупреждение
// в консоли означает, что приложение отрисовывается «с шумом» — это провал.
const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

describe('Smoke: приложение отрисовывается без ошибок', () => {
  afterEach(() => {
    consoleError.mockClear();
  });

  afterAll(() => {
    consoleError.mockRestore();
  });

  it('показывает экран входа с основными элементами', () => {
    renderApp();

    expect(screen.getByRole('heading', { level: 1, name: 'Кухонный таймер' })).toBeInTheDocument();
    // «Вход» — вкладка и кнопка отправки формы.
    expect(screen.getAllByRole('button', { name: 'Вход' })).toHaveLength(2);
    expect(within(authForm()).getByRole('button', { name: 'Вход' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('button', { name: 'Регистрация' })).toBeInTheDocument();
    expect(screen.getByLabelText('Имя пользователя')).toBeInTheDocument();
    expect(screen.getByLabelText('Пароль')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', { name: 'Забыли пароль?' })).toBeInTheDocument();

    expect(consoleError).not.toHaveBeenCalled();
  });

  it('после входа отрисовывает «Библиотеку» и блок «Активные» без ошибок в консоли', async () => {
    const user = setupUser();
    renderApp();

    await registerThroughUi(user, 'Аня', 'кухня-пароль');
    await waitForUi(() => screen.queryByRole('heading', { name: 'Библиотека' }) !== null);

    expect(screen.getByRole('heading', { name: 'Библиотека' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Активные' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Наборы' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Таймеры' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Запустить: Яйца вкрутую' })).toBeInTheDocument();

    expect(consoleError).not.toHaveBeenCalled();
  });
});
