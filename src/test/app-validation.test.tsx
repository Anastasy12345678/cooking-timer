/**
 * Граничные случаи создания своего таймера (PRD §10 п.3, §9 п.10):
 * пустое название, нулевое время, больше 24 часов, название длиннее 60 символов.
 */
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NAME_MAX_LENGTH } from '../limits';
import { currentUserId, openCreateTimerDialog, registerThroughUi, renderApp, setupUser, storedCustomTimers } from './utils';

const PASSWORD = 'кухня-пароль';

function saveButton(): HTMLElement {
  const dialog = screen.getByRole('dialog');
  const button = dialog.querySelector('button[type="submit"]');
  if (!button) throw new Error('В окне нет кнопки «Сохранить»');
  return button as HTMLElement;
}

describe('Граничные случаи своего таймера', () => {
  it('пустое название не создаёт таймер и оставляет окно открытым', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await openCreateTimerDialog(user);

    await user.type(screen.getByLabelText('Минуты'), '5');
    await user.click(saveButton());

    expect(screen.getByText('Название обязательно')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(storedCustomTimers(currentUserId())).toHaveLength(0);
  });

  it('минуты 0 и секунды 0 одновременно не создают таймер', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await openCreateTimerDialog(user);

    await user.type(screen.getByLabelText('Название'), 'Чай');
    await user.type(screen.getByLabelText('Минуты'), '0');
    await user.type(screen.getByLabelText('Секунды'), '0');
    await user.click(saveButton());

    expect(screen.getByText('Время должно быть больше нуля')).toBeInTheDocument();
    expect(storedCustomTimers(currentUserId())).toHaveLength(0);
  });

  it('время больше 24 часов отклоняется с понятной ошибкой', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await openCreateTimerDialog(user);

    await user.type(screen.getByLabelText('Название'), 'Слишком долгий');
    await user.type(screen.getByLabelText('Минуты'), '1500');
    await user.click(saveButton());

    expect(screen.getByText('Время — не больше 24 часов')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(storedCustomTimers(currentUserId())).toHaveLength(0);
  });

  it('название длиннее 60 символов не попадает в сохранённый таймер целиком', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await openCreateTimerDialog(user);

    const nameInput = screen.getByLabelText('Название') as HTMLInputElement;
    expect(nameInput).toHaveAttribute('maxLength', String(NAME_MAX_LENGTH));
    await user.type(nameInput, 'я'.repeat(NAME_MAX_LENGTH + 10));
    // Поле не даёт выйти за предел: в значении остаётся не больше 60 символов.
    expect(nameInput.value.length).toBeLessThanOrEqual(NAME_MAX_LENGTH);

    await user.type(screen.getByLabelText('Минуты'), '3');
    await user.click(saveButton());

    const saved = storedCustomTimers(currentUserId());
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toHaveLength(NAME_MAX_LENGTH);
    expect(saved[0].durationSec).toBe(180);
  });

  it('корректный свой таймер сохраняется в библиотеку', async () => {
    const user = setupUser();
    renderApp();
    await registerThroughUi(user, 'Аня', PASSWORD);
    await openCreateTimerDialog(user);

    await user.type(screen.getByLabelText('Название'), 'Мой чай');
    await user.type(screen.getByLabelText('Минуты'), '7');
    await user.type(screen.getByLabelText('Секунды'), '30');
    await user.click(saveButton());

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Запустить: Мой чай' })).toBeInTheDocument();
    const saved = storedCustomTimers(currentUserId());
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ name: 'Мой чай', durationSec: 450 });
  });
});
