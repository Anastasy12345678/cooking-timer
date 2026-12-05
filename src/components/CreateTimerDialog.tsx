import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useTimers } from '../context/TimerContext';
import { Button } from './ui/button';
import { Input } from './ui/input';

interface CreateTimerDialogProps {
  onSaved: () => void;
}

/** Содержимое модального окна создания своего таймера. */
export function CreateTimerDialog({ onSaved }: CreateTimerDialogProps) {
  const { t, addCustomTimer } = useTimers();
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState('');
  const [seconds, setSeconds] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);

  const onlyDigits = (event: ChangeEvent<HTMLInputElement>) => event.target.value.replace(/\D/g, '');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const minutesValue = minutes ? Number.parseInt(minutes, 10) : 0;
    const secondsValue = Math.min(59, seconds ? Number.parseInt(seconds, 10) : 0);
    const durationSec = minutesValue * 60 + secondsValue;

    const nextNameError = trimmedName ? null : t.nameRequired;
    const nextTimeError = durationSec > 0 ? null : t.timeRequired;

    setNameError(nextNameError);
    setTimeError(nextTimeError);
    if (nextNameError || nextTimeError) return;

    addCustomTimer(trimmedName, durationSec);
    onSaved();
  };

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label className="field__label" htmlFor="timer-name">
          {t.name}
        </label>
        <Input
          id="timer-name"
          type="text"
          value={name}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value);
            setNameError(null);
          }}
        />
        {nameError && <p className="error">{nameError}</p>}
      </div>

      <div className="field-row">
        <div className="field">
          <label className="field__label" htmlFor="timer-minutes">
            {t.minutes}
          </label>
          <Input
            id="timer-minutes"
            inputMode="numeric"
            type="text"
            value={minutes}
            placeholder="0"
            onChange={(event) => {
              setMinutes(onlyDigits(event));
              setTimeError(null);
            }}
          />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="timer-seconds">
            {t.seconds}
          </label>
          <Input
            id="timer-seconds"
            inputMode="numeric"
            type="text"
            value={seconds}
            placeholder="0"
            onChange={(event) => {
              const digits = onlyDigits(event);
              setSeconds(digits === '' ? '' : String(Math.min(59, Number.parseInt(digits, 10))));
              setTimeError(null);
            }}
          />
        </div>
      </div>
      {timeError && <p className="error">{timeError}</p>}

      <Button type="submit" variant="primary" className="mt-2 min-h-12 self-stretch">
        {t.save}
      </Button>
    </form>
  );
}
