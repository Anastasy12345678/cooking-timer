import type { ActiveTimer, Lang } from './types';

export function getRemainingMs(timer: ActiveTimer, now: number): number {
  if (timer.status === 'done') return 0;
  if (timer.status === 'paused') return Math.max(0, timer.remainingMs ?? 0);
  return Math.max(0, timer.endTime - now);
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDuration(durationSec: number, lang: Lang): string {
  const minutes = Math.floor(durationSec / 60);
  const seconds = durationSec % 60;
  if (minutes > 0 && seconds > 0) {
    return lang === 'en' ? `${minutes} min ${seconds} s` : `${minutes} мин ${seconds} сек`;
  }
  if (minutes > 0) {
    return lang === 'en' ? `${minutes} min` : `${minutes} мин`;
  }
  return lang === 'en' ? `${seconds} s` : `${seconds} сек`;
}

/** Подпись количества наборов: «3 набора» / «3 sets» (для окна импорта). */
export function formatSetCount(count: number, lang: Lang): string {
  if (lang === 'en') return `${count} ${count === 1 ? 'set' : 'sets'}`;
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} набор`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} набора`;
  return `${count} наборов`;
}

/** Подпись количества таймеров в наборе: «3 таймера» / «3 timers» (PRD §4). */
export function formatTimerCount(count: number, lang: Lang): string {
  if (lang === 'en') return `${count} ${count === 1 ? 'timer' : 'timers'}`;
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} таймер`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} таймера`;
  return `${count} таймеров`;
}
