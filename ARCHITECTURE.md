# ARCHITECTURE: данные «Кухонного таймера»

> Документ описывает **фактическую** работу с данными в v1: где они лежат, в каком формате, когда читаются и пишутся.
> Источники истины (в порядке приоритета): код `src/types.ts`, `src/storage.ts`, `src/auth.ts`, `src/presets.ts`, `src/context/TimerContext.tsx`, `src/context/AuthContext.tsx`.
> Требования — `PRD.md` (§6, §12), оформление — `DESIGN.md`.

## (а) Где хранятся данные

**Только `localStorage` браузера.** Сервера, внешней БД, бэкенд-API, IndexedDB и cookie с состоянием в проекте нет.

| Слой | Наличие в коде |
|---|---|
| `localStorage` браузера | да — единственное хранилище (`src/storage.ts`, `src/auth.ts`) |
| Сервер / REST / GraphQL | нет |
| Внешняя БД (Postgres, SQLite и т. п.) | нет |
| IndexedDB / cookie | нет |
| Cache API (service worker) | да, но **только файлы приложения**: HTML, JS/CSS сборки, манифест, иконки (`scripts/sw.template.js`, §и). Пользовательских данных там нет — они остаются в `localStorage` |
| Файлы на диске (экспорт/импорт) | да, но только по инициативе пользователя: скачивание JSON-бэкапа (Blob + `<a download>`) и выбор файла в окне настроек. Файл никуда не отправляется; серверного хранилища по-прежнему нет (§з) |

Следствия, зашитые в код:

- всё состояние приложения при старте читается один раз функцией `loadState(userId)` (`src/storage.ts`) и далее живёт в памяти React (`useReducer` в `TimerProvider`);
- любое изменение состояния сразу же записывается обратно в `localStorage` эффектами в `TimerProvider`;
- «авторизация» — это тоже запись в `localStorage` (`users`, `session`), без сети;
- запись обёрнута в `try/catch`: если хранилище недоступно (приватный режим, переполнение квоты), приложение продолжает работать в памяти, но данные после перезагрузки теряются.

Префикс `<userId>` в ключах данных — это `User.id` из ключа `users` (UUID, `crypto.randomUUID()`), а не имя пользователя.

## (б) Таблица ключей `localStorage`

| Ключ | Что хранится | Формат | Когда читается | Когда пишется |
|---|---|---|---|---|
| `users` | Все зарегистрированные пользователи | `User[]` (JSON-массив) | Перед любой операцией входа/регистрации/сброса: `loadSession`, `registerUser`, `loginUser`, `userExists`, `resetPassword` (`src/auth.ts`); один раз при старте — из `loadSession` в `AuthProvider` | `registerUser` — дописывает нового пользователя (соль + хеш PBKDF2); `resetPassword` — перезаписывает соль и хеш записи; `loginUser` — один раз заменяет старый открытый пароль на хеш (миграция). Никогда не удаляется приложением |
| `session` | Текущий вошедший пользователь | `{ "userId": string }` | Один раз при старте приложения: `AuthProvider` → `loadSession()` (значение проверяется по `users`: если такого `id` больше нет — сеанс считается отсутствующим) | `registerUser` и `loginUser` — через `saveSession`; удаляется `clearSession` по кнопке «Выйти». До первого входа ключа нет |
| `customTimers.<userId>` | Свои таймеры пользователя | `CustomTimer[]` | При монтировании `TimerProvider` (`loadState`); если своего ключа нет — один раз из старых ключей (см. миграцию) | Эффект `saveCustomTimers` после каждого изменения `state.customTimers` (`ADD_CUSTOM`, `DELETE_CUSTOM`) |
| `activeTimers.<userId>` | Запущенные/приостановленные/завершённые таймеры | `ActiveTimer[]` | При монтировании `TimerProvider` (`loadState` → `parseActiveTimers`); при этом просроченные таймеры помечаются `done` | Эффект `saveActiveTimers` после каждого изменения `state.activeTimers` (старт, пауза, продолжение, сброс/закрытие, финиш, запуск набора) |
| `settings.<userId>` | Язык, вибрация, разрешение уведомлений, тема | объект `Settings` | При монтировании `TimerProvider` (`loadState` → `parseSettings` с подстановкой значений по умолчанию) | Эффект `saveSettings` после каждого изменения `state.settings` (язык, вибрация, тема, обновление `notificationPermission`) |
| `sets.<userId>` | Наборы таймеров пользователя | `TimerSet[]` | При монтировании `TimerProvider` (`loadTimerSets`); **если ключа нет** — он один раз создаётся из `DEFAULT_TIMER_SETS` (`src/presets.ts`) и сразу записывается | Эффект `saveTimerSets` после создания/правки/удаления набора; и сразу при первичном заполнении. Пустой массив `[]` — существующий ключ, повторной заливки нет |

