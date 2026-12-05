/**
 * Юнит-тесты экспорта и импорта файла (src/backup.ts):
 * состав файла, круговой экспорт → импорт, объединение с дубликатами,
 * отказ на чужом формате и на мусорных значениях.
 */
import { describe, expect, it } from 'vitest';
import type { AppState } from '../types';
import {
  BACKUP_APP_ID,
  BACKUP_VERSION,
  backupFileName,
  buildBackup,
  buildImportPlan,
  parseBackupFile,
  serializeBackup,
} from '../backup';

function appState(patch: Partial<AppState> = {}): AppState {
  return {
    customTimers: [{ id: 'timer-1', name: 'Паста', durationSec: 540 }],
    activeTimers: [
      {
        id: 'active-1',
        name: 'Рис',
        durationSec: 900,
        endTime: 1_700_000_000_000,
        status: 'running',
      },
    ],
    timerSets: [{ id: 'set-1', name: 'Мой ужин', timerIds: ['chicken', 'timer-1'] }],
    settings: { lang: 'en', vibration: false, notificationPermission: 'granted', theme: 'food' },
    ...patch,
  };
}

/** Текст файла бэкапа с заданными данными. */
function backupText(patch: Partial<AppState> = {}): string {
  return serializeBackup(buildBackup(appState(patch)));
}

describe('backup.ts: состав файла экспорта', () => {
  it('содержит метку приложения, версию, дату и только данные пользователя', () => {
    const backup = buildBackup(appState(), new Date('2025-03-04T10:20:30.000Z'));

    expect(backup.app).toBe(BACKUP_APP_ID);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(backup.exportedAt).toBe('2025-03-04T10:20:30.000Z');
    expect(backup.data.customTimers).toEqual([{ id: 'timer-1', name: 'Паста', durationSec: 540 }]);
    expect(backup.data.sets).toEqual([
      { id: 'set-1', name: 'Мой ужин', timerIds: ['chicken', 'timer-1'] },
    ]);
    expect(backup.data.settings).toEqual({ lang: 'en', vibration: false, theme: 'food' });
  });

  it('не содержит паролей, хешей, userId, users, сеанса и активных таймеров', () => {
    const text = backupText();

    for (const forbidden of [
      'password',
      'passwordHash',
      'passwordSalt',
      'passwordIterations',
      'userId',
      'session',
      '"users"',
      'activeTimers',
      'notificationPermission',
      'Рис',
    ]) {
      expect(text).not.toContain(forbidden);
    }
  });

  it('имя файла — kitchen-timer-backup-ГГГГ-ММ-ДД.json', () => {
    expect(backupFileName(new Date(2025, 0, 7))).toBe('kitchen-timer-backup-2025-01-07.json');
    expect(backupFileName(new Date(2025, 11, 31))).toBe('kitchen-timer-backup-2025-12-31.json');
  });
});

