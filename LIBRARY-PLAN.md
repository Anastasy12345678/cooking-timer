# LIBRARY-PLAN — подключение shadcn/ui

## 1. Проверка доступности (выполнено до правок)

| Что проверялось | Результат |
|---|---|
| npm-реестр | доступен: `shadcn@4.23.0`, `tailwindcss@4.3.5`, `class-variance-authority@0.7.1`, `lucide-react@1.72.0`, `@radix-ui/react-switch@1.4.1` |
| Реестр компонентов shadcn | доступен: `https://ui.shadcn.com/r/index.json` (HTTP 200), компоненты `button`, `input`, `switch` есть |
| Установка в проект | ✅ `npm install --ignore-scripts --no-audit --no-fund` добавил 28 пакетов: `tailwindcss@4`, `@tailwindcss/vite@4`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `@radix-ui/react-switch`, `@radix-ui/react-slot` |
| Песочница | установка не упала, ручных действий не требуется |

## 2. Что меняем на компоненты библиотеки

| Элемент | Сейчас | Становится | Где используется |
|---|---|---|---|
| **Кнопки** | нативные `<button>` с CSS-классами `.icon-btn`, `.pill-btn`, `.play-btn`, `.delete-btn`, `.round-btn` | `Button` из `src/components/ui/button.tsx` (shadcn-структура: `cva`-варианты + `Slot`/`asChild`), варианты `primary` / `surface` / `round` / `play` / `danger` | шапка (⚙️, «+», «Назад»), карточка «Готово» → «Закрыть», «Доступные» (Play, корзина), Detail (Пауза/Продолжить, Сбросить), Create («Сохранить») |
| **Поле ввода** | `<input className="input">` | `Input` из `src/components/ui/input.tsx` | Create: «Название», «Минуты», «Секунды» |
| **Переключатель вибрации** | самописная `<button role="switch" className="switch">` + CSS-псевдоэлемент | `Switch` из `src/components/ui/switch.tsx` (Radix `@radix-ui/react-switch`: Root + Thumb) | Settings: «Вибрация» |

Остальное **не трогаем**: карточки, строки «Доступных», секции, тосты, экраны и навигация остаются как есть — компоновка не меняется.
Нативный `<select>` языка оставлен как есть: в задаче перечислены только кнопки, поле ввода и переключатель.

## 3. Инфраструктура

1. `vite.config.mjs` — плагин `@tailwindcss/vite` + алиас `@ → src` (расширение `.mjs` обязательно: `@tailwindcss/vite` — ESM-only, а `.js`-конфиг грузился как CJS).
2. `tsconfig.json` — `baseUrl` + `paths` для `@/*`.
3. `components.json` — конфиг shadcn (style `new-york`, CSS `src/utils.css`, алиасы), чтобы позже работал `npx shadcn add …`.
4. `src/lib/utils.ts` — `cn()` (`clsx` + `tailwind-merge`).
5. `src/components/ui/{button,input,switch}.tsx` — компоненты в стиле shadcn, адаптированные под DESIGN.md.
6. `src/utils.css` — Tailwind подключается **без preflight** (`theme` + `utilities` слоями), чтобы не сломать текущую вёрстку; дизайн-токены уходят в `@theme`, старые CSS-классы заменённых элементов удаляются.
7. `package.json` — кроме перечисленного установлен `lucide-react`, но **иконки в коде — собственные SVG** (`src/components/Icons.tsx`), библиотека иконок фактически не используется.

## 4. Соответствие DESIGN.md

Токены в `@theme`: фон `#000000`, поверхность/карточка `#1C1C1E`, акцент `#FF9F0A` (+ текст `#000000` на нём), «старт» `#1E3A24` / `#34C759`, разрушение `#FF453A`, разделитель `#38383A`, вторичный текст `#8E8E93`.

- Кнопки-действия — круг 50 %, «Сохранить»/«Закрыть» — pill 999px, min-height 44–48px.
- Поле ввода — поверхность `#1C1C1E`, радиус 16px, без обводки, текст 17px.
- Переключатель — 52×32, включён оранжевый, выключен серый, ползунок 26px.
- Плоско: никаких теней, градиентов и обводок, роли цветов не меняются.

## 5. Приёмка (как проверим)

- Метрики до/после (размеры, радиусы, цвета, шрифты) снимаются в headless Chrome и сравниваются — должны совпасть.
- Функциональный прогон: запуск таймера, «Закрыть», пауза/продолжение/сброс, валидация Create, удаление своего таймера, язык и вибрация, сохранение в `localStorage` (ключи не меняются), F5.
- `tsc --noEmit` без ошибок, dev-сервер на 5173 не перезапускается вручную.