**Старые ключи и миграция** (`LEGACY_KEYS` в `src/storage.ts`):

| Новый ключ | Старые ключи (в порядке проверки) |
|---|---|
| `customTimers.<userId>` | `customTimers`, `kitchenTimer.customTimers` |
| `activeTimers.<userId>` | `activeTimers`, `kitchenTimer.activeTimers` |
| `settings.<userId>` | `settings`, `kitchenTimer.settings` |
| `sets.<userId>` | — (старых ключей не было; вместо миграции — первичное заполнение из `DEFAULT_TIMER_SETS`) |

Как работает `readWithMigration`: если персонального ключа ещё нет, ищется первый непустой старый ключ; его значение записывается в новый ключ, а старый ключ удаляется (однократный перенос, без потери данных). Данные попадают к **первому вошедшему** пользователю — именно он первым открывает приложение после обновления.

**Не хранятся вовсе:** 10 пресетов (`PRESETS` в `src/presets.ts`, включая `nameEn`), встроенные наборы `TIMER_SETS`/`DEFAULT_TIMER_SETS`, список тем (`THEMES` в `src/themes.ts`), тексты интерфейса (`src/i18n.ts`), эмодзи блюд (`src/emoji.ts`) — всё это константы в коде.

## (в) Структуры данных

Типы — `src/types.ts`. Ниже по одному примеру JSON ровно в том виде, в котором значение лежит в `localStorage`.

### User (`users`)

```ts
export interface User {
  id: string;               // crypto.randomUUID()
  username: string;         // как ввёл пользователь (trim), сравнение — без учёта регистра, до 32 символов
  passwordVersion: number;  // версия схемы хранения пароля (сейчас 1)
  passwordSalt: string;     // соль PBKDF2, 16 случайных байт, base64
  passwordHash: string;     // хеш PBKDF2-HMAC-SHA-256, 210000 итераций, 32 байта, base64
  passwordIterations: number; // число итераций, с которым посчитан хеш
  legacyPassword?: string;  // только у старых записей: открытый пароль, удаляется при первом входе
}
```

```json
[
  {
    "id": "6f1c2a9e-6f3c-4a5e-9d0b-2b7c1f0e4a11",
    "username": "Аня",
    "passwordVersion": 1,
    "passwordSalt": "0m3Q8r5d7Xb1yK4tZpWq9A==",
    "passwordHash": "9kQ2mV7sT4nR1xJ6bF3pL8dC0yH5wZ7aG2eN4rM6tQk=",
    "passwordIterations": 210000
  }
]
```

Пароль не хранится и в примере его нет: соль и хеш намеренно вымышленные. Схема — `src/password.ts`
(PBKDF2-HMAC-SHA-256 через `crypto.subtle`, соль 16 байт на пользователя, не меньше 210 000 итераций,
сравнение без раннего выхода). Открытый пароль нигде не сохраняется: ни в `users`, ни в `session`, ни в логах.

**Миграция старых записей.** Если у записи нет `passwordHash`, но есть старое поле `password` (пароль
открытым текстом из прошлых версий), при чтении оно попадает в `legacyPassword`. При первом успешном входе
пароль сверяется с `legacyPassword`, сразу пересчитывается в хеш, записывается поверх записи, а открытый
пароль из `localStorage` удаляется. До первого входа старая запись остаётся как была — иначе пользователь
потерял бы доступ.

### Session (`session`)

```ts
{ userId: string }
```

```json
{ "userId": "6f1c2a9e-6f3c-4a5e-9d0b-2b7c1f0e4a11" }
```

Сеанс — просто ссылка на `User.id`: ни срока жизни, ни подписи, ни токена нет. При старте `loadSession()` дополнительно проверяет, что такой пользователь ещё есть в `users`.

### Пресеты (в коде, `src/presets.ts`)

```ts
export interface Preset {
  id: string;
  name: string;       // русское название
  nameEn: string;     // английское название
  durationSec: number;
}
```

```json
[
  { "id": "eggs-hard", "name": "Яйца вкрутую", "nameEn": "Hard-boiled eggs", "durationSec": 600 },
  { "id": "chicken", "name": "Курица", "nameEn": "Chicken", "durationSec": 2100 }
]
```

Полный список из 10 пресетов: `eggs-hard`, `eggs-soft`, `spaghetti`, `rice`, `buckwheat`, `potato-boiled`, `potato-fried`, `fish-oven`, `chicken`, `beet`. В `localStorage` пресеты не попадают — в наборах хранятся только их `id`.