describe('backup.ts: разбор файла', () => {
  it('принимает собственный файл', () => {
    const result = parseBackupFile(backupText());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.timers).toEqual([{ id: 'timer-1', name: 'Паста', durationSec: 540 }]);
    expect(result.backup.sets).toHaveLength(1);
    expect(result.backup.settings).toMatchObject({ lang: 'en', vibration: false, theme: 'food' });
  });

  it('отклоняет не-JSON, чужой формат и другую версию', () => {
    expect(parseBackupFile('не json вовсе')).toEqual({ ok: false, error: 'notJson' });
    expect(parseBackupFile('{"app":"другое"}')).toEqual({ ok: false, error: 'wrongApp' });
    expect(
      parseBackupFile(JSON.stringify({ app: 'kitchen-timer', version: 2, data: {} }))
    ).toEqual({ ok: false, error: 'wrongVersion' });
  });

  it('отклоняет файл без ожидаемой структуры', () => {
    expect(parseBackupFile('[]')).toEqual({ ok: false, error: 'badStructure' });
    expect(parseBackupFile('"строка"')).toEqual({ ok: false, error: 'badStructure' });
    expect(
      parseBackupFile(JSON.stringify({ app: 'kitchen-timer', version: 1 }))
    ).toEqual({ ok: false, error: 'badStructure' });
    expect(
      parseBackupFile(
        JSON.stringify({ app: 'kitchen-timer', version: 1, data: { customTimers: [], sets: [] } })
      )
    ).toEqual({ ok: false, error: 'badStructure' });
    expect(
      parseBackupFile(
        JSON.stringify({
          app: 'kitchen-timer',
          version: 1,
          data: { customTimers: 'не массив', sets: [], settings: {} },
        })
      )
    ).toEqual({ ok: false, error: 'badStructure' });
  });

  it('отклоняет файл, где есть повреждённые записи', () => {
    const bad = JSON.stringify({
      app: 'kitchen-timer',
      version: 1,
      data: {
        customTimers: [
          { id: 'a', name: 'Норм', durationSec: 600 },
          { id: 'b', name: 'Огромное', durationSec: 1e400 },
          { id: 'c', name: 'Отрицательное', durationSec: -5 },
          { id: 'd', name: '', durationSec: 60 },
          { id: 42, name: 'Без id', durationSec: 60 },
        ],
        sets: [],
        settings: {},
      },
    });
    expect(parseBackupFile(bad)).toEqual({ ok: false, error: 'invalidData' });

    const badSet = JSON.stringify({
      app: 'kitchen-timer',
      version: 1,
      data: {
        customTimers: [],
        sets: [{ id: 'x', name: 'Набор', timerIds: 'нет' }],
        settings: {},
      },
    });
    expect(parseBackupFile(badSet)).toEqual({ ok: false, error: 'invalidData' });
  });

  it('ограничивает число записей: 501 таймер — отказ', () => {
    const timers = Array.from({ length: 501 }, (_, index) => ({
      id: `timer-${index}`,
      name: `Таймер ${index}`,
      durationSec: 60,
    }));
    const text = JSON.stringify({
      app: 'kitchen-timer',
      version: 1,
      data: { customTimers: timers, sets: [], settings: {} },
    });
    expect(parseBackupFile(text)).toEqual({ ok: false, error: 'invalidData' });
  });

  it('обрезает слишком длинные названия до 60 символов', () => {
    const longName = 'я'.repeat(500);
    const text = JSON.stringify({
      app: 'kitchen-timer',
      version: 1,
      data: {
        customTimers: [{ id: 'a', name: longName, durationSec: 600 }],
        sets: [],
        settings: {},
      },
    });
    const result = parseBackupFile(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.timers[0].name).toHaveLength(60);
  });

  it('мусорные значения настроек заменяются значениями по умолчанию', () => {
    const text = JSON.stringify({
      app: 'kitchen-timer',
      version: 1,
      data: {
        customTimers: [],
        sets: [],
        settings: { lang: 'de', vibration: 'да', theme: 'neon' },
      },
    });
    const result = parseBackupFile(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.settings).toEqual({
      lang: 'ru',
      vibration: true,
      theme: 'minimal',
      notificationPermission: 'default',
    });
  });

  it('не отравляет Object.prototype через ключ __proto__', () => {
    const text = `{
      "app": "kitchen-timer",
      "version": 1,
      "data": {
        "__proto__": { "polluted": true },
        "customTimers": [
          { "id": "a", "name": "Суп", "durationSec": 600, "__proto__": { "polluted": true } }
        ],
        "sets": [{ "id": "s", "name": "Набор", "timerIds": ["eggs-soft", "spaghetti"], "__proto__": { "polluted": true } }],
        "settings": { "lang": "en", "vibration": true, "theme": "dream", "__proto__": { "polluted": true } }
      }
    }`;

    const result = parseBackupFile(text);
    expect(result.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty('polluted')).toBe(false);
    if (!result.ok) return;
    expect(result.backup.timers[0]).toEqual({ id: 'a', name: 'Суп', durationSec: 600 });
    expect(result.backup.settings.theme).toBe('dream');
  });
});

