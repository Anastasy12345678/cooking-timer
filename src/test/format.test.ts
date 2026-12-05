/**
 * Юнит-тесты форматирования и расчёта остатка (src/format.ts):
 * часы:минуты:секунды на карточке, длительность в библиотеке, склонение «таймеров».
 */
import { describe, expect, it } from 'vitest';
import { formatClock, formatDuration, formatTimerCount, getRemainingMs } from '../format';
import type { ActiveTimer } from '../types';

function activeTimer(patch: Partial<ActiveTimer> = {}): ActiveTimer {
  return {
    id: 'timer-1',
    name: 'Рис',
    durationSec: 600,
    endTime: 10_000,
    status: 'running',
    ...patch,
  };
}

describe('format.ts: formatClock', () => {
  it('показывает минуты и секунды с ведущими нулями', () => {
    expect(formatClock(600_000)).toBe('10:00');
    expect(formatClock(60_000)).toBe('01:00');
    expect(formatClock(61_000)).toBe('01:01');
    expect(formatClock(9_000)).toBe('00:09');
    expect(formatClock(0)).toBe('00:00');
  });

  it('округляет остаток вверх, чтобы 0:01 не превратилась в 0:00 раньше времени', () => {
    expect(formatClock(59_001)).toBe('01:00');
    expect(formatClock(1)).toBe('00:01');
    expect(formatClock(999)).toBe('00:01');
  });

  it('отрицательный остаток показывает 00:00', () => {
    expect(formatClock(-5_000)).toBe('00:00');
  });

  it('больше часа показывает количество минут целиком', () => {
    expect(formatClock(24 * 60 * 60 * 1000)).toBe('1440:00');
  });
});

describe('format.ts: formatDuration', () => {
  it('на русском: минуты и секунды', () => {
    expect(formatDuration(600, 'ru')).toBe('10 мин');
    expect(formatDuration(90, 'ru')).toBe('1 мин 30 сек');
    expect(formatDuration(45, 'ru')).toBe('45 сек');
  });

  it('на английском: min/s', () => {
    expect(formatDuration(600, 'en')).toBe('10 min');
    expect(formatDuration(90, 'en')).toBe('1 min 30 s');
    expect(formatDuration(45, 'en')).toBe('45 s');
  });
});

describe('format.ts: formatTimerCount', () => {
  it('склоняет «таймер» по-русски', () => {
    expect(formatTimerCount(1, 'ru')).toBe('1 таймер');
    expect(formatTimerCount(2, 'ru')).toBe('2 таймера');
    expect(formatTimerCount(3, 'ru')).toBe('3 таймера');
    expect(formatTimerCount(4, 'ru')).toBe('4 таймера');
    expect(formatTimerCount(5, 'ru')).toBe('5 таймеров');
    expect(formatTimerCount(11, 'ru')).toBe('11 таймеров');
    expect(formatTimerCount(21, 'ru')).toBe('21 таймер');
    expect(formatTimerCount(22, 'ru')).toBe('22 таймера');
  });

  it('на английском: timer/timers', () => {
    expect(formatTimerCount(1, 'en')).toBe('1 timer');
    expect(formatTimerCount(3, 'en')).toBe('3 timers');
  });
});

describe('format.ts: getRemainingMs', () => {
  it('у идущего таймера считается от endTime', () => {
    expect(getRemainingMs(activeTimer({ endTime: 15_000 }), 5_000)).toBe(10_000);
  });

  it('у идущего таймера не уходит в минус', () => {
    expect(getRemainingMs(activeTimer({ endTime: 5_000 }), 15_000)).toBe(0);
  });

  it('у паузы берётся сохранённый остаток', () => {
    expect(getRemainingMs(activeTimer({ status: 'paused', remainingMs: 4_000 }), 999_000)).toBe(4_000);
    expect(getRemainingMs(activeTimer({ status: 'paused' }), 999_000)).toBe(0);
  });

  it('у завершённого таймера остаток всегда 0', () => {
    expect(getRemainingMs(activeTimer({ status: 'done', endTime: 999_000 }), 0)).toBe(0);
  });
});