Встроенные наборы (`TIMER_SETS`, из них строится `DEFAULT_TIMER_SETS`):

```json
[
  { "id": "dinner", "name": "Ужин", "timerIds": ["chicken", "potato-boiled", "rice"] },
  { "id": "fish-dinner", "name": "Рыбный ужин", "timerIds": ["fish-oven", "potato-boiled", "beet"] }
]
```

### CustomTimer (`customTimers.<userId>`)

```ts
export interface CustomTimer {
  id: string;
  name: string;
  durationSec: number; // > 0
}
```

```json
[{ "id": "b41d0f8c-2f2a-4b57-8d64-90a0c1e2f333", "name": "Паста", "durationSec": 540 }]
```

### ActiveTimer (`activeTimers.<userId>`)

```ts
export type TimerStatus = 'running' | 'paused' | 'done';

export interface ActiveTimer {
  id: string;
  name: string;
  durationSec: number;
  endTime: number;      // абсолютный момент окончания, мс с эпохи (Date.now() + durationSec * 1000)
  pausedAt?: number;    // только у paused: когда поставили на паузу
  remainingMs?: number; // только у paused/done: сколько осталось на момент паузы
  status: TimerStatus;
  isCustom?: boolean;
}
```

```json
[
  {
    "id": "0c5f7f1e-93b4-4a1f-9a0e-6d2f5c8b7a12",
    "name": "Курица",
    "durationSec": 2100,
    "endTime": 1730000000000,
    "status": "running",
    "isCustom": false
  },
  {
    "id": "7a1d2c3b-4e5f-4061-8273-9a0b1c2d3e4f",
    "name": "Паста",
    "durationSec": 540,
    "endTime": 1730000100000,
    "pausedAt": 1729999800000,
    "remainingMs": 300000,
    "status": "paused",
    "isCustom": true
  }
]
```

Состояния и что лежит в полях:

| `status` | `endTime` | `pausedAt` | `remainingMs` | Поведение отсчёта |
|---|---|---|---|---|
| `running` | актуальный момент окончания | нет | нет | `remaining = max(0, endTime − now)`; при `remaining <= 0` → `done` |
| `paused` | остаётся прежним (не используется) | момент паузы | остаток на момент паузы | `remaining = remainingMs`; тика нет |
| `done` | остаётся прежним | нет | `0` | показывается «Готово», отсчёт 0 |

Переходы (редьюсер в `src/context/TimerContext.tsx`):

- старт (`ADD_ACTIVE`, `ADD_ACTIVE_MANY`) → `running`, `endTime = now + durationSec * 1000`;
- пауза (`PAUSE`) → `paused`, `pausedAt = now`, `remainingMs = endTime − now`; если остаток уже `<= 0` — сразу `done` с `remainingMs: 0`;
- продолжение (`RESUME`) → `running`, `endTime = now + remainingMs`, `pausedAt`/`remainingMs` сбрасываются;
- финиш (`FINISH`) → `done`, `remainingMs: 0` (срабатывает один раз, звук/вибрация/уведомление — по `settings`);
- «Сбросить» и «Закрыть» (`REMOVE_ACTIVE`) → запись удаляется из массива.

### TimerSet (`sets.<userId>`)

```ts
export interface TimerSet {
  id: string;
  name: string;        // один текст, до 60 символов, не переводится
  timerIds: string[];  // id пресетов и/или id своих таймеров, минимум 2 при сохранении
}
```

```json
[
  { "id": "dinner", "name": "Ужин", "timerIds": ["chicken", "potato-boiled", "rice"] },
  { "id": "c29a3d1f-77b5-4b2e-8f30-1c2e3a4b5d6e", "name": "Завтрак", "timerIds": ["eggs-soft", "spaghetti"] }
]
```

`timerIds` разрешаются в реальные таймеры функцией `resolveSetTimers(set, customTimers, lang)` (`src/presets.ts`): сначала ищется пресет по `id`, затем свой таймер по `id`; не найденные (удалённые из библиотеки) пропускаются. Набор с менее чем двумя разрешёнными таймерами не отображается, но остаётся в `sets.<userId>`.

### Settings (`settings.<userId>`)

```ts
export type Lang = 'ru' | 'en';
export type Theme = 'minimal' | 'food' | 'dream';
export type PermissionState = 'granted' | 'denied' | 'default';

export interface Settings {
  lang: Lang;
  vibration: boolean;
  notificationPermission: PermissionState;
  theme: Theme;
}
```

```json
{ "lang": "ru", "vibration": true, "notificationPermission": "default", "theme": "minimal" }
```

