import type { Lang } from '../types';
import { formatDuration } from '../format';
import { PlayIcon, TrashIcon } from './Icons';
import { Button } from './ui/button';

interface LibraryTimerCardProps {
  name: string;
  /** Эмодзи блюда — только в теме «Еда» (DESIGN.md §4), иначе не передаётся. */
  emoji?: string;
  durationSec: number;
  lang: Lang;
  playLabel: string;
  deleteLabel: string;
  onStart: () => void;
  onDelete?: () => void;
}

/** Карточка пресета или своего таймера в сетке «Библиотеки». */
export function LibraryTimerCard({
  name,
  emoji,
  durationSec,
  lang,
  playLabel,
  deleteLabel,
  onStart,
  onDelete,
}: LibraryTimerCardProps) {
  return (
    <li className="lib-card">
      <span className="lib-card__name">
        {emoji && (
          <span className="card-emoji" aria-hidden="true">
            {emoji}
          </span>
        )}
        {name}
      </span>
      <span className="lib-card__time">{formatDuration(durationSec, lang)}</span>
      <span className="card-shapes" aria-hidden="true">
        <span className="card-shapes__shape card-shapes__shape--1" />
        <span className="card-shapes__shape card-shapes__shape--2" />
        <span className="card-shapes__shape card-shapes__shape--3" />
        <span className="card-shapes__shape card-shapes__shape--4" />
      </span>
      <div className="lib-card__actions">
        {onDelete && (
          <Button type="button" variant="danger" aria-label={`${deleteLabel}: ${name}`} onClick={onDelete}>
            <TrashIcon />
          </Button>
        )}
        <Button type="button" variant="play" aria-label={`${playLabel}: ${name}`} onClick={onStart}>
          <PlayIcon />
        </Button>
      </div>
    </li>
  );
}
