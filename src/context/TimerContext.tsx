import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  ActiveTimer,
  AppState,
  CustomTimer,
  Lang,
  PermissionState,
  Settings,
  Theme,
  TimerSet,
} from '../types';
import { loadState, saveActiveTimers, saveCustomTimers, saveSettings, saveTimerSets } from '../storage';
import { STRINGS, type Strings } from '../i18n';
import { NAME_MAX_LENGTH, TIMER_MAX_DURATION_SEC } from '../limits';
import { buildImportPlan, type ImportMode, type ParsedBackup } from '../backup';
import {
  browserNotificationPermission,
  playCompletionSound,
  requestNotificationPermission,
  showNativeNotification,
  vibrate,
} from '../notify';

/** Таймер, который нужно запустить: пресет, свой или элемент набора (PRD §4). */
export interface TimerToStart {
  name: string;
  durationSec: number;
  isCustom?: boolean;
}

type Action =
  | { type: 'ADD_ACTIVE'; name: string; durationSec: number; isCustom?: boolean; now: number }
  | { type: 'ADD_ACTIVE_MANY'; timers: TimerToStart[]; now: number }
  | { type: 'REMOVE_ACTIVE'; id: string }
  | { type: 'PAUSE'; id: string; now: number }
  | { type: 'RESUME'; id: string; now: number }
  | { type: 'FINISH'; id: string }
  | { type: 'ADD_CUSTOM'; name: string; durationSec: number }
  | { type: 'DELETE_CUSTOM'; id: string }
  | { type: 'ADD_SET'; id: string; name: string; timerIds: string[] }
  | { type: 'UPDATE_SET'; id: string; name: string; timerIds: string[] }
  | { type: 'DELETE_SET'; id: string }
  | { type: 'SET_DATA'; customTimers: CustomTimer[]; timerSets: TimerSet[]; settings: Settings }
  | { type: 'SET_SETTINGS'; patch: Partial<Settings> };

/** Названия и длительности приходят из форм; здесь — последняя проверка перед состоянием. */
function sanitizeName(name: string): string {
  return name.trim().slice(0, NAME_MAX_LENGTH);
}

function sanitizeDuration(durationSec: number): number {
  if (!Number.isFinite(durationSec)) return 0;
  return Math.min(TIMER_MAX_DURATION_SEC, Math.max(0, Math.round(durationSec)));
}

function timerReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'ADD_ACTIVE': {
      const durationSec = sanitizeDuration(action.durationSec);
      if (durationSec <= 0) return state;
      const timer: ActiveTimer = {
        id: crypto.randomUUID(),
        name: sanitizeName(action.name),
        durationSec,
        endTime: action.now + durationSec * 1000,
        status: 'running',
        isCustom: action.isCustom ?? false,
      };
      return { ...state, activeTimers: [...state.activeTimers, timer] };
    }
    case 'ADD_ACTIVE_MANY': {
      // Набор запускается как обычные параллельные таймеры: у каждого свой id,
      // уже запущенные экземпляры не заменяются, а дублируются (PRD §8).
      const timers: ActiveTimer[] = action.timers
        .map((input) => ({ ...input, durationSec: sanitizeDuration(input.durationSec) }))
        .filter((input) => input.durationSec > 0)
        .map((input) => ({
          id: crypto.randomUUID(),
          name: sanitizeName(input.name),
          durationSec: input.durationSec,
          endTime: action.now + input.durationSec * 1000,
          status: 'running' as const,
          isCustom: input.isCustom ?? false,
        }));
      return { ...state, activeTimers: [...state.activeTimers, ...timers] };
    }
    case 'REMOVE_ACTIVE':
      return { ...state, activeTimers: state.activeTimers.filter((timer) => timer.id !== action.id) };
    case 'PAUSE':
      return {
        ...state,
        activeTimers: state.activeTimers.map((timer) => {
          if (timer.id !== action.id || timer.status !== 'running') return timer;
          const remaining = Math.max(0, timer.endTime - action.now);
          // Пауза на уже истёкшем таймере не должна «замораживать» его на 00:00 — он завершён.
          if (remaining <= 0) {
            return { ...timer, status: 'done', remainingMs: 0 };
          }
          return { ...timer, status: 'paused', pausedAt: action.now, remainingMs: remaining };
        }),
      };
    case 'RESUME':
      return {
        ...state,
        activeTimers: state.activeTimers.map((timer) =>
          timer.id === action.id && timer.status === 'paused'
            ? {
                ...timer,
                status: 'running',
                pausedAt: undefined,
                remainingMs: undefined,
                endTime: action.now + (timer.remainingMs ?? 0),
              }
            : timer
        ),
      };
    case 'FINISH':
      return {
        ...state,
        activeTimers: state.activeTimers.map((timer) =>
          timer.id === action.id && timer.status !== 'done'
            ? { ...timer, status: 'done', remainingMs: 0 }
            : timer
        ),
      };
    case 'ADD_CUSTOM': {
      const durationSec = sanitizeDuration(action.durationSec);
      const name = sanitizeName(action.name);
      if (!name || durationSec <= 0) return state;
      return {
        ...state,
        customTimers: [...state.customTimers, { id: crypto.randomUUID(), name, durationSec }],
      };
    }
    case 'DELETE_CUSTOM':
      return { ...state, customTimers: state.customTimers.filter((timer) => timer.id !== action.id) };
    case 'ADD_SET':
      return {
        ...state,
        // Новый набор встаёт в конец списка — рядом со старыми (PRD §4 п.13).
        timerSets: [
          ...state.timerSets,
          { id: action.id, name: sanitizeName(action.name), timerIds: action.timerIds },
        ],
      };
    case 'UPDATE_SET':
      return {
        ...state,
        timerSets: state.timerSets.map((set) =>
          set.id === action.id
            ? { ...set, name: sanitizeName(action.name), timerIds: action.timerIds }
            : set
        ),
      };
    case 'DELETE_SET':
      return { ...state, timerSets: state.timerSets.filter((set) => set.id !== action.id) };
    case 'SET_DATA':
      // Импорт файла: свои таймеры, наборы и настройки заменяются целиком.
      // Активные таймеры не трогаем — импорт их не касается (PRD §4 п.14).
      return {
        ...state,
        customTimers: action.customTimers,
        timerSets: action.timerSets,
        settings: action.settings,
      };
    case 'SET_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    default:
      return state;
  }
}