Значения по умолчанию (когда ключа нет или поле испорчено): `lang: 'ru'`, `vibration: true`, `notificationPermission: 'default'`, `theme: 'minimal'`.

### Сводный тип состояния (`AppState`)

```ts
export interface AppState {
  customTimers: CustomTimer[];
  activeTimers: ActiveTimer[];
  timerSets: TimerSet[];
  settings: Settings;
}
```

Провайдер принимает `userId`, поэтому ключи всегда персональные, а при смене пользователя `TimerProvider` перемонтируется (`key={user.id}` в `src/App.tsx`) и состояние перечитывается с нуля.

## (г) Связи между сущностями

```mermaid
erDiagram
  USER ||--o| SESSION : "session.userId"
  USER ||--o{ CUSTOM_TIMER : "customTimers.<userId>"
  USER ||--o{ ACTIVE_TIMER : "activeTimers.<userId>"
  USER ||--o{ TIMER_SET : "sets.<userId>"
  USER ||--|| SETTINGS : "settings.<userId>"
  TIMER_SET }o--o{ PRESET : "timerIds"
  TIMER_SET }o--o{ CUSTOM_TIMER : "timerIds"
  PRESET ||--o{ ACTIVE_TIMER : "запуск (копия name/durationSec)"
  CUSTOM_TIMER ||--o{ ACTIVE_TIMER : "запуск (копия name/durationSec)"
```

Текстом (то же самое, если Mermaid не рендерится):

- `users[].id` ← `session.userId` (один текущий сеанс);
- `users[].id` = суффикс `<userId>` во всех четырёх ключах данных — это и есть «привязка к пользователю»;
- `sets.<userId>.timerIds[]` → `PRESETS[].id` (`src/presets.ts`) **или** `customTimers.<userId>[].id`;
- `activeTimers.<userId>` — **не ссылка**, а копия: при запуске в `ActiveTimer` копируются `name`, `durationSec` и добавляется новый `id`. Поэтому запуск набора/пресета не ломается при последующем удалении своего таймера или правке набора, а один и тот же таймер может идти в нескольких экземплярах;
- `settings.<userId>` ни на что не ссылается и ни от чего не зависит, кроме своего `userId`.

## (д) Как данные переживают перезагрузку

1. **Хранится момент окончания, а не остаток.** В `activeTimers` лежит `endTime` (мс с эпохи). При каждом рендере остаток пересчитывается как `endTime − Date.now()`, а `Date.now()` обновляется таймером каждые 250 мс. Поэтому F5, сворачивание вкладки, сон ноутбука и смена часового пояса не «съедают» и не добавляют время: после перезагрузки таймер показывает тот же момент окончания.
2. **Старт и синхронизация «сейчас».** Перед запуском/паузой/продолжением вызывается `setNow(Date.now())`, так что карточка сразу показывает полное время, без секундного «перескока».
3. **Просроченные таймеры при чтении.** `parseActiveTimers(value, now)`: таймер со `status: 'running'` и `endTime <= now` превращается в `{ status: 'done', remainingMs: 0 }` — при следующем открытии видна карточка «Готово» с кнопкой «Закрыть». Звук/вибрация/уведомление в этот момент **не** воспроизводятся (момент был пропущен).
4. **Восстановление паузы.** `paused` без `remainingMs` (старые/битые данные) получает `remainingMs = max(0, endTime − (pausedAt ?? now))`.
5. **Значения по умолчанию.** Если ключа нет или JSON не разбирается — используются: `[]` для `customTimers`/`activeTimers`, `DEFAULT_SETTINGS` для `settings`, встроенные «Ужин» и «Рыбный ужин» для `sets` (создаются и сразу сохраняются). Невалидные элементы массивов отбрасываются, а не роняют загрузку:
   - `customTimers`: нужны `id` (string), `name` (string) и `durationSec` — конечное число 1…86 459; имя обрезается по trim и до 60 символов;
   - `activeTimers`: нужны `id`/`name`, `durationSec` (конечное число 1…86 459), `endTime` (конечное число ≥ 0) и допустимый `status`; `pausedAt`/`remainingMs`, если есть, тоже проверяются как конечные числа;
   - `settings`: каждое поле проверяется отдельно, неправильное заменяется значением по умолчанию;
   - `sets`: нужны `id`/`name` (string) и `timerIds` — массив строк; лишние элементы отбрасываются;
   - все числовые поля проверяются через `Number.isFinite`: `NaN`, `Infinity`, отрицательные значения не попадают в состояние;
   - каждый список ограничен 500 записями (`MAX_STORED_ITEMS`), имя — 60 символами (`NAME_MAX_LENGTH`); ограничения — `src/limits.ts`.
