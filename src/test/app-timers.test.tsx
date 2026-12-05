/**
 * Тесты основного сценария и хода времени (PRD §2, §10):
 * запуск пресета, «Готово» через 10 минут, пауза и продолжение.
 *
 * Часы «замораживаются» через vi.useFakeTimers + vi.setSystemTime, поэтому
 * отсчёт предсказуем: 10:00 → 09:00 → «Готово» без ожидания реального времени.
 */
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activeTimerCard,
  advanceTime,
  currentUserId,
  registerThroughUi,
  renderApp,
  setupUser,
  storedActiveTimers,
} from './utils';

/** Старт тестового времени: 1 января 2025, 12:00 по локальному времени. */
const START = new Date(2025, 0, 1, 12, 0, 0);
const PASSWORD = 'кухня-пароль';

describe('Таймеры: основной сценарий и ход времени', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    vi.setSystemTime(START);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('после регистрации пресет «Яйца вкрутую» запускает таймер 10:00 и пишет endTime', async () => {
    const user = setupUser();
    renderApp();

    await registerThroughUi(user, 'Аня', PASSWORD);

    await user.click(screen.getByRole('button', { name: 'Запустить: Яйца вкрутую' }));

    const card = activeTimerCard('Яйца вкрутую');
    expect(screen.getByRole('heading', { name: 'Активные' })).toBeInTheDocument();
    expect(within(card).getByText('10:00')).toBeInTheDocument();

    const timers = storedActiveTimers(currentUserId());
    expect(timers).toHaveLength(1);
    expect(timers[0]).toMatchObject({
      name: 'Яйца вкрутую',
      durationSec: 600,
      status: 'running',
    });
    // Сохраняется момент окончания: конец отсчёта = сейчас + 600 секунд.
    expect(timers[0].endTime).toBe(START.getTime() + 600_000);
  });

  it('два пресета дают два параллельных таймера', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);

    await user.click(screen.getByRole('button', { name: 'Запустить: Яйца вкрутую' }));
    await user.click(screen.getByRole('button', { name: 'Запустить: Рис' }));

    expect(within(activeTimerCard('Яйца вкрутую')).getByText('10:00')).toBeInTheDocument();
    expect(within(activeTimerCard('Рис')).getByText('15:00')).toBeInTheDocument();
    expect(storedActiveTimers(currentUserId())).toHaveLength(2);
  });

  it('через 10 минут таймер получает статус «Готово» и кнопку «Закрыть»', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Запустить: Яйца вкрутую' }));

    await advanceTime(9 * 60 * 1000);
    expect(within(activeTimerCard('Яйца вкрутую')).getByText('01:00')).toBeInTheDocument();

    await advanceTime(60 * 1000);
    const card = activeTimerCard('Яйца вкрутую');
    expect(within(card).getByText('Готово')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Закрыть' })).toBeInTheDocument();
    expect(storedActiveTimers(currentUserId())[0].status).toBe('done');
    // Системные уведомления тестам не нужны: у завершения есть всплывающее сообщение.
    expect(screen.getByRole('status')).toHaveTextContent('Яйца вкрутую — готово');
  });

  it('пауза останавливает отсчёт, продолжение возвращает его', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Запустить: Яйца вкрутую' }));

    await advanceTime(60_000);
    expect(within(activeTimerCard('Яйца вкрутую')).getByText('09:00')).toBeInTheDocument();

    await user.click(within(activeTimerCard('Яйца вкрутую')).getByRole('button', { name: 'Пауза' }));

    const paused = storedActiveTimers(currentUserId())[0];
    expect(paused.status).toBe('paused');
    expect(paused.remainingMs).toBe(540_000);

    // На паузе время стоит, даже если часы ушли на две минуты вперёд.
    await advanceTime(120_000);
    expect(within(activeTimerCard('Яйца вкрутую')).getByText('09:00')).toBeInTheDocument();

    await user.click(within(activeTimerCard('Яйца вкрутую')).getByRole('button', { name: 'Продолжить' }));
    await advanceTime(30_000);

    expect(within(activeTimerCard('Яйца вкрутую')).getByText('08:30')).toBeInTheDocument();
    const resumed = storedActiveTimers(currentUserId())[0];
    expect(resumed.status).toBe('running');
    expect(resumed.endTime).toBe(START.getTime() + 180_000 + 540_000);
  });
});
