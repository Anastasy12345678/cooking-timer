import type { Lang } from './types';

export interface Strings {
  appTitle: string;
  active: string;
  library: string;
  settings: string;
  newTimer: string;
  back: string;
  name: string;
  minutes: string;
  seconds: string;
  save: string;
  pause: string;
  resume: string;
  reset: string;
  close: string;
  done: string;
  play: string;
  delete: string;
  language: string;
  vibration: string;
  nameRequired: string;
  timeRequired: string;
  nameTooLong: string;
  timeTooLong: string;
  finished: string;
  login: string;
  register: string;
  logout: string;
  username: string;
  password: string;
  authNameRequired: string;
  authPasswordRequired: string;
  authUserExists: string;
  authBadCredentials: string;
  authForgotPassword: string;
  authResetTitle: string;
  authSendLink: string;
  authEmailSent: string;
  authContinue: string;
  authUserNotFound: string;
  authNewPassword: string;
  authRepeatPassword: string;
  authPasswordTooShort: string;
  authPasswordsMismatch: string;
  authPasswordChanged: string;
  authBackToLogin: string;
  authUsernameTooLong: string;
  authCryptoUnavailable: string;
  theme: string;
  themeMinimal: string;
  themeFood: string;
  themeDream: string;
  sets: string;
  timers: string;
  add: string;
  whatToAdd: string;
  addTimerOption: string;
  addSetOption: string;
  newSet: string;
  editSet: string;
  edit: string;
  setMinTimers: string;
  noSets: string;
  noSetsHint: string;
  data: string;
  dataHint: string;
  exportData: string;
  exportDone: string;
}

const ru: Strings = {
  appTitle: 'Кухонный таймер',
  active: 'Активные',
  library: 'Библиотека',
  settings: 'Настройки',
  newTimer: 'Новый таймер',
  back: 'Назад',
  name: 'Название',
  minutes: 'Минуты',
  seconds: 'Секунды',
  save: 'Сохранить',
  pause: 'Пауза',
  resume: 'Продолжить',
  reset: 'Сбросить',
  close: 'Закрыть',
  done: 'Готово',
  play: 'Запустить',
  delete: 'Удалить',
  language: 'Язык',
  vibration: 'Вибрация',
  nameRequired: 'Название обязательно',
  timeRequired: 'Время должно быть больше нуля',
  nameTooLong: 'Название — не длиннее 60 символов',
  timeTooLong: 'Время — не больше 24 часов',
  finished: 'готово',
  login: 'Вход',
  register: 'Регистрация',
  logout: 'Выйти',
  username: 'Имя пользователя',
  password: 'Пароль',
  authNameRequired: 'Введите имя пользователя',
  authPasswordRequired: 'Введите пароль',
  authUserExists: 'Пользователь с таким именем уже есть',
  authBadCredentials: 'Неверное имя или пароль',
  authForgotPassword: 'Забыли пароль?',
  authResetTitle: 'Забыли пароль?',
  authSendLink: 'Отправить ссылку',
  authEmailSent: 'Письмо со ссылкой для сброса отправлено (имитация)',
  authContinue: 'Продолжить',
  authUserNotFound: 'Пользователь не найден',
  authNewPassword: 'Новый пароль',
  authRepeatPassword: 'Повторите пароль',
  authPasswordTooShort: 'Пароль должен быть не короче 8 символов',
  authPasswordsMismatch: 'Пароли не совпадают',
  authPasswordChanged: 'Пароль изменён',
  authBackToLogin: 'Назад ко входу',
  authUsernameTooLong: 'Имя пользователя — не длиннее 32 символов',
  authCryptoUnavailable: 'Браузер не может безопасно проверить пароль: нужен https или localhost',
  theme: 'Тема оформления',
  themeMinimal: 'Минимал',
  themeFood: 'Еда',
  themeDream: 'Мечта',
  sets: 'Наборы',
  timers: 'Таймеры',
  add: 'Добавить',
  whatToAdd: 'Что добавить?',
  addTimerOption: 'Таймер',
  addSetOption: 'Набор',
  newSet: 'Новый набор',
  editSet: 'Редактировать набор',
  edit: 'Редактировать',
  setMinTimers: 'Выберите минимум 2 таймера',
  noSets: 'Наборов пока нет',
  noSetsHint: 'Нажмите «+ Добавить», чтобы создать набор',
  data: 'Данные',
  dataHint:
    'Всё хранится только в этом браузере. Экспорт в файл поможет перенести свои таймеры и наборы на другое устройство.',
  exportData: 'Экспорт в файл',
  exportDone: 'Данные сохранены в файл',
};

const en: Strings = {
  appTitle: 'Kitchen Timer',
  active: 'Active',
  library: 'Library',
  settings: 'Settings',
  newTimer: 'New timer',
  back: 'Back',
  name: 'Name',
  minutes: 'Minutes',
  seconds: 'Seconds',
  save: 'Save',
  pause: 'Pause',
  resume: 'Resume',
  reset: 'Reset',
  close: 'Close',
  done: 'Done',
  play: 'Start',
  delete: 'Delete',
  language: 'Language',
  vibration: 'Vibration',
  nameRequired: 'Name is required',
  timeRequired: 'Time must be greater than zero',
  nameTooLong: 'Name must be at most 60 characters',
  timeTooLong: 'Time must be at most 24 hours',
  finished: 'done',
  login: 'Sign in',
  register: 'Sign up',
  logout: 'Log out',
  username: 'Username',
  password: 'Password',
  authNameRequired: 'Enter a username',
  authPasswordRequired: 'Enter a password',
  authUserExists: 'This username is already taken',
  authBadCredentials: 'Wrong username or password',
  authForgotPassword: 'Forgot password?',
  authResetTitle: 'Forgot password?',
  authSendLink: 'Send link',
  authEmailSent: 'A reset link email has been sent (simulated)',
  authContinue: 'Continue',
  authUserNotFound: 'User not found',
  authNewPassword: 'New password',
  authRepeatPassword: 'Repeat password',
  authPasswordTooShort: 'Password must be at least 8 characters',
  authPasswordsMismatch: 'Passwords do not match',
  authPasswordChanged: 'Password changed',
  authBackToLogin: 'Back to sign in',
  authUsernameTooLong: 'Username must be at most 32 characters',
  authCryptoUnavailable: 'This browser cannot check the password securely: https or localhost required',
  theme: 'Theme',
  themeMinimal: 'Minimal',
  themeFood: 'Food',
  themeDream: 'Dream',
  sets: 'Sets',
  timers: 'Timers',
  add: 'Add',
  whatToAdd: 'What to add?',
  addTimerOption: 'Timer',
  addSetOption: 'Set',
  newSet: 'New set',
  editSet: 'Edit set',
  edit: 'Edit',
  setMinTimers: 'Select at least 2 timers',
  noSets: 'No sets yet',
  noSetsHint: 'Tap "+ Add" to create a set',
  data: 'Data',
  dataHint:
    'Everything is stored in this browser only. Exporting to a file helps move your timers and sets to another device.',
  exportData: 'Export to file',
  exportDone: 'Data saved to file',
};

export const STRINGS: Record<Lang, Strings> = { ru, en };

export const LANGUAGE_OPTIONS: { value: Lang; label: string }[] = [
  { value: 'ru', label: 'Русский' },
  { value: 'en', label: 'English' },
];