6. **Миграция старых ключей.** При первом открытии после обновления данные из `customTimers` / `activeTimers` / `settings` и их `kitchenTimer.*`-двойников переносятся в ключи первого вошедшего пользователя, старые ключи удаляются (см. раздел (б)).
7. **Сеанс.** `session` в `localStorage` означает, что после F5 приложение открывается сразу на своих данных, без повторного ввода пароля.
8. **Настройки и тема.** `settings.<userId>` читается при монтировании провайдера, тема применяется атрибутом `data-theme` на `<html>`; до входа принудительно ставится `minimal` (`AuthScreen`).
9. **Запись.** Сохранение идёт эффектами сразу после изменения состояния (`useEffect` → `save*`), отдельной кнопки «Сохранить» нет. Единственное исключение — первичное заполнение `sets.<userId>`, которое происходит внутри чтения.
10. **Разделение пользователей при смене.** Ключи разных `userId` не пересекаются; при «Выйти» → вход другим пользователем `TimerProvider` перемонтируется по `key`, читая только его ключи. Данные предыдущего пользователя при этом не удаляются.

## (е) Ограничения

1. **Пароли хешируются, но остаются в браузере.** В `users` лежат соль, хеш PBKDF2-SHA-256 (210 000 итераций) и версия схемы — открытого пароля там нет (`src/password.ts`). Но `localStorage` читается любым скриптом на этом домене: хеш с солью снижает ущерб от прямого чтения пароля, однако не защищает от офлайн-перебора по украденному хешу. Сервера, `httpOnly`-cookie и rate limiting нет — поэтому это по-прежнему прототип, а не продакшен. Подробнее — [SECURITY-AUDIT.md](./SECURITY-AUDIT.md).
2. **«Забыли пароль?» — не восстановление доступа:** письмо не отправляется, личность не проверяется, новый пароль просто перезаписывается (уже хешем) по имени пользователя.
3. **Сеанс подменяем:** `session` — обычная запись `{ userId }` в `localStorage`; её можно изменить вручную и «войти» под другим пользователем без пароля. Изоляция данных сделана префиксом ключа, а не правами доступа.
4. **Данные живут в одном браузере и одном профиле.** Другой браузер, другое устройство, режим инкогнито (после закрытия) и другой профиль ОС — это разные хранилища: там будет пусто.
5. **Лимит `localStorage` около 5 МБ на origin** (зависит от браузера). При переполнении `setItem` бросает исключение, оно гасится `try/catch` — приложение продолжает работать в памяти, но изменения перестают сохраняться. Для текущих объёмов (десятки таймеров и наборов) лимит неактуален.
6. **Нет автоматической синхронизации.** Облака и синхронизации между устройствами нет; перенос данных — вручную через JSON-файл: «Экспорт в файл» и «Импорт из файла» в окне настроек (формат и правила проверки — §з). Файл бэкапа не шифруется и содержит только свои таймеры, наборы и настройки (без учётных записей).
7. **Очистка данных браузера удаляет всё сразу:** «Очистить данные сайтов», «Удалить cookie и данные сайтов», очистка кэша профиля или переустановка браузера стирают `users`, `session` и все `*.<userId>`.
8. **Ключи привязаны к origin.** Смена адреса/порта dev-сервера (например, `localhost:5173` → `127.0.0.1:5173`) — это другой origin, и данные там другие.
9. **Запись не атомарна и не транзакционна**, несколько вкладок не синхронизируются: событие `storage` не слушается, поэтому две открытые вкладки перезаписывают `activeTimers.<userId>` друг друга (побеждает последняя запись).
10. **Валидация только на клиенте:** любой может отредактировать JSON в `localStorage`; некорректные записи отбрасываются при чтении, но доверять данным нельзя.

## (ж) Что понадобится для реальной авторизации и базы данных

**Сервер и хранилище**

- Бэкенд-API (REST или GraphQL) как единственный источник истины; `localStorage` — только кэш/офлайн-слой.
- СУБД (например, PostgreSQL) и схема: `users`, `sessions`/refresh-токены, `custom_timers`, `active_timers`, `sets`, `set_items` (`set_id` → `timer_id` + тип), `settings` — все таблицы с `user_id` (FK, индекс) и `created_at`/`updated_at`.
- Миграции схемы, начиная с переноса текущих ключей `*.<userId>` (однократный «импорт» существующих данных при первом входе).

**Авторизация**