interface TimerContextValue {
  state: AppState;
  now: number;
  t: Strings;
  toast: string | null;
  /** Сигналы для слоя ThemeDecor: увеличиваются при запуске и завершении таймера (DESIGN.md §6). */
  startPulse: number;
  finishPulse: number;
  startTimer: (name: string, durationSec: number, isCustom?: boolean) => void;
  /** Запуск набора: все таймеры сразу, один сигнал декора «таймер запущен». */
  startTimerSet: (timers: TimerToStart[]) => void;
  pauseTimer: (id: string) => void;
  resumeTimer: (id: string) => void;
  resetTimer: (id: string) => void;
  closeTimer: (id: string) => void;
  addCustomTimer: (name: string, durationSec: number) => void;
  deleteCustomTimer: (id: string) => void;
  /** Наборы пользователя (PRD §4 п.13): создание, правка состава, удаление. */
  addTimerSet: (name: string, timerIds: string[]) => void;
  updateTimerSet: (id: string, name: string, timerIds: string[]) => void;
  deleteTimerSet: (id: string) => void;
  setLanguage: (lang: Lang) => void;
  setVibration: (enabled: boolean) => void;
  setTheme: (theme: Theme) => void;
  /** Показать всплывающее сообщение (используется экспортом/импортом данных). */
  showToast: (message: string) => void;
  /**
   * Импорт проверенных данных из файла: «merge» дополняет, «replace» заменяет
   * свои таймеры и наборы. Возвращает, сколько записей реально добавлено.
   */
  importData: (backup: ParsedBackup, mode: ImportMode) => { timers: number; sets: number };
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function TimerProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [state, dispatch] = useReducer(timerReducer, null, () => loadState(userId));
  const [now, setNow] = useState<number>(() => Date.now());
  const [toast, setToast] = useState<string | null>(null);
  const [startPulse, setStartPulse] = useState(0);
  const [finishPulse, setFinishPulse] = useState(0);
  const toastTimeout = useRef<number | undefined>(undefined);
  const notified = useRef<Set<string>>(new Set());

