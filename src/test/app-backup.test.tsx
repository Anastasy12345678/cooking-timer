/**
 * Экспорт и импорт данных через окно настроек (PRD §4 п.14):
 * скачивание файла, подтверждение импорта, объединение и замена,
 * отказ на испорченных файлах и изоляция данных разных пользователей.
 */
import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildBackup, serializeBackup } from '../backup';
import type { AppState } from '../types';
import {
  currentUserId,
  logoutThroughUi,
  openCreateTimerDialog,
  registerThroughUi,
  renderApp,
  setupUser,
  storedCustomTimers,
  storedSettings,
  storedSets,
  storedUsers,
  waitForText,
} from './utils';

const PASSWORD = 'кухня-пароль';

/** Текст файла бэкапа с заданными данными (как будто его сделало другое устройство). */
function fileText(patch: Partial<AppState> = {}): string {
  const state: AppState = {
    customTimers: [],
    activeTimers: [],
    timerSets: [],
    settings: { lang: 'ru', vibration: true, notificationPermission: 'default', theme: 'minimal' },
    ...patch,
  };
  return serializeBackup(buildBackup(state));
}

async function openSettings(user: ReturnType<typeof setupUser>): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Настройки' }));
}

/** Выбор файла в скрытом поле импорта (как будто пользователь выбрал файл). */
async function uploadBackup(
  user: ReturnType<typeof setupUser>,
  text: string,
  fileName = 'kitchen-timer-backup.json'
): Promise<void> {
  const input = screen.getByTestId('import-file-input');
  const file = new File([text], fileName, { type: 'application/json' });
  await user.upload(input, file);
}

async function createTimer(
  user: ReturnType<typeof setupUser>,
  name: string,
  minutes: string
): Promise<void> {
  await openCreateTimerDialog(user);
  await user.type(screen.getByLabelText('Название'), name);
  await user.type(screen.getByLabelText('Минуты'), minutes);
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Сохранить' }));
}

async function readBlob(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Экспорт: скачивание файла', () => {
  it('отдаёт файл kitchen-timer-backup-ГГГГ-ММ-ДД.json только с данными пользователя', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await createTimer(user, 'Мой чай', '7');
    await openSettings(user);

    let downloaded: Blob | undefined;
    const createObjectURL = vi.fn((blob: Blob) => {
      downloaded = blob;
      return 'blob:backup';
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
    const clickedAnchors: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedAnchors.push(this);
    });

    await user.click(screen.getByRole('button', { name: 'Экспорт в файл' }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:backup');
    expect(clickedAnchors).toHaveLength(1);
    expect(clickedAnchors[0].download).toMatch(/^kitchen-timer-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(clickedAnchors[0].href).toBe('blob:backup');

    expect(downloaded).toBeDefined();
    const text = await readBlob(downloaded as Blob);
    const parsed = JSON.parse(text) as { app: string; version: number; data: Record<string, unknown> };
    expect(parsed.app).toBe('kitchen-timer');
    expect(parsed.version).toBe(1);
    expect((parsed.data.customTimers as { name: string }[]).map((timer) => timer.name)).toEqual([
      'Мой чай',
    ]);

    // Учётные данные и чужие сущности в файл не попадают.
    for (const forbidden of ['password', 'passwordHash', 'passwordSalt', 'userId', '"users"']) {
      expect(text).not.toContain(forbidden);
    }
    expect(screen.getByRole('status')).toHaveTextContent('Данные сохранены в файл');
  });
});

describe('Импорт: подтверждение и запись данных', () => {
  it('«Заменить мои данные» заменяет таймеры, наборы и настройки без перезагрузки', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await createTimer(user, 'Паста', '9');
    const userId = currentUserId();

    const text = fileText({
      customTimers: [
        { id: 'imported-1', name: 'Суп', durationSec: 600 },
        { id: 'imported-2', name: 'Каша', durationSec: 300 },
      ],
      timerSets: [{ id: 'imported-set', name: 'Завтрак', timerIds: ['eggs-soft', 'spaghetti'] }],
      settings: { lang: 'en', vibration: false, notificationPermission: 'default', theme: 'dream' },
    });

    await openSettings(user);
    await uploadBackup(user, text);
    await waitForText('В файле найдено: 2 таймера, 1 набор');
    await user.click(screen.getByRole('button', { name: 'Заменить мои данные' }));

    expect(storedCustomTimers(userId).map((timer) => timer.name)).toEqual(['Суп', 'Каша']);
    expect(storedSets(userId).map((set) => set.name)).toEqual(['Завтрак']);
    expect(storedSettings(userId)).toMatchObject({ lang: 'en', vibration: false, theme: 'dream' });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dream');

    // Интерфейс обновился сразу: язык, наборы и таймеры уже из файла.
    expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start: Суп' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start: Завтрак' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start: Паста' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Импорт выполнен: добавлено 2 таймера, 1 набор');
  });

  it('«Объединить» не плодит дубликаты и добавляет новые таймеры и наборы', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await createTimer(user, 'Паста', '9');
    const userId = currentUserId();

    const text = fileText({
      customTimers: [
        { id: 'imported-1', name: 'Паста', durationSec: 540 },
        { id: 'imported-2', name: 'Суп', durationSec: 600 },
      ],
      timerSets: [
        { id: 'imported-set-1', name: 'Ужин', timerIds: ['chicken', 'potato-boiled', 'rice'] },
        { id: 'imported-set-2', name: 'Завтрак', timerIds: ['eggs-soft', 'spaghetti'] },
      ],
      settings: { lang: 'en', vibration: false, notificationPermission: 'default', theme: 'food' },
    });

    await openSettings(user);
    await uploadBackup(user, text);
    await waitForText('В файле найдено: 2 таймера, 2 набора');
    await user.click(screen.getByRole('button', { name: 'Объединить' }));

    expect(storedCustomTimers(userId).map((timer) => timer.name)).toEqual(['Паста', 'Суп']);
    expect(storedSets(userId).map((set) => set.name)).toEqual(['Ужин', 'Рыбный ужин', 'Завтрак']);
    // Настройки при объединении не меняются.
    expect(storedSettings(userId)).toMatchObject({ lang: 'ru', vibration: true, theme: 'minimal' });
    expect(screen.getByRole('status')).toHaveTextContent('Импорт выполнен: добавлено 1 таймер, 1 набор');
    expect(screen.getByRole('button', { name: 'Запустить: Суп' })).toBeInTheDocument();
  });

  it('«Отмена» ничего не меняет', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await createTimer(user, 'Паста', '9');
    const userId = currentUserId();
    const before = JSON.stringify(storedCustomTimers(userId));

    await openSettings(user);
    await uploadBackup(user, fileText({ customTimers: [{ id: 'x', name: 'Суп', durationSec: 600 }] }));
    await waitForText('В файле найдено: 1 таймер, 0 наборов');
    await user.click(screen.getByRole('button', { name: 'Отмена' }));

    expect(JSON.stringify(storedCustomTimers(userId))).toBe(before);
    expect(screen.queryByRole('button', { name: 'Объединить' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Импорт из файла' })).toBeInTheDocument();
  });
});