- Хеширование паролей на сервере (Argon2id или bcrypt с солью), проверка только по хешу, политика минимальной длины/сложности.
- Транспорт — HTTPS; сеанс — httpOnly + Secure + SameSite cookie (или короткоживущий access-токен + refresh-токен), а не `userId` в `localStorage`.
- Регистрация/вход/выход через API с серверной валидацией, ограничение попыток входа (rate limiting), защита от перебора и таймаут сеанса.
- Настоящее восстановление пароля: одноразовый токен с TTL и подписью, письмо через почтовый сервис, подтверждение по ссылке, инвалидация старых сеансов.
- Защита CSRF/CORS, CSP и другие заголовки безопасности; на клиенте — никогда не хранить пароль.

**Данные и синхронизация**

- Серверная валидация всех структур (`ActiveTimer`, `TimerSet`, `Settings`), те же правила, что сейчас в `parse*` в `src/storage.ts`.
- Синхронизация между устройствами: версионирование/`updated_at`, разрешение конфликтов (last-write-wins по полю или CRDT для активных таймеров), стратегия для `endTime` (абсолютный момент времени не зависит от устройства — его и надо синхронизировать).
- Офлайн-режим: очередь мутаций, повторная отправка при появлении сети, оптимистичные обновления.
- Пользовательские данные: удаление аккаунта и экспорт/импорт JSON, шифрование резервных копий, разграничение доступа (`user_id` = владелец, проверка на сервере, а не префиксом ключа).
- Наблюдаемость и эксплуатация: логи, метрики, бэкапы БД и проверка восстановления.

## (з) Экспорт и импорт файла (JSON)

Код: `src/backup.ts` (сборка файла, разбор и план импорта), `src/components/SettingsDialog.tsx` (блок «Данные» в окне настроек), `src/context/TimerContext.tsx` (`importData` → действие `SET_DATA`). Лимиты — `src/limits.ts` (`IMPORT_FILE_MAX_BYTES`), тексты — `src/i18n.ts`. Поведение — `PRD.md` §4 п.14.

### Формат файла

Имя файла: `kitchen-timer-backup-ГГГГ-ММ-ДД.json` (локальная дата на момент экспорта). Содержимое — `BackupFile`:

```ts
export interface BackupFile {
  app: string;        // всегда "kitchen-timer"
  version: number;    // версия формата файла, сейчас 1
  exportedAt: string; // ISO-дата экспорта: new Date().toISOString()
  data: {
    customTimers: CustomTimer[]; // [{ id, name, durationSec }]
    sets: TimerSet[];            // [{ id, name, timerIds }]
    settings: { lang: Lang; vibration: boolean; theme: Theme };
  };
}
```

```json
{
  "app": "kitchen-timer",
  "version": 1,
  "exportedAt": "2025-03-04T10:20:30.000Z",
  "data": {
    "customTimers": [{ "id": "b41d0f8c-2f2a-4b57-8d64-90a0c1e2f333", "name": "Паста", "durationSec": 540 }],
    "sets": [{ "id": "c29a3d1f-77b5-4b2e-8f30-1c2e3a4b5d6e", "name": "Завтрак", "timerIds": ["eggs-soft", "b41d0f8c-2f2a-4b57-8d64-90a0c1e2f333"] }],
    "settings": { "lang": "ru", "vibration": true, "theme": "minimal" }
  }
}
```

**В файл не попадает никогда:** запись пользователя (`users`), пароль, соль, хеш и число итераций, сеанс (`session`), `userId`, имя пользователя, активные таймеры (`activeTimers.<userId>`), разрешение на уведомления (`notificationPermission`). В `settings` файла лежат только `lang`, `vibration`, `theme`.

### Правила проверки при импорте