  const t = STRINGS[state.settings.lang];

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    saveCustomTimers(userId, state.customTimers);
  }, [userId, state.customTimers]);

  useEffect(() => {
    saveActiveTimers(userId, state.activeTimers);
  }, [userId, state.activeTimers]);

  useEffect(() => {
    saveSettings(userId, state.settings);
  }, [userId, state.settings]);

  useEffect(() => {
    saveTimerSets(userId, state.timerSets);
  }, [userId, state.timerSets]);

  // Синхронизируем сохранённое разрешение с тем, что реально выдал браузер.
  useEffect(() => {
    const permission = browserNotificationPermission();
    if (permission && permission !== state.settings.notificationPermission) {
      dispatch({ type: 'SET_SETTINGS', patch: { notificationPermission: permission } });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimeout.current);
    toastTimeout.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(toastTimeout.current);
  }, []);

  // Завершение таймеров: ровно один сигнал на таймер.
  useEffect(() => {
    state.activeTimers.forEach((timer) => {
      if (timer.status !== 'running' || timer.endTime > now) return;
      if (notified.current.has(timer.id)) return;
      notified.current.add(timer.id);

      dispatch({ type: 'FINISH', id: timer.id });
      setFinishPulse((pulse) => pulse + 1);
      // Звук завершения зависит от темы (DESIGN.md §4–5), сигнал — ровно один раз.
      playCompletionSound(state.settings.theme);
      if (state.settings.vibration) vibrate();

      const delivered =
        state.settings.notificationPermission === 'granted' &&
        showNativeNotification(timer.name, t.finished);

      if (!delivered) showToast(`${timer.name} — ${t.finished}`);
    });
  }, [now, state.activeTimers, state.settings.vibration, state.settings.notificationPermission, state.settings.theme, t, showToast]);

  const requestPermissionOnce = useCallback(async () => {
    const permission = browserNotificationPermission();
    if (!permission) return;
    if (state.settings.notificationPermission !== 'default' || permission !== 'default') return;
    const result: PermissionState = await requestNotificationPermission();
    dispatch({ type: 'SET_SETTINGS', patch: { notificationPermission: result } });
  }, [state.settings.notificationPermission]);

  const startTimer = useCallback(
    (name: string, durationSec: number, isCustom = false) => {
      dispatch({ type: 'ADD_ACTIVE', name, durationSec, isCustom, now: Date.now() });
      // Синхронизируем «сейчас» с моментом старта, чтобы на карточке сразу было 10:00, а не 10:01.
      setNow(Date.now());
      setStartPulse((pulse) => pulse + 1);
      void requestPermissionOnce();
    },
    [requestPermissionOnce]
  );

  const startTimerSet = useCallback(
    (timers: TimerToStart[]) => {
      if (timers.length === 0) return;
      dispatch({ type: 'ADD_ACTIVE_MANY', timers, now: Date.now() });
      setNow(Date.now());
      // Один сигнал на набор, а не на каждый таймер (PRD §4, DESIGN.md §6).
      setStartPulse((pulse) => pulse + 1);
      void requestPermissionOnce();
    },
    [requestPermissionOnce]
  );

  const pauseTimer = useCallback((id: string) => {
    dispatch({ type: 'PAUSE', id, now: Date.now() });
    setNow(Date.now());
  }, []);
  const resumeTimer = useCallback((id: string) => {
    dispatch({ type: 'RESUME', id, now: Date.now() });
    setNow(Date.now());
  }, []);
  const resetTimer = useCallback((id: string) => {
    notified.current.delete(id);
    dispatch({ type: 'REMOVE_ACTIVE', id });
  }, []);
  const closeTimer = useCallback((id: string) => {
    notified.current.delete(id);
    dispatch({ type: 'REMOVE_ACTIVE', id });
  }, []);
  const addCustomTimer = useCallback(
    (name: string, durationSec: number) => dispatch({ type: 'ADD_CUSTOM', name, durationSec }),
    []
  );
  const deleteCustomTimer = useCallback((id: string) => dispatch({ type: 'DELETE_CUSTOM', id }), []);
  const addTimerSet = useCallback(
    (name: string, timerIds: string[]) =>
      dispatch({ type: 'ADD_SET', id: crypto.randomUUID(), name, timerIds }),
    []
  );
  const updateTimerSet = useCallback(
    (id: string, name: string, timerIds: string[]) =>
      dispatch({ type: 'UPDATE_SET', id, name, timerIds }),
    []
  );
  const deleteTimerSet = useCallback((id: string) => dispatch({ type: 'DELETE_SET', id }), []);
  const setLanguage = useCallback(
    (lang: Lang) => dispatch({ type: 'SET_SETTINGS', patch: { lang } }),
    []
  );
  const setVibration = useCallback(
    (enabled: boolean) => dispatch({ type: 'SET_SETTINGS', patch: { vibration: enabled } }),
    []
  );
  const setTheme = useCallback((theme: Theme) => dispatch({ type: 'SET_SETTINGS', patch: { theme } }), []);

  const importData = useCallback(
    (backup: ParsedBackup, mode: ImportMode) => {
      const plan = buildImportPlan(state, backup, mode);
      dispatch({
        type: 'SET_DATA',
        customTimers: plan.customTimers,
        timerSets: plan.timerSets,
        settings: plan.settings,
      });
      return { timers: plan.addedTimers, sets: plan.addedSets };
    },
    [state]
  );

  // Механизм тем: атрибут data-theme на <html> включает блок токенов из utils.css.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.settings.theme);
  }, [state.settings.theme]);

  const value = useMemo<TimerContextValue>(
    () => ({
      state,
      now,
      t,
      toast,
      startPulse,
      finishPulse,
      startTimer,
      startTimerSet,
      pauseTimer,
      resumeTimer,
      resetTimer,
      closeTimer,
      addCustomTimer,
      deleteCustomTimer,
      addTimerSet,
      updateTimerSet,
      deleteTimerSet,
      setLanguage,
      setVibration,
      setTheme,
      showToast,
      importData,
    }),
    [
      state,
      now,
      t,
      toast,
      startPulse,
      finishPulse,
      startTimer,
      startTimerSet,
      pauseTimer,
      resumeTimer,
      resetTimer,
      closeTimer,
      addCustomTimer,
      deleteCustomTimer,
      addTimerSet,
      updateTimerSet,
      deleteTimerSet,
      setLanguage,
      setVibration,
      setTheme,
      showToast,
      importData,
    ]
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useTimers(): TimerContextValue {
  const context = useContext(TimerContext);
  if (!context) {
    throw new Error('useTimers must be used inside TimerProvider');
  }
  return context;
}
