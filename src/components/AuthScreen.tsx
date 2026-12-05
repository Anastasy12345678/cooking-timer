import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { STRINGS } from '../i18n';
import { resetPassword, userExists } from '../auth';
import type { AuthError } from '../auth';
import { PASSWORD_MIN_LENGTH, USERNAME_MAX_LENGTH } from '../limits';
import { DEFAULT_THEME } from '../themes';
import { Button } from './ui/button';
import { Input } from './ui/input';

// Экран авторизации всегда на русском: язык выбирается в настройках уже после входа.
const t = STRINGS.ru;

const ERROR_TEXT: Record<AuthError, string> = {
  nameRequired: t.authNameRequired,
  passwordRequired: t.authPasswordRequired,
  userExists: t.authUserExists,
  badCredentials: t.authBadCredentials,
  userNotFound: t.authUserNotFound,
  usernameTooLong: t.authUsernameTooLong,
  passwordTooShort: t.authPasswordTooShort,
  cryptoUnavailable: t.authCryptoUnavailable,
};

/** Минимальная длина нового пароля: только регистрация и смена («Забыли пароль?»). */
const MIN_PASSWORD_LENGTH = PASSWORD_MIN_LENGTH;

type Mode = 'login' | 'register';
/** Экраны карточки: вход/регистрация и два шага сброса пароля. */
type View = 'login' | 'register' | 'resetRequest' | 'resetConfirm';

/**
 * Прототип авторизации без сервера: вход и регистрация по имени пользователя и паролю.
 * «Забыли пароль?» — заглушка: письмо не отправляется, личность не проверяется.
 */
