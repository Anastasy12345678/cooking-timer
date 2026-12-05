import { useId } from 'react';
import type { CSSProperties } from 'react';
import type { ActiveTimer } from '../types';
import { formatClock, getRemainingMs } from '../format';
import { PauseIcon, PlayIcon, ResetIcon } from './Icons';
import { Button } from './ui/button';

/** Прогресс таймера 0–1 (DESIGN.md §5): 0 — тонкий серп, 1 («Готово») — полная луна. */
function getTimerProgress(timer: ActiveTimer, now: number): number {
  if (timer.status === 'done') return 1;
  const total = timer.durationSec * 1000;
  if (total <= 0) return 1;
  const remaining = getRemainingMs(timer, now);
  return Math.min(1, Math.max(0, 1 - remaining / total));
}

/**
 * Луна темы «Мечта»: диск, из которого маска-круг вычитает часть.
 * Сдвиг вычитающего круга берётся из `--progress`, поэтому фаза растёт вместе
 * с отсчётом и переходит плавно (`transition: 1s linear` в utils.css).
 * В остальных темах элемент скрыт стилями.
 */
function MoonIcon({ progress }: { progress: number }) {
  const maskId = `moon-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <span
      className="timer-card__moon"
      style={{ '--progress': progress } as CSSProperties}
      aria-hidden="true"
    >
      <svg width="32" height="32" viewBox="0 0 32 32" fill="none" focusable="false">
        <defs>
          <mask id={maskId}>
            <circle cx="16" cy="16" r="13" fill="#fff" />
            <circle className="timer-card__moon-shadow" cx="16" cy="16" r="13" fill="#000" />
          </mask>
        </defs>
        <circle cx="16" cy="16" r="13" fill="currentColor" mask={`url(#${maskId})`} />
      </svg>
    </span>
  );
}

interface ActiveTimerCardProps {
  timer: ActiveTimer;
  /** Эмодзи блюда — только в теме «Еда» (DESIGN.md §4), иначе не передаётся. */
  emoji?: string;
  now: number;
  doneLabel: string;
  closeLabel: string;
  pauseLabel: string;
  resumeLabel: string;
  resetLabel: string;
  onOpen: (id: string) => void;
  onClose: (id: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onReset: (id: string) => void;
}

/**
 * Крупная карточка активного таймера: имя, отсчёт и управление прямо на карточке.
 * Клик по карточке открывает модальное окно с детализацией.
 */
export function ActiveTimerCard({
  timer,
  emoji,
  now,
  doneLabel,
  closeLabel,
  pauseLabel,
  resumeLabel,
  resetLabel,
  onOpen,
  onClose,
  onPause,
  onResume,
  onReset,
}: ActiveTimerCardProps) {
  const isDone = timer.status === 'done';
  const isPaused = timer.status === 'paused';
  const progress = getTimerProgress(timer, now);

  return (
    <div
      className={`timer-card${isDone ? ' timer-card--done' : ''}`}
      data-testid="active-timer"
      role="button"
      tabIndex={0}
      onClick={() => onOpen(timer.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(timer.id);
        }
      }}
    >
      <span className="timer-card__name">
        {emoji && (
          <span className="card-emoji" aria-hidden="true">
            {emoji}
          </span>
        )}
        {timer.name}
      </span>
      <MoonIcon progress={progress} />
      {isDone ? (
        <span className="timer-card__done">{doneLabel}</span>
      ) : (
        <span className={`timer-card__time${isPaused ? ' timer-card__time--paused' : ''}`}>
          {formatClock(getRemainingMs(timer, now))}
        </span>
      )}
      <span className="card-shapes" aria-hidden="true">
        <span className="card-shapes__shape card-shapes__shape--1" />
        <span className="card-shapes__shape card-shapes__shape--2" />
        <span className="card-shapes__shape card-shapes__shape--3" />
        <span className="card-shapes__shape card-shapes__shape--4" />
      </span>
      <div className="timer-card__actions">
        {isDone ? (
          <Button
            type="button"
            variant="primary"
            onClick={(event) => {
              event.stopPropagation();
              onClose(timer.id);
            }}
          >
            {closeLabel}
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="surface"
              aria-label={isPaused ? resumeLabel : pauseLabel}
              onClick={(event) => {
                event.stopPropagation();
                if (isPaused) onResume(timer.id);
                else onPause(timer.id);
              }}
            >
              {isPaused ? <PlayIcon /> : <PauseIcon />}
            </Button>
            <Button
              type="button"
              variant="surface"
              aria-label={resetLabel}
              onClick={(event) => {
                event.stopPropagation();
                onReset(timer.id);
              }}
            >
              <ResetIcon />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
