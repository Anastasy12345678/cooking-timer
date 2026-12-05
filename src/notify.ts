import type { PermissionState, Theme } from './types';

/** Общая обёртка AudioContext: создаём, играем, закрываем; ошибки не мешают работе. */
function withAudio(fallbackMs: number, build: (audio: AudioContext) => void): void {
  try {
    const AudioCtor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const audio = new AudioCtor();
    build(audio);
    window.setTimeout(() => {
      void audio.close();
    }, fallbackMs);
  } catch {
    /* звук недоступен — не мешаем остальному поведению */
  }
}

/** Синтезированный колокольчик через AudioContext (без mp3) — тема «Минимал». */
export function playBell(): void {
  withAudio(2200, (audio) => {
    const start = audio.currentTime;
    const partials = [
      { freq: 1046.5, gain: 0.5 },
      { freq: 1568.0, gain: 0.26 },
      { freq: 2093.0, gain: 0.14 },
      { freq: 2637.0, gain: 0.07 },
    ];
    partials.forEach(({ freq, gain }) => {
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = freq;
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(gain, start + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 1.6);
      oscillator.connect(envelope);
      envelope.connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 1.7);
    });
  });
}

/** Тема «Еда»: короткий «поп»-аккорд — три тона с быстрой атакой и коротким спадом. */
export function playPopChord(): void {
  withAudio(1200, (audio) => {
    const start = audio.currentTime;
    const chord = [
      { freq: 523.25, gain: 0.3 },
      { freq: 659.25, gain: 0.26 },
      { freq: 783.99, gain: 0.22 },
    ];
    chord.forEach(({ freq, gain }, index) => {
      const at = start + index * 0.04;
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(freq * 1.12, at);
      oscillator.frequency.exponentialRampToValueAtTime(freq, at + 0.08);
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(gain, at + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
      oscillator.connect(envelope);
      envelope.connect(audio.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.45);
    });
  });
}

/** Тема «Мечта»: мягкий перезвон — три синусоидальных тона по очереди с долгим спадом. */
export function playSoftChime(): void {
  withAudio(2600, (audio) => {
    const start = audio.currentTime;
    const notes = [
      { freq: 1174.66, gain: 0.2 },
      { freq: 1567.98, gain: 0.16 },
      { freq: 2093.0, gain: 0.12 },
    ];
    notes.forEach(({ freq, gain }, index) => {
      const at = start + index * 0.18;
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = freq;
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(gain, at + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + 1.3);
      oscillator.connect(envelope);
      envelope.connect(audio.destination);
      oscillator.start(at);
      oscillator.stop(at + 1.4);
    });
  });
}

/**
 * Звук завершения таймера зависит от темы (DESIGN.md §4–5):
 * `minimal` — колокольчик, `food` — короткий «поп»-аккорд, `dream` — мягкий перезвон.
 * Сигнал один раз, громкость та же; звук не меняет сохранённые данные и настройки.
 */
export function playCompletionSound(theme: Theme): void {
  if (theme === 'food') {
    playPopChord();
    return;
  }
  if (theme === 'dream') {
    playSoftChime();
    return;
  }
  playBell();
}


export function vibrate(): void {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate([200, 100, 200]);
    }
  } catch {
    /* iOS и десктоп игнорируют вибрацию */
  }
}

export function showNativeNotification(title: string, body: string): boolean {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  try {
    if (!('Notification' in window)) return 'denied';
    const result = await Notification.requestPermission();
    return result === 'granted' || result === 'denied' ? result : 'default';
  } catch {
    return 'denied';
  }
}

export function browserNotificationPermission(): PermissionState | null {
  try {
    if (!('Notification' in window)) return null;
    return Notification.permission === 'granted' || Notification.permission === 'denied'
      ? Notification.permission
      : 'default';
  } catch {
    return null;
  }
}