| Шаг | Правило | Ошибка в окне настроек |
|---|---|---|
| Размер | не больше `IMPORT_FILE_MAX_BYTES` = 1 МБ; проверяется до чтения файла | «Файл больше 1 МБ — выберите файл поменьше» |
| Чтение | `file.text()`, при его отсутствии — `FileReader`; исключение ловится | «Не удалось прочитать файл — попробуйте выбрать его ещё раз» |
| JSON | `JSON.parse` в `try/catch`, дальше принимается только объект | «Не получилось прочитать файл: это не JSON» |
| Метка | `app === "kitchen-timer"` | «Это не файл «Кухонного таймера» — импорт отменён» |
| Версия | `version === 1` | «Файл создан другой версией приложения — импорт отменён» |
| Структура | `data` — объект, `customTimers` и `sets` — массивы, `settings` — объект | «В файле нет ожидаемых данных — импорт отменён» |
| Таймеры | та же очистка, что в `parseCustomTimers`: `id` — строка, имя — trim и до 60 символов (пустое не принимается), `durationSec` — конечное число 1…86 459; не больше 500 записей | «В файле есть повреждённые записи — импорт отменён, ваши данные не изменились» |
| Наборы | та же очистка, что в `parseTimerSets`: `id`/`name` — строки, `timerIds` — массив строк; ссылки, которых нет ни среди пресетов, ни среди таймеров файла, отбрасываются | та же ошибка |
| Настройки | каждое поле проверяется, как в `parseSettings`: `lang` только `ru`/`en`, `theme` только `minimal`/`food`/`dream`, `vibration` — boolean; иначе значение по умолчанию | ошибки нет, поле заменяется |
| Пустой файл | нет ни таймеров, ни наборов | «В файле нет ни таймеров, ни наборов — импортировать нечего» |
| `id` | при импорте **всегда** генерируются заново (`crypto.randomUUID`), `timerIds` наборов пересчитываются на новые `id`; `id` пресетов остаются как есть | — |
| Prototype pollution | новые объекты собираются только из известных полей (`{ id, name, durationSec }`, `{ id, name, timerIds }`, `{ lang, vibration, theme, notificationPermission }`), spread чужого объекта не используется; ключи `__proto__` из файла никуда не попадают | — |
| Подтверждение | перед записью — «В файле найдено: N таймеров, M наборов» и кнопки «Объединить» / «Заменить мои данные» / «Отмена» | — |

Файл с хотя бы одной повреждённой записью отклоняется целиком: частично «подпорченный» импорт не должен молча менять данные пользователя.

### Режимы записи

| Режим | `customTimers.<userId>` | `sets.<userId>` | `settings.<userId>` | `activeTimers.<userId>` |
|---|---|---|---|---|
| «Объединить» | к существующим добавляются новые; таймер с тем же названием и временем (`name.trim().toLowerCase()` + `durationSec`) пропускается, а наборы из файла ссылаются на уже существующий таймер | добавляются только наборы с новыми названиями (сравнение без учёта регистра) | не меняются | не меняются |
| «Заменить мои данные» | заменяются целиком содержимым файла (с новыми `id`) | заменяются целиком | `lang`, `vibration`, `theme` из файла; `notificationPermission` остаётся тем, что выдал браузер | не меняются |

`users` и `session` импорт не трогает: пишутся только три ключа данных текущего пользователя через тот же `useReducer`, что и обычные правки (эффекты `saveCustomTimers` / `saveTimerSets` / `saveSettings`), поэтому ключи других `userId` не меняются. После записи интерфейс обновляется сразу — перезагрузка не нужна. Экспорт и импорт не создают ни сетевых запросов, ни новых ключей `localStorage`.

## (и) PWA: манифест, service worker и что попадает в кэш

Приложение устанавливается как отдельное окно (PWA) и открывается без сети. Данные при этом **не переезжают**: пользовательские записи по-прежнему только в `localStorage` (§б), в кэш попадают исключительно файлы приложения.

### Файлы

| Файл | Роль |
|---|---|
| `public/manifest.webmanifest` | манифест: `name` «Кухонный таймер», `short_name` «Таймер», `lang: ru`, `display: standalone`, `background_color`/`theme_color` = `#000000`, иконки 192/512 (`any` и `maskable`) |
| `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png` | иконки; рисуются `scripts/generate-icons.mjs` (`npm run icons`) на встроенном `node:zlib`, без зависимостей и внешних сервисов |
| `scripts/sw.template.js` | исходник service worker с плейсхолдером `__BUILD_VERSION__` |
| `dist/sw.js` | собранный worker: плагин `kitchen-timer:service-worker` (`vite.config.mjs`) подставляет версию сборки — sha256 от `base` и имён собранных файлов (в именах уже есть хеши содержимого) |
| `src/main.tsx` | регистрация worker-а: только при `import.meta.env.PROD`, адрес `${BASE_URL}sw.js`, `scope` = `BASE_URL` |

Пути внутри манифеста (`start_url`, `scope`, `icons/*`) относительные, поэтому манифест одинаково работает и в корне, и в подкаталоге `/cooking-timer/`. В `index.html` ссылки на манифест и иконку начинаются с `/` — Vite переписывает их под `base`.

### Что кэшируется

Кэш называется `kitchen-timer-<версия сборки>`; префикс `kitchen-timer-` отличает свои кэши от чужих.

