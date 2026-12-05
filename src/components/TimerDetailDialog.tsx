import { useTimers } from '../context/TimerContext';
import type { ActiveTimer } from '../types';
import { formatClock, getRemainingMs } from '../format';
import { PauseIcon, PlayIcon, ResetIcon } from './Icons';
import { Button } from './ui/button';

interface TimerDetailDialogProps {
  timer: ActiveTimer;
  onClose: () => void;
}

/** Содержимое модального окна детального таймера: крупный отсчёт и действия. */
export function TimerDetailDialog({ timer, onClose }: TimerDetailDialogProps) {
  const { now, t, pauseTimer, resumeTimer, resetTimer, closeTimer } = useTimers();
  const isDone = timer.status === 'done';
  const isPaused = timer.status === 'paused';

  const handleReset = () => {
    resetTimer(timer.id);
    onClose();
  };

  const handleClose = () => {
    closeTimer(timer.id);
    onClose();
  };

  return (
    <div className="detail">
      {isDone ? (
        <span className="detail__done">{t.done}</span>
      ) : (
        <span className={`detail__time${isPaused ? ' detail__time--paused' : ''}`}>
          {formatClock(getRemainingMs(timer, now))}
        </span>
      )}

      {isDone ? (
        <Button type="button" variant="primary" onClick={handleClose}>
          {t.close}
        </Button>
      ) : (
        <div className="detail__actions">
          <div className="detail__action">
            <Button
              type="button"
              variant="round"
              aria-label={isPaused ? t.resume : t.pause}
              onClick={() => (isPaused ? resumeTimer(timer.id) : pauseTimer(timer.id))}
            >
              {isPaused ? <PlayIcon /> : <PauseIcon />}
            </Button>
            <span className="detail__action-label">{isPaused ? t.resume : t.pause}</span>
          </div>
          <div className="detail__action">
            <Button type="button" variant="round" aria-label={t.reset} onClick={handleReset}>
              <ResetIcon />
            </Button>
            <span className="detail__action-label">{t.reset}</span>
          </div>
        </div>
      )}
    </div>
  );
}
