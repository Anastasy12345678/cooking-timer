import type { Lang } from '../types';
import { formatDuration, formatTimerCount } from '../format';
import { PencilIcon, TrashIcon } from './Icons';
import { Button } from './ui/button';

interface TimerSetCardProps {
  name: string;
  /** Сколько таймеров запустит набор. */
  timerCount: number;
  /** Время самого долгого блюда набора, сек. */
  longestSec: number;
  lang: Lang;
  startLabel: string;
  editLabel: string;
  deleteLabel: string;
  onStart: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Карточка набора таймеров в блоке «Наборы» (PRD §4 п.13, DESIGN.md §1.2).
 * Вся карточка запускает набор, справа — круглые кнопки «Редактировать» и «Удалить»;
 * они не запускают набор, потому что лежат рядом с кнопкой запуска, а не внутри неё.
 */
export function TimerSetCard({
  name,
  timerCount,
  longestSec,
  lang,
  startLabel,
  editLabel,
  deleteLabel,
  onStart,
  onEdit,
  onDelete,
}: TimerSetCardProps) {
  return (
    <li className="set-card">
      <button
        type="button"
        className="set-card__main"
        aria-label={`${startLabel}: ${name}`}
        onClick={onStart}
      >
        <span className="set-card__name">{name}</span>
        <span className="set-card__meta">
          <span>{formatTimerCount(timerCount, lang)}</span>{' '}
          <span className="set-card__time">{formatDuration(longestSec, lang)}</span>
        </span>
      </button>
      <div className="set-card__actions">
        <Button type="button" variant="subtle" aria-label={`${editLabel}: ${name}`} onClick={onEdit}>
          <PencilIcon />
        </Button>
        <Button
          type="button"
          variant="subtle"
          className="text-destructive"
          aria-label={`${deleteLabel}: ${name}`}
          onClick={onDelete}
        >
          <TrashIcon />
        </Button>
      </div>
    </li>
  );
}