| Когда | Что | Как |
|---|---|---|
| `install` | оболочка: `/cooking-timer/`, `index.html`, `manifest.webmanifest`, четыре иконки | скачиваются по списку (`cache.add` с `cache: 'reload'`), ошибка одного файла не ломает установку |
| `install` | собранные ресурсы с хешем в имени: `assets/index-<хеш>.js`, `assets/index-<хеш>.css` | список берётся из уже закэшированного `index.html` (регулярка по `src`/`href`) — имена заранее неизвестны |
| навигация (`request.mode === 'navigate'`) | `index.html` | **network-first**: свежая копия из сети кладётся в кэш под адрес каталога; при отсутствии сети отдаётся копия из кэша (сначала точный адрес, затем `/` и `index.html`) |
| остальные GET своего домена | любой ресурс приложения (JS, CSS, иконки, манифест) | **cache-first**: сначала кэш, при промахе — сеть с докладыванием ответа в кэш |
| `activate` | — | все кэши с префиксом `kitchen-timer-`, кроме текущего, удаляются; `clients.claim()` отдаёт worker-у уже открытые страницы |

Чего в кэше нет и почему:

- **пользовательских данных** — таймеры, наборы, настройки, `users`/`session` живут в `localStorage`, в запросы они не превращаются (см. `SECURITY-AUDIT.md`);
- **запросов не-GET** и запросов с заголовком `Range` — они не кэшируются;
- **чужих доменов** — таких запросов в приложении нет, а `fetch`-обработчик их пропускает без вмешательства;
- **самого `sw.js`** — обновлением worker-а управляет браузер.

### Обновление версии

1. Новая сборка меняет имена файлов → меняется версия в `dist/sw.js` → браузер видит другой скрипт worker-а и ставит новый.
2. Новый worker кэширует свою оболочку в новый кэш `kitchen-timer-<новая версия>` и вызывает `skipWaiting()` — активации не нужно ждать закрытия вкладок.
3. На `activate` старые кэши удаляются, `clients.claim()` берёт открытые страницы под контроль.
4. Страница **не перезагружается** (никакого `location.reload()` по `controllerchange`), поэтому зацикливания перезагрузок нет: уже открытая вкладка работает на загруженном коде, а новая версия применяется при следующем запуске приложения.

### Ограничения

- Нужен хотя бы один заход онлайн: и установка, и первое наполнение кэша происходят из сети.
- Браузер проверяет `sw.js` не мгновенно (влияет HTTP-кэш; на GitHub Pages — до нескольких минут), поэтому обновление может подхватиться не с первого запуска.
- Кэш и `localStorage` привязаны к браузеру и профилю; очистка данных сайта удаляет и то, и другое.
- Service worker не работает в незащищённом контексте: нужен HTTPS (GitHub Pages) или `localhost` / `127.0.0.1`.

## Карта кода по данным

| Файл | Роль в хранении |
|---|---|
| `src/types.ts` | типы `User`, `Session`-подобная структура (`userId`), `CustomTimer`, `ActiveTimer`, `TimerSet`, `Settings`, `AppState` |
| `src/auth.ts` | ключи `users` / `session`: `loadSession`, `registerUser`, `loginUser`, `userExists`, `resetPassword`, `clearSession`, миграция старых открытых паролей |
| `src/password.ts` | PBKDF2-HMAC-SHA-256 через `crypto.subtle`: `createPasswordRecord`, `verifyPassword`, соль 16 байт, 210 000 итераций |
| `src/limits.ts` | общие ограничения ввода: длины имён, диапазон времени таймера, минимум пароля, лимит записей из хранилища |
| `src/storage.ts` | ключи `customTimers.<userId>` / `activeTimers.<userId>` / `settings.<userId>` / `sets.<userId>`, чтение с миграцией, `parse*`-валидация, `save*` |
| `src/backup.ts` | JSON-бэкап данных пользователя: `buildBackup` / `backupFileName` / `serializeBackup`, разбор и очистка импортируемого файла `parseBackupFile`, план импорта `buildImportPlan` («Объединить» / «Заменить»), новые `id` |
| `src/presets.ts` | константы пресетов и встроенных наборов, `resolveSetTimers`, `setLongestDurationSec` |
| `src/context/TimerContext.tsx` | `useReducer` над `AppState`, `loadState(userId)`, четыре эффекта записи, завершение таймеров |
| `src/context/AuthContext.tsx` | `user` в памяти из `loadSession()`, `signIn`/`signUp`/`signOut` |
| `src/App.tsx` | `TimerProvider key={user.id}` — перечитывание данных при смене пользователя |
| `src/main.tsx` | точка входа; здесь же регистрация service worker (только production, адрес от `BASE_URL`) |
| `public/manifest.webmanifest`, `public/icons/*` | манифест и иконки PWA (файлы приложения, не данные) |
| `scripts/sw.template.js`, `scripts/generate-icons.mjs` | исходник service worker и генератор иконок; в кэш попадают только файлы приложения (§и) |

*Документ описывает фактическую реализацию v1. При изменении ключей, форматов или логики чтения/записи его нужно обновлять вместе с кодом.*
