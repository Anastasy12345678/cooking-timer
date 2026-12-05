/**
 * Общие помощники автотестов: рендер приложения, вход через форму,
 * поиск карточек и работа с «настоящими» таймерами при включённых фейковых.
 */
import { act, render, screen, within } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { vi } from 'vitest';
import App from '../App';
import type { ActiveTimer, Settings, TimerSet, User } from '../types';

/**
 * Настоящий setTimeout, снятый до включения фейковых таймеров: нужен, чтобы
 * дождаться асинхронного хеширования пароля (PBKDF2), пока часы «заморожены».
 */
const realSetTimeout: typeof setTimeout = globalThis.setTimeout.bind(globalThis);

/** user-event без задержек: не конфликтует с фейковыми таймерами. */
export function setupUser(): UserEvent {
  return userEvent.setup({
    delay: null,
    advanceTimers: (ms) => {
      vi.advanceTimersByTime(ms);
    },
  });
}

/** Рендер всего приложения (AuthProvider → AuthScreen или приложение). */
export function renderApp(): RenderResult {
  return render(<App />);
}

/**
 * Ждёт выполнения условия на настоящем таймере (работает и при включённых фейковых).
 * Счётчик попыток вместо времени: «часы» теста могут быть заморожены.
 */
export async function waitForReal(condition: () => boolean, attempts = 600): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (condition()) return;
    await new Promise<void>((resolve) => {
      realSetTimeout(resolve, 5);
    });
  }
  throw new Error('Не дождались условия за отведённое время');
}

/**
 * Ожидание обновления интерфейса после асинхронного действия (вход/регистрация).
 * Обёртка в act() здесь не нужна и вредна: React 18 в async-act не сбрасывает
 * очередь обновлений, пока ждёт настоящий таймер, и тест зависает.
 */
export async function waitForUi(condition: () => boolean, attempts = 600): Promise<void> {
  await waitForReal(condition, attempts);
}

/** Прокрутить фейковые часы вперёд, обновив состояние React. */
export async function advanceTime(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

export function readStorage<T>(key: string): T | null {
  const raw = window.localStorage.getItem(key);
  if (raw === null) return null;
  return JSON.parse(raw) as T;
}

export function writeStorage(key: string, value: unknown): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function storedUsers(): User[] {
  return readStorage<User[]>('users') ?? [];
}

export function currentUserId(): string {
  const session = readStorage<{ userId: string }>('session');
  if (!session) throw new Error('В localStorage нет сеанса');
  return session.userId;
}

export function storedActiveTimers(userId: string): ActiveTimer[] {
  return readStorage<ActiveTimer[]>(`activeTimers.${userId}`) ?? [];
}

export function storedCustomTimers(userId: string) {
  return readStorage<{ id: string; name: string; durationSec: number }[]>(`customTimers.${userId}`) ?? [];
}

export function storedSets(userId: string): TimerSet[] {
  return readStorage<TimerSet[]>(`sets.${userId}`) ?? [];
}

export function storedSettings(userId: string): Settings | null {
  return readStorage<Settings>(`settings.${userId}`);
}

/** Форма на экране входа: на ней только одна кнопка отправки. */
export function authForm(): HTMLElement {
  const form = document.querySelector<HTMLElement>('form');
  if (!form) throw new Error('Форма входа не найдена');
  return form;
}

/** Экран приложения (вход выполнен): формы входа нет, есть «Библиотека». */
export function isAppScreen(): boolean {
  return (
    screen.queryByLabelText('Пароль') === null &&
    screen.queryByRole('heading', { name: 'Библиотека' }) !== null
  );
}

/** Регистрация через форму входа (экран должен быть на вкладке «Вход»). */
export async function registerThroughUi(user: UserEvent, username: string, password: string): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Регистрация' }));
  await user.type(screen.getByLabelText('Имя пользователя'), username);
  await user.type(screen.getByLabelText('Пароль'), password);
  await user.click(within(authForm()).getByRole('button', { name: 'Регистрация' }));
  await waitForUi(isAppScreen);
}

/** Вход через форму (экран должен быть на вкладке «Вход»). */
export async function loginThroughUi(user: UserEvent, username: string, password: string): Promise<void> {
  await user.type(screen.getByLabelText('Имя пользователя'), username);
  await user.type(screen.getByLabelText('Пароль'), password);
  await user.click(within(authForm()).getByRole('button', { name: 'Вход' }));
  await waitForUi(isAppScreen);
}

/** Выход из приложения кнопкой «Выйти» в шапке. */
export async function logoutThroughUi(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Выйти' }));
  await waitForUi(() => screen.queryByLabelText('Пароль') !== null);
}

/** Карточка таймера в «Библиотеке» по названию (li с кнопкой «Запустить»). */
export function libraryCard(name: string): HTMLElement {
  const play = screen.getByRole('button', { name: `Запустить: ${name}` });
  const card = play.closest('li');
  if (!card) throw new Error(`Карточка «${name}» в библиотеке не найдена`);
  return card as HTMLElement;
}

/** Все карточки в колонке «Активные». */
export function activeTimerCards(): HTMLElement[] {
  return screen.queryAllByTestId('active-timer');
}

/** Карточка активного таймера по названию. */
export function activeTimerCard(name: string): HTMLElement {
  const card = activeTimerCards().find((item) => within(item).queryByText(name) !== null);
  if (!card) throw new Error(`Активный таймер «${name}» не найден`);
  return card;
}

/** Открыть окно «Что добавить?» → форму создания своего таймера. */
export async function openCreateTimerDialog(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Добавить' }));
  await user.click(screen.getByRole('button', { name: 'Таймер' }));
}

/** Ожидание появления текста ошибки (сообщения валидации). */
export async function waitForText(text: string): Promise<void> {
  await waitForUi(() => screen.queryByText(text) !== null);
}
