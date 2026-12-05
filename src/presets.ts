import type { CustomTimer, Lang, TimerSet } from './types';

export interface Preset {
  id: string;
  name: string;
  nameEn: string;
  durationSec: number;
}

export const PRESETS: Preset[] = [
  { id: 'eggs-hard', name: 'Яйца вкрутую', nameEn: 'Hard-boiled eggs', durationSec: 10 * 60 },
  { id: 'eggs-soft', name: 'Яйца всмятку', nameEn: 'Soft-boiled eggs', durationSec: 5 * 60 },
  { id: 'spaghetti', name: 'Спагетти', nameEn: 'Spaghetti', durationSec: 11 * 60 },
  { id: 'rice', name: 'Рис', nameEn: 'Rice', durationSec: 15 * 60 },
  { id: 'buckwheat', name: 'Гречка', nameEn: 'Buckwheat', durationSec: 20 * 60 },
  { id: 'potato-boiled', name: 'Картошка вареная', nameEn: 'Boiled potatoes', durationSec: 20 * 60 },
  { id: 'potato-fried', name: 'Картошка жареная', nameEn: 'Fried potatoes', durationSec: 15 * 60 },
  { id: 'fish-oven', name: 'Рыба в духовке', nameEn: 'Fish in the oven', durationSec: 25 * 60 },
  { id: 'chicken', name: 'Курица', nameEn: 'Chicken', durationSec: 35 * 60 },
  { id: 'beet', name: 'Свекла', nameEn: 'Beetroot', durationSec: 40 * 60 },
];

export function presetName(preset: Preset, lang: Lang): string {
  return lang === 'en' ? preset.nameEn : preset.name;
}

/**
 * Встроенные наборы (PRD §4 п.13): из них один раз заполняется `sets.<userId>`
 * при первой загрузке, дальше пользователь меняет и удаляет наборы свободно.
 */
export const TIMER_SETS: { id: string; name: string; presetIds: string[] }[] = [
  { id: 'dinner', name: 'Ужин', presetIds: ['chicken', 'potato-boiled', 'rice'] },
  {
    id: 'fish-dinner',
    name: 'Рыбный ужин',
    presetIds: ['fish-oven', 'potato-boiled', 'beet'],
  },
];

/** Значение по умолчанию для ключа `sets.<userId>` — наборы из `TIMER_SETS`. */
export const DEFAULT_TIMER_SETS: TimerSet[] = TIMER_SETS.map((set) => ({
  id: set.id,
  name: set.name,
  timerIds: [...set.presetIds],
}));

/** Таймер, который запустит набор: пресет или свой таймер библиотеки. */
export interface SetTimer {
  id: string;
  name: string;
  durationSec: number;
  isCustom: boolean;
}

/**
 * Таймеры набора по его `timerIds` в порядке выбора. Удалённые из библиотеки
 * таймеры пропускаются (PRD §4 п.13), поэтому набор может «поредеть» или стать пустым.
 */
export function resolveSetTimers(
  set: TimerSet,
  customTimers: CustomTimer[],
  lang: Lang
): SetTimer[] {
  return set.timerIds.flatMap((id): SetTimer[] => {
    const preset = PRESETS.find((item) => item.id === id);
    if (preset) {
      return [
        { id, name: presetName(preset, lang), durationSec: preset.durationSec, isCustom: false },
      ];
    }
    const custom = customTimers.find((timer) => timer.id === id);
    return custom
      ? [{ id, name: custom.name, durationSec: custom.durationSec, isCustom: true }]
      : [];
  });
}

/** Длительность самого долгого блюда набора, сек. */
export function setLongestDurationSec(timers: SetTimer[]): number {
  return timers.reduce((longest, timer) => Math.max(longest, timer.durationSec), 0);
}