## 6. Риски и как снижаем

| Риск | Решение |
|---|---|
| Tailwind preflight сломает текущую вёрстку | подключаем только `theme` + `utilities`, preflight не включаем |
| Утилиты Tailwind перебьют наши стили | наши правила остаются вне слоёв (unlayered CSS приоритетнее `@layer`), а конфликтующие классы удаляются |
| Визуальные сдвиги | сравнение метрик до/после + прогон сценария |
| Потеря данных | `localStorage`-ключи и формат не меняются |

## 7. Результаты выполнения (выполнено)

### Изменённые файлы

| Файл | Что сделано |
|---|---|
| `package.json` / `package-lock.json` | добавлены `tailwindcss@4`, `@tailwindcss/vite@4`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, `@radix-ui/react-switch`, `@radix-ui/react-slot` |
| `vite.config.mjs` (был `vite.config.js`) | плагин `@tailwindcss/vite`, алиас `@ → src`. Расширение `.mjs` обязательно: `@tailwindcss/vite` — ESM-only, а `vite.config.js` грузился как CJS и падал с `ESM file cannot be loaded by require` |
| `tsconfig.json` | `baseUrl` + `paths` для `@/*` |
| `components.json` (новый) | конфиг shadcn для будущего `npx shadcn add …` |
| `src/lib/utils.ts` (новый) | `cn()` = `clsx` + `tailwind-merge` |
| `src/components/ui/button.tsx` (новый) | shadcn-кнопка: `cva`-варианты `primary` / `surface` / `round` / `play` / `danger`, поддержка `asChild` через Radix `Slot` |
| `src/components/ui/input.tsx` (новый) | shadcn-поле ввода с дизайном DESIGN.md |
| `src/components/ui/switch.tsx` (новый) | shadcn-переключатель на `@radix-ui/react-switch` |
| `src/utils.css` | Tailwind (`theme` + `utilities` слоями, без preflight), дизайн-токены в `@theme`, удалены ставшие ненужными классы `.icon-btn`, `.pill-btn`, `.pill-btn--accent`, `.play-btn`, `.delete-btn`, `.round-btn`, `.input`, `.input::placeholder`, `.switch*`, `.form__submit` |
| `src/components/ScreenHeader.tsx`, `ActiveTimerCard.tsx`, `AvailableTimerRow.tsx`, `src/pages/HomePage.tsx`, `DetailPage.tsx`, `CreatePage.tsx`, `SettingsPage.tsx` | нативные `<button>`/`<input>`/самописный переключатель заменены на `Button`/`Input`/`Switch`; тексты, обработчики, сценарий и разметка экранов не менялись |

### Проверки

| Проверка | Результат |
|---|---|
| Метрики «до/после» в headless Chrome | заголовок 34px/700, иконочные кнопки 44×44 `#1C1C1E` без тени и обводки, Play 44×44 `#1E3A24`/`#34C759`, круги на Detail 72×72, pill 48px `#FF9F0A` с чёрным текстом, поле ввода 448×54 радиус 16px `#1C1C1E` без обводки, переключатель 52×32 (вкл. `#FF9F0A`, выкл. `#38383A`) — совпадает с базовой линией |
| Сценарий | запуск пресета `10:00` → F5 (`09:59` и продолжает идти) → пауза/продолжение → «Сбросить» → валидация Create → создание своего таймера (`1 мин 30 сек`) → «Готово» + toast → «Закрыть» → удаление своего таймера — всё работает |
| Настройки | язык ru/en и вибрация переключаются и сохраняются в `settings` |
| Данные | ключи `localStorage` (`activeTimers`, `customTimers`, `settings`) и формат не изменились |
| DOM | все кнопки — `[data-slot="button"]` (нативных не осталось), полей — 3 `[data-slot="input"]`, переключатель — Radix `[data-slot="switch"]` с `role="switch"` |
| Ошибки | `tsc --noEmit` — чисто, консоль браузера без ошибок, dev-сервер на 5173 не перезапускался вручную |

### Что осталось за рамками

- Нативный `<select>` языка не переносили в shadcn `Select` — в задаче перечислены только кнопки, поле ввода и переключатель.
- Карточки таймеров, строки «Доступных», секции и тост остаются на собственных CSS-классах (компоновка не менялась).
