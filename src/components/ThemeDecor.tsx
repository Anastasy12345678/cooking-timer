import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useTimers } from '../context/TimerContext';

/**
 * Слой декора темы (DESIGN.md §0, §6).
 * Фиксированный слой поверх страницы, но под модальными окнами и toast:
 * `pointer-events: none`, z-index 30.
 * «Еда»: при запуске таймера падают 6 фигур (`fall-bounce`), при завершении —
 * дождь из 24 фигур (`rain`) на 3 с.
 * «Мечта»: 24 постоянные искорки (`twinkle`) и единорог 🦄, пробегающий один раз
 * при завершении таймера (`unicorn-run`, 2.5 с, затем удаление).
 * В minimal слой пуст.
 */

const MAX_PIECES = 24;
const FALL_COUNT = 6;
const RAIN_COUNT = 24;
const FALL_LIFETIME_MS = 2200;
const RAIN_LIFETIME_MS = 3000;
const UNICORN_LIFETIME_MS = 2500;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type PieceMode = 'fall' | 'rain';
type PieceShape = 'semicircle' | 'quarter' | 'arch' | 'square';

interface DecorPiece {
  id: number;
  mode: PieceMode;
  shape: PieceShape;
  color: 1 | 2 | 3 | 4;
  /** Позиция по горизонтали, % ширины окна. */
  left: number;
  /** Задержка анимации, с. */
  delay: number;
}

interface DreamStar {
  id: number;
  /** Позиция в процентах от окна — фиксированная, без пересчёта при рендере. */
  left: number;
  top: number;
  /** Размер, px (DESIGN.md §5: 3–8px). */
  size: number;
  /** Длительность мерцания, с (2–4 с). */
  duration: number;
  /** Задержка мерцания, с (до 4 с). */
  delay: number;
}

const SHAPES: PieceShape[] = ['semicircle', 'quarter', 'arch', 'square'];

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Искорки темы «Мечта» создаются один раз при загрузке модуля: при любом
 * рендере берётся тот же массив (детерминированный ПСЧ), элементы не пересоздаются.
 */
function createDreamStars(count: number): DreamStar[] {
  let seed = 20240607;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  return Array.from({ length: count }, (_, index) => ({
    id: index,
    left: 2 + random() * 96,
    top: 3 + random() * 92,
    size: 3 + random() * 5,
    duration: 2 + random() * 2,
    delay: random() * 4,
  }));
}

const DREAM_STARS: DreamStar[] = createDreamStars(MAX_PIECES);

function makePieces(mode: PieceMode, count: number, startId: number): DecorPiece[] {
  return Array.from({ length: count }, (_, index) => ({
    id: startId + index,
    mode,
    shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
    color: (1 + Math.floor(Math.random() * 4)) as DecorPiece['color'],
    left: randomBetween(3, 93),
    // Падение: задержки 0–0.4 с; дождь: 0–1 с, чтобы успеть за 3 с жизни.
    delay: mode === 'fall' ? randomBetween(0, 0.4) : randomBetween(0, 1),
  }));
}