describe('backup.ts: план импорта', () => {
  it('круговой экспорт → «Заменить» даёт те же таймеры, наборы и настройки', () => {
    const current = appState();
    const text = serializeBackup(buildBackup(current));
    const parsed = parseBackupFile(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const other = appState({
      customTimers: [],
      timerSets: [],
      settings: { lang: 'ru', vibration: true, notificationPermission: 'default', theme: 'minimal' },
    });
    const plan = buildImportPlan(other, parsed.backup, 'replace');

    expect(plan.customTimers.map((timer) => [timer.name, timer.durationSec])).toEqual([
      ['Паста', 540],
    ]);
    expect(plan.timerSets.map((set) => set.name)).toEqual(['Мой ужин']);
    expect(plan.settings).toMatchObject({ lang: 'en', vibration: false, theme: 'food' });
    // id генерируются заново, но ссылки набора указывают на новый id своего таймера.
    expect(plan.customTimers[0].id).not.toBe('timer-1');
    expect(plan.timerSets[0].id).not.toBe('set-1');
    expect(plan.timerSets[0].timerIds).toEqual(['chicken', plan.customTimers[0].id]);
    expect(plan.addedTimers).toBe(1);
    expect(plan.addedSets).toBe(1);
  });

  it('«Заменить» не переносит разрешение на уведомления из файла', () => {
    const text = backupText();
    const parsed = parseBackupFile(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const plan = buildImportPlan(
      appState({ settings: { lang: 'ru', vibration: true, notificationPermission: 'denied', theme: 'minimal' } }),
      parsed.backup,
      'replace'
    );
    expect(plan.settings.notificationPermission).toBe('denied');
    expect(plan.settings.lang).toBe('en');
  });

  it('«Объединить» пропускает дубликаты по названию и времени и добавляет новые', () => {
    const text = backupText({
      customTimers: [
        { id: 'imported-1', name: 'Паста', durationSec: 540 },
        { id: 'imported-2', name: 'Паста', durationSec: 540 },
        { id: 'imported-3', name: 'Суп', durationSec: 600 },
      ],
      timerSets: [
        { id: 'imported-set-1', name: 'Мой ужин', timerIds: ['chicken'] },
        { id: 'imported-set-2', name: 'Завтрак', timerIds: ['eggs-soft', 'imported-3'] },
      ],
      settings: { lang: 'en', vibration: false, notificationPermission: 'granted', theme: 'food' },
    });
    const parsed = parseBackupFile(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const current = appState({
      settings: { lang: 'ru', vibration: true, notificationPermission: 'default', theme: 'minimal' },
    });
    const plan = buildImportPlan(current, parsed.backup, 'merge');

    // «Паста» уже есть — не дублируется; «Суп» добавлен в конец.
    expect(plan.customTimers.map((timer) => timer.name)).toEqual(['Паста', 'Суп']);
    expect(plan.addedTimers).toBe(1);
    // Набор с тем же названием пропущен, новый добавлен и ссылается на новый id таймера.
    expect(plan.timerSets.map((set) => set.name)).toEqual(['Мой ужин', 'Завтрак']);
    expect(plan.timerSets[1].timerIds).toEqual(['eggs-soft', plan.customTimers[1].id]);
    expect(plan.addedSets).toBe(1);
    // Настройки при объединении не меняются — остаются текущие.
    expect(plan.settings).toEqual({
      lang: 'ru',
      vibration: true,
      theme: 'minimal',
      notificationPermission: 'default',
    });
  });

  it('«Объединить» не меняет текущие таймеры и наборы', () => {
    const text = backupText({
      customTimers: [{ id: 'imported-1', name: 'Суп', durationSec: 600 }],
      timerSets: [],
    });
    const parsed = parseBackupFile(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const current = appState();
    const snapshot = JSON.stringify(current);
    buildImportPlan(current, parsed.backup, 'merge');
    expect(JSON.stringify(current)).toBe(snapshot);
  });

  it('наборы из файла теряют ссылки на чужие и удалённые таймеры', () => {
    const text = JSON.stringify({
      app: 'kitchen-timer',
      version: 1,
      data: {
        customTimers: [],
        sets: [{ id: 's', name: 'Странный набор', timerIds: ['eggs-soft', 'чужой-id', 'spaghetti'] }],
        settings: {},
      },
    });
    const parsed = parseBackupFile(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const plan = buildImportPlan(appState({ customTimers: [], timerSets: [] }), parsed.backup, 'replace');
    expect(plan.timerSets[0].timerIds).toEqual(['eggs-soft', 'spaghetti']);
  });
});