export function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const [view, setView] = useState<View>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<AuthError | null>(null);

  // Шаг 1 сброса: имя пользователя и имитация отправки письма.
  const [resetName, setResetName] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [linkSent, setLinkSent] = useState(false);
  // Шаг 2 сброса: новый пароль и его повтор.
  const [newPassword, setNewPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [newPasswordError, setNewPasswordError] = useState<string | null>(null);
  const [repeatError, setRepeatError] = useState<string | null>(null);
  // Сообщение после успешного сброса (показывается на форме входа).
  const [notice, setNotice] = useState<string | null>(null);
  // Хеширование пароля асинхронное: не даём отправить форму дважды.
  const [pending, setPending] = useState(false);

  // До входа используется тема по умолчанию (у пользователя ещё нет настроек).
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', DEFAULT_THEME);
  }, []);

  const clearReset = () => {
    setResetName('');
    setResetError(null);
    setLinkSent(false);
    setNewPassword('');
    setRepeatPassword('');
    setNewPasswordError(null);
    setRepeatError(null);
  };

  const switchMode = (next: Mode) => {
    clearReset();
    setView(next);
    setError(null);
    setNotice(null);
  };

  const startReset = () => {
    clearReset();
    setError(null);
    setNotice(null);
    setView('resetRequest');
  };

  const backToLogin = () => {
    clearReset();
    setError(null);
    setNotice(null);
    setView('login');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      const result = view === 'register' ? await signUp(username, password) : await signIn(username, password);
      setError(result);
    } finally {
      setPending(false);
    }
  };

  // Шаг 1: проверяем только наличие пользователя — письмо не отправляется.
  const handleResetRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = resetName.trim();
    if (!name) {
      setResetError(t.authNameRequired);
      setLinkSent(false);
      return;
    }
    if (name.length > USERNAME_MAX_LENGTH) {
      setResetError(t.authUsernameTooLong);
      setLinkSent(false);
      return;
    }
    if (!userExists(name)) {
      setResetError(t.authUserNotFound);
      setLinkSent(false);
      return;
    }
    setResetError(null);
    setLinkSent(true);
  };

  // Шаг 2: проверяем поля и сохраняем новый пароль уже хешем (PBKDF2).
  const handleResetConfirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;

    let passwordError: string | null = null;
    if (!newPassword) passwordError = t.authPasswordRequired;
    else if (newPassword.length < MIN_PASSWORD_LENGTH) passwordError = t.authPasswordTooShort;

    let repeatMessage: string | null = null;
    if (!repeatPassword) repeatMessage = t.authPasswordRequired;
    else if (repeatPassword !== newPassword) repeatMessage = t.authPasswordsMismatch;

    setNewPasswordError(passwordError);
    setRepeatError(repeatMessage);
    if (passwordError || repeatMessage) return;

    setPending(true);
    let result: Awaited<ReturnType<typeof resetPassword>>;
    try {
      result = await resetPassword(resetName, newPassword);
    } finally {
      setPending(false);
    }

    if (!result.ok) {
      // Пользователь исчез из localStorage между шагами — возвращаем на шаг 1.
      clearReset();
      setView('resetRequest');
      setResetError(ERROR_TEXT[result.error]);
      return;
    }

    clearReset();
    setError(null);
    setNotice(t.authPasswordChanged);
    setView('login');
  };

  const isReset = view === 'resetRequest' || view === 'resetConfirm';

  return (
    <div className="auth">
      <div className="auth__panel">
        <h1 className="auth__title">{t.appTitle}</h1>

        {!isReset && (
          <div className="auth__tabs">
            <Button
              type="button"
              variant={view === 'login' ? 'primary' : 'surface'}
              className="h-11 w-auto px-4 text-[15px] font-semibold"
              onClick={() => switchMode('login')}
            >
              {t.login}
            </Button>
            <Button
              type="button"
              variant={view === 'register' ? 'primary' : 'surface'}
              className="h-11 w-auto px-4 text-[15px] font-semibold"
              onClick={() => switchMode('register')}
            >
              {t.register}
            </Button>
          </div>
        )}

        {isReset && <h2 className="auth__subtitle">{t.authResetTitle}</h2>}

        {(view === 'login' || view === 'register') && (
          <form className="form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="auth-username">
                {t.username}
              </label>
              <Input
                id="auth-username"
                type="text"
                maxLength={USERNAME_MAX_LENGTH}
                value={username}
                autoComplete="username"
                onChange={(event) => {
                  setUsername(event.target.value);
                  setError(null);
                }}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="auth-password">
                {t.password}
              </label>
              <Input
                id="auth-password"
                type="password"
                value={password}
                autoComplete={view === 'login' ? 'current-password' : 'new-password'}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                }}
              />
            </div>

            {view === 'login' && (
              <button type="button" className="auth__link" onClick={startReset}>
                {t.authForgotPassword}
              </button>
            )}

            {notice && <p className="auth__note auth__note--ok">{notice}</p>}
            {error && <p className="error">{ERROR_TEXT[error]}</p>}

            <Button
              type="submit"
              variant="primary"
              className="mt-2 min-h-12 self-stretch"
              disabled={pending}
            >
              {view === 'login' ? t.login : t.register}
            </Button>
          </form>
        )}

        {view === 'resetRequest' && (
          <form className="form" onSubmit={handleResetRequest} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="reset-username">
                {t.username}
              </label>
              <Input
                id="reset-username"
                type="text"
                maxLength={USERNAME_MAX_LENGTH}
                value={resetName}
                autoComplete="username"
                onChange={(event) => {
                  setResetName(event.target.value);
                  setResetError(null);
                  setLinkSent(false);
                }}
              />
            </div>

            {resetError && <p className="error">{resetError}</p>}
            {linkSent && <p className="auth__note">{t.authEmailSent}</p>}

            {linkSent ? (
              <Button
                type="button"
                variant="primary"
                className="mt-2 min-h-12 self-stretch"
                onClick={() => {
                  setNewPassword('');
                  setRepeatPassword('');
                  setNewPasswordError(null);
                  setRepeatError(null);
                  setView('resetConfirm');
                }}
              >
                {t.authContinue}
              </Button>
            ) : (
              <Button type="submit" variant="primary" className="mt-2 min-h-12 self-stretch">
                {t.authSendLink}
              </Button>
            )}

            <Button
              type="button"
              variant="surface"
              className="h-12 w-full px-6 text-[15px] font-semibold"
              onClick={backToLogin}
            >
              {t.authBackToLogin}
            </Button>
          </form>
        )}

        {view === 'resetConfirm' && (
          <form className="form" onSubmit={handleResetConfirm} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="reset-new-password">
                {t.authNewPassword}
              </label>
              <Input
                id="reset-new-password"
                type="password"
                value={newPassword}
                autoComplete="new-password"
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  setNewPasswordError(null);
                  setRepeatError(null);
                }}
              />
              {newPasswordError && <p className="error">{newPasswordError}</p>}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="reset-repeat-password">
                {t.authRepeatPassword}
              </label>
              <Input
                id="reset-repeat-password"
                type="password"
                value={repeatPassword}
                autoComplete="new-password"
                onChange={(event) => {
                  setRepeatPassword(event.target.value);
                  setRepeatError(null);
                }}
              />
              {repeatError && <p className="error">{repeatError}</p>}
            </div>

            <Button
              type="submit"
              variant="primary"
              className="mt-2 min-h-12 self-stretch"
              disabled={pending}
            >
              {t.save}
            </Button>

            <Button
              type="button"
              variant="surface"
              className="h-12 w-full px-6 text-[15px] font-semibold"
              onClick={backToLogin}
            >
              {t.authBackToLogin}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
