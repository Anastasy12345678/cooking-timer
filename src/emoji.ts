import { PRESETS } from './presets';

/**
 * Эмодзи-иконки блюд (DESIGN.md §4). Показываются только в теме «Еда» (`food`):
 * в карточках «Библиотеки» и «Активных» перед названием.
 * В темах `minimal` и `dream` иконок нет — карточки этих тем не меняются.
 */
export const CUSTOM_TIMER_EMOJI = '🍽️';

const PRESET_EMOJI: Record<string, string> = {
  'eggs-hard': '🥚',
  'eggs-soft': '🍳',
  spaghetti: '🍝',
  rice: '🍚',
  buckwheat: '🥣',
  'potato-boiled': '🥔',
  'potato-fried': '🍟',
  'fish-oven': '🐟',
  chicken: '🍗',
  beet: '🍠',
};

/** Эмодзи пресета по его id (список из `src/presets.ts`). */
export function presetEmoji(presetId: string): string {
  return PRESET_EMOJI[presetId] ?? CUSTOM_TIMER_EMOJI;
}

/**
 * Эмодзи активного таймера: имя пресета (ru/en) → иконка блюда,
 * любой свой таймер или изменённое имя — `🍽️`.
 */
export function timerEmoji(name: string, isCustom?: boolean): string {
  if (isCustom) return CUSTOM_TIMER_EMOJI;
  const matched = PRESETS.find((preset) => preset.name === name || preset.nameEn === name);
  return matched ? presetEmoji(matched.id) : CUSTOM_TIMER_EMOJI;
}
