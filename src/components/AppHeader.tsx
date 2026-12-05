import { useAuth } from '../context/AuthContext';
import { useTimers } from '../context/TimerContext';
import { LANGUAGE_OPTIONS } from '../i18n';
import type { Lang } from '../types';
import { ChevronDownIcon, GearIcon } from './Icons';
import { Button } from './ui/button';

interface AppHeaderProps {
  onOpenSettings: () => void;
}

/**
 * Шапка на всю ширину: название слева; справа — имя пользователя,
 * селект языка со своей стрелкой, ⚙️ и «Выйти». Тема переключается в настройках.
 */
export function AppHeader({ onOpenSettings }: AppHeaderProps) {
  const { state, t, setLanguage } = useTimers();
  const { user, signOut } = useAuth();

  return (
    <header className="app-header">
      <h1 className="app-header__title">{t.appTitle}</h1>
      <div className="app-header__actions">
        {user && <span className="app-header__user">{user.username}</span>}
        <span className="select-field">
          <select
            className="select select--header"
            value={state.settings.lang}
            aria-label={t.language}
            onChange={(event) => setLanguage(event.target.value as Lang)}
          >
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span className="select-field__arrow">
            <ChevronDownIcon />
          </span>
        </span>
        <Button type="button" variant="surface" aria-label={t.settings} onClick={onOpenSettings}>
          <GearIcon />
        </Button>
        <Button
          type="button"
          variant="surface"
          className="h-11 w-auto px-4 text-[15px] font-semibold"
          onClick={signOut}
        >
          {t.logout}
        </Button>
      </div>
    </header>
  );
}
