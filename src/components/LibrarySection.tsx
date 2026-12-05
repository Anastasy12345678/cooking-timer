import { useTimers } from '../context/TimerContext';
import { presetName, PRESETS, resolveSetTimers, setLongestDurationSec } from '../presets';
import { CUSTOM_TIMER_EMOJI, presetEmoji } from '../emoji';
import { LibraryTimerCard } from './LibraryTimerCard';
import { TimerSetCard } from './TimerSetCard';
import { PlusIcon } from './Icons';
import { Button } from './ui/button';

interface LibrarySectionProps {
  /** Открывает окно «Что добавить?» (таймер или набор). */
  onAdd: () => void;
  /** Открывает форму набора с заполненными полями. */
  onEditSet: (id: string) => void;
}

/** Левая колонка: блоки «Наборы» и «Таймеры» + кнопка «+ Добавить» в заголовке. */
export function LibrarySection({ onAdd, onEditSet }: LibrarySectionProps) {
  const { state, t, startTimer, startTimerSet, deleteCustomTimer, deleteTimerSet } = useTimers();
  const lang = state.settings.lang;
  // Эмодзи-иконки блюд есть только в теме «Еда» (DESIGN.md §4).
  const isFoodTheme = state.settings.theme === 'food';

  // Таймеры набора берутся из библиотеки: удалённые пропускаются, а набор,
  // в котором осталось меньше двух таймеров, не показывается вовсе (PRD §4 п.13).
  const visibleSets = state.timerSets
    .map((set) => ({ set, timers: resolveSetTimers(set, state.customTimers, lang) }))
    .filter(({ timers }) => timers.length >= 2);

  return (
    <>
      <div className="section-head">
        <h2 className="section__title">{t.library}</h2>
        <Button type="button" variant="primary" onClick={onAdd}>
          <PlusIcon size={20} />
          {t.add}
        </Button>
      </div>

      <section className="library-block">
        <h2 className="section__title">{t.sets}</h2>
        {visibleSets.length > 0 ? (
          <ul className="set-list">
            {visibleSets.map(({ set, timers }) => (
              <TimerSetCard
                key={set.id}
                name={set.name}
                timerCount={timers.length}
                longestSec={setLongestDurationSec(timers)}
                lang={lang}
                startLabel={t.play}
                editLabel={t.edit}
                deleteLabel={t.delete}
                onStart={() =>
                  startTimerSet(
                    timers.map((timer) => ({
                      name: timer.name,
                      durationSec: timer.durationSec,
                      isCustom: timer.isCustom,
                    }))
                  )
                }
                onEdit={() => onEditSet(set.id)}
                onDelete={() => deleteTimerSet(set.id)}
              />
            ))}
          </ul>
        ) : (
          <div className="set-empty">
            <p className="set-empty__title">{t.noSets}</p>
            <p className="set-empty__hint">{t.noSetsHint}</p>
          </div>
        )}
      </section>

      <section className="library-block">
        <h2 className="section__title">{t.timers}</h2>
        <ul className="library-grid">
          {PRESETS.map((preset) => {
            const name = presetName(preset, lang);
            return (
              <LibraryTimerCard
                key={preset.id}
                name={name}
                emoji={isFoodTheme ? presetEmoji(preset.id) : undefined}
                durationSec={preset.durationSec}
                lang={lang}
                playLabel={t.play}
                deleteLabel={t.delete}
                onStart={() => startTimer(name, preset.durationSec)}
              />
            );
          })}
          {state.customTimers.map((timer) => (
            <LibraryTimerCard
              key={timer.id}
              name={timer.name}
              emoji={isFoodTheme ? CUSTOM_TIMER_EMOJI : undefined}
              durationSec={timer.durationSec}
              lang={lang}
              playLabel={t.play}
              deleteLabel={t.delete}
              onStart={() => startTimer(timer.name, timer.durationSec, true)}
              onDelete={() => deleteCustomTimer(timer.id)}
            />
          ))}
        </ul>
      </section>
    </>
  );
}
