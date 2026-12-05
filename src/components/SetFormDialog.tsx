import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { TimerSet } from '../types';
import { useTimers } from '../context/TimerContext';
import { presetName, PRESETS } from '../presets';
import { formatDuration } from '../format';
import { NAME_MAX_LENGTH } from '../limits';
import { Button } from './ui/button';
import { Input } from './ui/input';

/** Максимальная длина названия набора — общая с названиями таймеров (`src/limits.ts`). */
const SET_NAME_MAX_LENGTH = NAME_MAX_LENGTH;
/** Минимум таймеров в наборе (PRD §3). */
const SET_MIN_TIMERS = 2;

interface SetFormDialogProps {
  /** Передан — режим редактирования, иначе создание. */
  set?: TimerSet;
  onSaved: () => void;
}

/**
 * Содержимое модального окна набора: создание и редактирование в одной форме
 * (PRD §3 п.3): название до 24 символов и список всех таймеров библиотеки.
 */
export function SetFormDialog({ set, onSaved }: SetFormDialogProps) {
  const { state, t, addTimerSet, updateTimerSet } = useTimers();
  const lang = state.settings.lang;
  const [name, setName] = useState(set?.name ?? '');
  const [selectedIds, setSelectedIds] = useState<string[]>(set?.timerIds ?? []);
  const [nameError, setNameError] = useState<string | null>(null);
  const [timersError, setTimersError] = useState<string | null>(null);

  // Все таймеры библиотеки: 10 пресетов и свои таймеры.
  const options = useMemo(
    () => [
      ...PRESETS.map((preset) => ({
        id: preset.id,
        name: presetName(preset, lang),
        durationSec: preset.durationSec,
      })),
      ...state.customTimers.map((timer) => ({
        id: timer.id,
        name: timer.name,
        durationSec: timer.durationSec,
      })),
    ],
    [lang, state.customTimers]
  );

  const toggle = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
    setTimersError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    // id, которых больше нет в библиотеке, в набор не сохраняем.
    const timerIds = selectedIds.filter((id) => options.some((option) => option.id === id));

    let nextNameError: string | null = null;
    if (!trimmedName) nextNameError = t.nameRequired;
    else if (trimmedName.length > SET_NAME_MAX_LENGTH) nextNameError = t.nameTooLong;
    const nextTimersError = timerIds.length >= SET_MIN_TIMERS ? null : t.setMinTimers;

    setNameError(nextNameError);
    setTimersError(nextTimersError);
    if (nextNameError || nextTimersError) return;

    if (set) updateTimerSet(set.id, trimmedName, timerIds);
    else addTimerSet(trimmedName, timerIds);
    onSaved();
  };

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label className="field__label" htmlFor="set-name">
          {t.name}
        </label>
        <Input
          id="set-name"
          type="text"
          maxLength={SET_NAME_MAX_LENGTH}
          value={name}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value);
            setNameError(null);
          }}
        />
        {nameError && <p className="error">{nameError}</p>}
      </div>

      <div className="field">
        <span className="field__label">{t.timers}</span>
        <div className="set-options" role="group" aria-label={t.timers}>
          {options.map((option) => (
            <label key={option.id} className="set-option">
              <input
                type="checkbox"
                className="set-option__checkbox"
                checked={selectedIds.includes(option.id)}
                onChange={() => toggle(option.id)}
              />
              <span className="set-option__name">{option.name}</span>
              <span className="set-option__time">{formatDuration(option.durationSec, lang)}</span>
            </label>
          ))}
        </div>
        {timersError && <p className="error">{timersError}</p>}
      </div>

      <Button type="submit" variant="primary" className="mt-2 min-h-12 self-stretch">
        {t.save}
      </Button>
    </form>
  );
}