export function ThemeDecor() {
  const { state, startPulse, finishPulse } = useTimers();
  const theme = state.settings.theme;
  const [pieces, setPieces] = useState<DecorPiece[]>([]);
  // Единорог темы «Мечта»: id временного элемента или null, когда его нет в DOM.
  const [unicorn, setUnicorn] = useState<number | null>(null);
  // Источник истины для лимита 24 элемента и таймеров удаления.
  const piecesRef = useRef<DecorPiece[]>([]);
  const unicornRef = useRef<number | null>(null);
  const nextIdRef = useRef(1);
  const timeoutsRef = useRef<number[]>([]);
  const lastStartRef = useRef(0);
  const lastFinishRef = useRef(0);

  const commit = useCallback((next: DecorPiece[]) => {
    piecesRef.current = next;
    setPieces(next);
  }, []);

  const dropUnicorn = useCallback(() => {
    unicornRef.current = null;
    setUnicorn(null);
  }, []);

  const clearAll = useCallback(() => {
    timeoutsRef.current.forEach((timeout) => window.clearTimeout(timeout));
    timeoutsRef.current = [];
    if (piecesRef.current.length > 0) commit([]);
    if (unicornRef.current !== null) dropUnicorn();
  }, [commit, dropUnicorn]);

  /** Общие запреты DESIGN.md §6: только нужная тема, видимая вкладка, без reduced-motion. */
  const canAnimate = useCallback(
    (expectedTheme: 'food' | 'dream') => {
      if (theme !== expectedTheme) return false;
      if (document.visibilityState === 'hidden') return false;
      if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return false;
      return true;
    },
    [theme]
  );

  const spawn = useCallback(
    (mode: PieceMode) => {
      // Дождь и падение фигур — только тема «Еда».
      if (!canAnimate('food')) return;

      // Не более 24 одновременно анимируемых элементов.
      const available = MAX_PIECES - piecesRef.current.length;
      const count = Math.min(mode === 'fall' ? FALL_COUNT : RAIN_COUNT, available);
      if (count <= 0) return;

      const added = makePieces(mode, count, nextIdRef.current);
      nextIdRef.current += count;
      commit([...piecesRef.current, ...added]);

      const lifetime = mode === 'fall' ? FALL_LIFETIME_MS : RAIN_LIFETIME_MS;
      const timeout = window.setTimeout(() => {
        const addedIds = new Set(added.map((piece) => piece.id));
        commit(piecesRef.current.filter((piece) => !addedIds.has(piece.id)));
      }, lifetime);
      timeoutsRef.current.push(timeout);
    },
    [canAnimate, commit]
  );

  const runUnicorn = useCallback(() => {
    // Единорог — только тема «Мечта»; второй одновременно не запускаем.
    if (!canAnimate('dream')) return;
    if (unicornRef.current !== null) return;

    const id = nextIdRef.current;
    nextIdRef.current += 1;
    unicornRef.current = id;
    setUnicorn(id);

    // Пробежал один раз — элемент удаляется из DOM, бесконечного цикла нет.
    const timeout = window.setTimeout(() => {
      if (unicornRef.current === id) dropUnicorn();
    }, UNICORN_LIFETIME_MS);
    timeoutsRef.current.push(timeout);
  }, [canAnimate, dropUnicorn]);

  useEffect(() => {
    if (startPulse === lastStartRef.current) return;
    lastStartRef.current = startPulse;
    if (startPulse > 0) spawn('fall');
  }, [startPulse, spawn]);

  useEffect(() => {
    if (finishPulse === lastFinishRef.current) return;
    lastFinishRef.current = finishPulse;
    if (finishPulse <= 0) return;
    if (theme === 'dream') runUnicorn();
    else spawn('rain');
  }, [finishPulse, theme, runUnicorn, spawn]);

  // Смена темы: чужие временные элементы убираем сразу.
  useEffect(() => {
    if (theme !== 'food') commit([]);
    if (theme !== 'dream') dropUnicorn();
  }, [theme, commit, dropUnicorn]);

  useEffect(() => () => clearAll(), [clearAll]);

  if (theme === 'minimal') return null;

  const showPieces = theme === 'food' && pieces.length > 0;
  const showDream = theme === 'dream';

  if (!showPieces && !showDream) return null;

  return (
    // Пока бежит единорог, две искорки замирают: одновременных анимаций остаётся
    // не больше 24 (22 искорки + единорог + вспышка ✨).
    <div className={`theme-decor${unicorn !== null ? ' theme-decor--unicorn' : ''}`} aria-hidden="true">
      {showDream &&
        DREAM_STARS.map((star) => (
          <span
            key={star.id}
            className="theme-decor__star"
            style={
              {
                left: `${star.left}%`,
                top: `${star.top}%`,
                width: `${star.size}px`,
                height: `${star.size}px`,
                animationDuration: `${star.duration}s`,
                animationDelay: `${star.delay}s`,
              } as CSSProperties
            }
          />
        ))}

      {showDream && unicorn !== null && (
        <div className="theme-decor__unicorn">
          <span className="theme-decor__unicorn-emoji">🦄</span>
          <span className="theme-decor__spark">✨✨</span>
        </div>
      )}

      {showPieces &&
        pieces.map((piece) => (
          <span
            key={piece.id}
            className={`theme-decor__piece theme-decor__piece--${piece.mode} theme-decor__piece--${piece.shape}`}
            style={{
              left: `${piece.left}%`,
              animationDelay: `${piece.delay}s`,
              background: `var(--shape-${piece.color})`,
            }}
          />
        ))}
    </div>
  );
}