describe('Импорт: отказ на неподходящих файлах', () => {
  it('не-JSON, чужой формат и другая версия — понятная ошибка, данные не меняются', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    const userId = currentUserId();
    const before = JSON.stringify(storedCustomTimers(userId));

    await openSettings(user);

    await uploadBackup(user, 'это точно не json');
    await waitForText('Не получилось прочитать файл: это не JSON');

    await uploadBackup(user, JSON.stringify({ app: 'другое-приложение', version: 1, data: {} }));
    await waitForText('Это не файл «Кухонного таймера» — импорт отменён');

    await uploadBackup(
      user,
      JSON.stringify({ app: 'kitchen-timer', version: 2, data: { customTimers: [], sets: [], settings: {} } })
    );
    await waitForText('Файл создан другой версией приложения — импорт отменён');

    await uploadBackup(
      user,
      JSON.stringify({
        app: 'kitchen-timer',
        version: 1,
        data: {
          customTimers: [{ id: 'a', name: 'Суп', durationSec: 1e400 }],
          sets: [],
          settings: {},
        },
      })
    );
    await waitForText('В файле есть повреждённые записи — импорт отменён, ваши данные не изменились');

    expect(JSON.stringify(storedCustomTimers(userId))).toBe(before);
    expect(screen.queryByRole('button', { name: 'Объединить' })).toBeNull();
  });

  it('файл больше 1 МБ отклоняется до разбора', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    const userId = currentUserId();
    const before = JSON.stringify(storedCustomTimers(userId));

    await openSettings(user);
    const input = screen.getByTestId('import-file-input');
    const bigFile = new File([new Uint8Array(1024 * 1024 + 1)], 'big.json', {
      type: 'application/json',
    });
    await user.upload(input, bigFile);

    await waitForText('Файл больше 1 МБ — выберите файл поменьше');
    expect(JSON.stringify(storedCustomTimers(userId))).toBe(before);
  });

  it('файл без таймеров и наборов отклоняется', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await openSettings(user);

    await uploadBackup(user, fileText());

    await waitForText('В файле нет ни таймеров, ни наборов — импортировать нечего');
    expect(screen.queryByRole('button', { name: 'Объединить' })).toBeNull();
  });
});

describe('Импорт: данные пользователей не смешиваются', () => {
  it('импорт пользователем B не меняет данные пользователя A', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await createTimer(user, 'Паста', '9');
    const firstUser = currentUserId();
    const firstTimers = JSON.stringify(storedCustomTimers(firstUser));
    const firstSets = JSON.stringify(storedSets(firstUser));

    await logoutThroughUi(user);
    await registerThroughUi(user, 'Боб', PASSWORD);
    const secondUser = currentUserId();
    expect(secondUser).not.toBe(firstUser);

    const text = fileText({
      customTimers: [{ id: 'imported-1', name: 'Суп', durationSec: 600 }],
      timerSets: [{ id: 'imported-set', name: 'Завтрак', timerIds: ['eggs-soft', 'spaghetti'] }],
    });

    await openSettings(user);
    await uploadBackup(user, text);
    await waitForText('В файле найдено: 1 таймер, 1 набор');
    await user.click(screen.getByRole('button', { name: 'Объединить' }));

    expect(storedCustomTimers(secondUser).map((timer) => timer.name)).toEqual(['Суп']);
    expect(storedSets(secondUser).map((set) => set.name)).toEqual(['Ужин', 'Рыбный ужин', 'Завтрак']);
    // Данные первого пользователя, учётные записи и сеанс не тронуты.
    expect(JSON.stringify(storedCustomTimers(firstUser))).toBe(firstTimers);
    expect(JSON.stringify(storedSets(firstUser))).toBe(firstSets);
    expect(storedUsers()).toHaveLength(2);
    expect(JSON.parse(window.localStorage.getItem('session') ?? 'null')).toEqual({
      userId: secondUser,
    });
    expect(screen.getByRole('heading', { name: 'Библиотека' })).toBeInTheDocument();
  });
});
