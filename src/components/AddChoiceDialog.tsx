import { useTimers } from '../context/TimerContext';

interface AddChoiceDialogProps {
  /** «Таймер» → существующая форма создания таймера. */
  onPickTimer: () => void;
  /** «Набор» → форма набора. */
  onPickSet: () => void;
}

/**
 * Небольшое окно «Что добавить?» (PRD §3): два крупных варианта-карточки,
 * из которых открывается нужная форма. Оформление — токены текущей темы.
 */
export function AddChoiceDialog({ onPickTimer, onPickSet }: AddChoiceDialogProps) {
  const { t } = useTimers();

  return (
    <div className="add-choice">
      <button type="button" className="add-choice__card" onClick={onPickTimer}>
        <span className="add-choice__title">{t.addTimerOption}</span>
      </button>
      <button type="button" className="add-choice__card" onClick={onPickSet}>
        <span className="add-choice__title">{t.addSetOption}</span>
      </button>
    </div>
  );
}
