/**
 * Юнит-тесты ограничений ввода (src/limits.ts) — одно место правды
 * для форм, авторизации и чтения localStorage.
 */
import { describe, expect, it } from 'vitest';
import {
  MAX_STORED_ITEMS,
  NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  TIMER_MAX_DURATION_SEC,
  TIMER_MAX_MINUTES,
  TIMER_MAX_SECONDS,
  USERNAME_MAX_LENGTH,
} from '../limits';

describe('limits.ts: ограничения ввода', () => {
  it('имя пользователя — до 32 символов', () => {
    expect(USERNAME_MAX_LENGTH).toBe(32);
  });

  it('название таймера и набора — до 60 символов', () => {
    expect(NAME_MAX_LENGTH).toBe(60);
  });

  it('новый пароль — не короче 8 символов', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
  });

  it('время таймера — до 24 часов: 1440 минут и секунды 0–59', () => {
    expect(TIMER_MAX_MINUTES).toBe(1440);
    expect(TIMER_MAX_SECONDS).toBe(59);
    expect(TIMER_MAX_MINUTES * 60).toBe(24 * 60 * 60);
  });

  it('верхняя граница длительности в секундах согласована с минутами и секундами', () => {
    expect(TIMER_MAX_DURATION_SEC).toBe(TIMER_MAX_MINUTES * 60 + TIMER_MAX_SECONDS);
    expect(TIMER_MAX_DURATION_SEC).toBe(86_459);
  });

  it('из localStorage принимается не больше 500 записей', () => {
    expect(MAX_STORED_ITEMS).toBe(500);
  });
});
