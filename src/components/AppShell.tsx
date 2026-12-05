import { useCallback, useEffect, useState } from 'react';
import { useTimers } from '../context/TimerContext';
import { timerEmoji } from '../emoji';
import { AppHeader } from './AppHeader';
import { ActiveTimerCard } from './ActiveTimerCard';
import { LibrarySection } from './LibrarySection';
import { AddChoiceDialog } from './AddChoiceDialog';
import { SetFormDialog } from './SetFormDialog';
import { Modal } from './Modal';
import { CreateTimerDialog } from './CreateTimerDialog';
import { SettingsDialog } from './SettingsDialog';
import { TimerDetailDialog } from './TimerDetailDialog';
import { ThemeDecor } from './ThemeDecor';

const FOOD_HERO_TITLE = 'КУХОННЫЙ ТАЙМЕР';
const FOOD_MARQUEE_TEXT = 'ВАРИМ ✦ ЖАРИМ ✦ ПЕЧЁМ ✦ ТУШИМ ✦';

type ModalState =
  | { name: 'addChoice' }
  | { name: 'create' }
  | { name: 'setForm'; setId?: string }
  | { name: 'settings' }
  | { name: 'detail'; id: string };

/**
 * Десктопный каркас: шапка на всю ширину + две колонки
 * («Библиотека» слева, «Активные» справа). Детали, «Что добавить?», создание
 * таймера, форма набора и настройки — модальные окна.
 */
export function AppShell() {
  const { state, now, t, pauseTimer, resumeTimer, resetTimer, closeTimer } = useTimers();
  const [modal, setModal] = useState<ModalState | null>(null);
  const isFoodTheme = state.settings.theme === 'food';

  const detailTimer =
    modal?.name === 'detail' ? state.activeTimers.find((timer) => timer.id === modal.id) : undefined;
  // Набор открыт на редактирование, только если он ещё существует.
  const editingSet =
    modal?.name === 'setForm' && modal.setId
      ? state.timerSets.find((set) => set.id === modal.setId)
      : undefined;

  const closeModal = useCallback(() => setModal(null), []);

  // Таймер могли закрыть или сбросить, пока открыто модальное окно деталей.
  useEffect(() => {
    if (modal?.name === 'detail' && !detailTimer) setModal(null);
  }, [modal, detailTimer]);

  // Набор могли удалить, пока открыта его форма.
  useEffect(() => {
    if (modal?.name === 'setForm' && modal.setId && !editingSet) setModal(null);
  }, [modal, editingSet]);

  return (
    <div className="app">
      <AppHeader onOpenSettings={() => setModal({ name: 'settings' })} />

      {isFoodTheme && (
        <section className="food-hero">
          <h1 className="food-hero__title">{FOOD_HERO_TITLE}</h1>
          <div className="food-hero__marquee" aria-hidden="true">
            <div className="food-hero__track">
              <span>{FOOD_MARQUEE_TEXT}</span>
              <span>{FOOD_MARQUEE_TEXT}</span>
            </div>
          </div>
        </section>
      )}

      <main className="workspace">
        <section className="workspace__column">
          <LibrarySection
            onAdd={() => setModal({ name: 'addChoice' })}
            onEditSet={(setId) => setModal({ name: 'setForm', setId })}
          />
        </section>

        <section className="workspace__column">
          <div className="section-head">
            <h2 className="section__title">{t.active}</h2>
          </div>
          <div className="active-list">
            {state.activeTimers.map((timer) => (
              <ActiveTimerCard
                key={timer.id}
                timer={timer}
                emoji={isFoodTheme ? timerEmoji(timer.name, timer.isCustom) : undefined}
                now={now}
                doneLabel={t.done}
                closeLabel={t.close}
                pauseLabel={t.pause}
                resumeLabel={t.resume}
                resetLabel={t.reset}
                onOpen={(id) => setModal({ name: 'detail', id })}
                onClose={closeTimer}
                onPause={pauseTimer}
                onResume={resumeTimer}
                onReset={resetTimer}
              />
            ))}
          </div>
        </section>
      </main>

      <ThemeDecor />

      {modal?.name === 'addChoice' && (
        <Modal title={t.whatToAdd} closeLabel={t.close} onClose={closeModal}>
          <AddChoiceDialog
            onPickTimer={() => setModal({ name: 'create' })}
            onPickSet={() => setModal({ name: 'setForm' })}
          />
        </Modal>
      )}

      {modal?.name === 'create' && (
        <Modal title={t.newTimer} closeLabel={t.close} onClose={closeModal}>
          <CreateTimerDialog onSaved={closeModal} />
        </Modal>
      )}

      {modal?.name === 'setForm' && (
        <Modal
          title={editingSet ? t.editSet : t.newSet}
          closeLabel={t.close}
          onClose={closeModal}
        >
          <SetFormDialog set={editingSet} onSaved={closeModal} />
        </Modal>
      )}

      {modal?.name === 'settings' && (
        <Modal title={t.settings} closeLabel={t.close} onClose={closeModal}>
          <SettingsDialog />
        </Modal>
      )}

      {modal?.name === 'detail' && detailTimer && (
        <Modal title={detailTimer.name} closeLabel={t.close} onClose={closeModal}>
          <TimerDetailDialog timer={detailTimer} onClose={closeModal} />
        </Modal>
      )}
    </div>
  );
}
