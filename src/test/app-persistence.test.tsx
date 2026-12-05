/**
 * Сохранение данных (PRD §10 п.2, §6) и устойчивость к мусору в localStorage:
 * «перезагрузка» страницы (unmount + повторный render с тем же хранилищем)
 * не теряет сеанс, таймеры и настройки, а повреждённые значения не роняют приложение.
 */
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ActiveTimer } from '../types';
import {
  activeTimerCard,
  activeTimerCards,
  currentUserId,
  registerThroughUi,
  renderApp,
  setupUser,
  storedActiveTimers,
  storedSettings,
  writeStorage,
} from './utils';

const PASSWORD = 'кухня-пароль';

describe('Сохранение: «перезагрузка» страницы', () => {
  it('оставляет сеанс, активный таймер и настройки', async () => {
    const user = setupUser();
    const first = renderApp();

    await registerThroughUi(user, 'Аня', PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Запустить: Яйца вкрутую' }));
    const userId = currentUserId();
    const endTime = storedActiveTimers(userId)[0].endTime;

    // Настройки: тема «Еда» и выключенная вибрация.
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    await user.click(screen.getByRole('button', { name: 'Еда' }));
    await user.click(screen.getByRole('switch', { name: 'Вибрация' }));
    await user.keyboard('{Escape}');
    expect(storedSettings(userId)).toMatchObject({ theme: 'food', vibration: false });

    // «Перезагрузка» вкладки: размонтируем приложение и монтируем заново.
    first.unmount();
    renderApp();

    expect(screen.getByText('Аня')).toBeInTheDocument();
    expect(activeTimerCard('Яйца вкрутую')).toBeInTheDocument();
    // Момент окончания сохранён и отсчёт продолжается с того же места.
    expect(storedActiveTimers(userId)[0].endTime).toBe(endTime);
    expect(document.documentElement.getAttribute('data-theme')).toBe('food');

    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    expect(screen.getByRole('switch', { name: 'Вибрация' })).not.toBeChecked();
  });
});

describe('Устойчивость: повреждённые данные в localStorage', () => {
  it('повреждённый JSON в ключах пользователя не роняет приложение', async () => {
    const user = setupUser();
    const first = renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    const userId = currentUserId();
    first.unmount();

    window.localStorage.setItem(`activeTimers.${userId}`, '{это не JSON');
    window.localStorage.setItem(`customTimers.${userId}`, 'не-массив');
    window.localStorage.setItem(`sets.${userId}`, '42');
    window.localStorage.setItem(`settings.${userId}`, '[]');

    renderApp();

    expect(screen.getByRole('heading', { name: 'Библиотека' })).toBeInTheDocument();
    expect(activeTimerCards()).toHaveLength(0);
    expect(screen.getByText('Наборов пока нет')).toBeInTheDocument();
    // Настройки откатились к значениям по умолчанию: русский язык, тема «Минимал».
    expect(screen.getByRole('combobox', { name: 'Язык' })).toHaveValue('ru');
    expect(document.documentElement.getAttribute('data-theme')).toBe('minimal');
  });

  it('мусорные значения в таймерах отбрасываются, корректные остаются', async () => {
    const user = setupUser();
    const first = renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    const userId = currentUserId();
    first.unmount();

    const now = Date.now();
    writeStorage(`activeTimers.${userId}`, [
      { id: 'a', name: '', durationSec: 600, endTime: now + 600_000, status: 'running' },
      { id: 'b', name: 'Мусор', durationSec: -5, endTime: 'строка', status: 'running' },
      { id: 'c', name: 'Неверный статус', durationSec: 600, endTime: now + 600_000, status: 'летит' },
      'строка вместо объекта',
      null,
      { id: 'd', name: 'Живой таймер', durationSec: 600, endTime: now + 600_000, status: 'running' },
    ]);

    renderApp();

    const cards = activeTimerCards();
    expect(cards).toHaveLength(1);
    expect(activeTimerCard('Живой таймер')).toBeInTheDocument();
    expect(storedActiveTimers(userId)).toHaveLength(1);
  });

  it('битые users и session показывают экран входа вместо падения', () => {
    window.localStorage.setItem('users', '{битый json');
    window.localStorage.setItem('session', '{"userId": 42}');

    renderApp();

    expect(screen.getByLabelText('Пароль')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Регистрация' })).toBeInTheDocument();
  });

  it('сеанс на несуществующего пользователя возвращает к экрану входа', () => {
    window.localStorage.setItem('users', JSON.stringify([]));
    window.localStorage.setItem('session', JSON.stringify({ userId: 'нет-такого' }));

    renderApp();

    expect(screen.getByLabelText('Пароль')).toBeInTheDocument();
  });

  it('таймер, истёкший без открытой вкладки, показывается как «Готово»', async () => {
    const user = setupUser();
    const first = renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    const userId = currentUserId();
    first.unmount();

    const expired: ActiveTimer = {
      id: 'expired-1',
      name: 'Просроченный',
      durationSec: 600,
      endTime: Date.now() - 60_000,
      status: 'running',
    };
    writeStorage(`activeTimers.${userId}`, [expired]);

    renderApp();

    expect(activeTimerCard('Просроченный')).toHaveTextContent('Готово');
    expect(storedActiveTimers(userId)[0].status).toBe('done');
    // Момент завершения был пропущен — звук и уведомление не нужны.
    expect(screen.queryByRole('status')).toBeNull();
  });
});
