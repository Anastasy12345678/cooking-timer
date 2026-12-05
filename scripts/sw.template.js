/**
 * Service worker «Кухонного таймера» — офлайн-оболочка приложения.
 *
 * Это ШАБЛОН: при сборке vite.config.mjs подставляет вместо __BUILD_VERSION__
 * хеш сборки (sha256 от имён собранных файлов) и кладёт результат в dist/sw.js.
 * В dev-режиме файла нет: service worker регистрируется только в production.
 *
 * Что и как кэшируется:
 *   • install — в кэш `kitchen-timer-<хеш сборки>` сразу кладётся оболочка
 *     (index.html, манифест, иконки) и все собранные ресурсы с хешем в имени
 *     (JS/CSS), список которых берётся из собранного index.html;
 *   • навигация (index.html) — network-first: свежая версия из сети, при
 *     отсутствии сети — копия из кэша;
 *   • остальные запросы своего домена — cache-first: ресурсы с хешем в имени
 *     не меняются, поэтому в сеть повторно не ходим;
 *   • activate — старые кэши удаляются, новый worker сразу берёт страницы под
 *     контроль (clients.claim) и активируется, не дожидаясь закрытия вкладок
 *     (skipWaiting). Страницу мы НЕ перезагружаем, поэтому зацикливания
 *     перезагрузок нет: новая версия применяется при следующем запуске.
 *
 * Пользовательские данные сюда не попадают: в кэш кладутся только ответы на GET
 * своего домена (код приложения и статика), таймеры, наборы и настройки
 * остаются в localStorage (см. SECURITY-AUDIT.md). Чужие домены не кэшируются.
 */
const VERSION = '__BUILD_VERSION__';

/** Префикс всех кэшей приложения: по нему activate удаляет старые версии. */
const CACHE_PREFIX = 'kitchen-timer-';
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`;

/** Каталог, из которого запущен worker: на GitHub Pages это /cooking-timer/. */
const SCOPE_URL = new URL('./', self.location.href);
const SHELL_URL = SCOPE_URL.href;
const INDEX_URL = new URL('index.html', SCOPE_URL).href;

/** Оболочка приложения: кэшируется при установке, до первого запроса. */
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
].map((path) => new URL(path, SCOPE_URL).href);

/**
 * Кладёт адрес в кэш, если он скачался. Ошибка одного файла не должна ломать
 * установку worker-а (иконка или манифест могли не отдаться).
 * @param {Cache} cache
 * @param {string} url
 */
async function precacheUrl(cache, url) {
  try {
    const response = await fetch(url, { cache: 'reload' });
    if (response.ok) await cache.put(url, response);
  } catch {
    /* нет сети или файла — обойдёмся без него */
  }
}

/**
 * Предзагрузка собранных ресурсов: имена с хешем (assets/index-<хеш>.js)
 * заранее неизвестны, поэтому читаем их из уже закэшированного index.html.
 * @param {Cache} cache
 */
async function precacheBuildAssets(cache) {
  let html = '';
  for (const key of [SHELL_URL, INDEX_URL]) {
    const cached = await cache.match(key);
    if (cached) {
      html = await cached.text();
      break;
    }
  }
  if (!html) return;

  const assetPattern = /(?:src|href)="([^"]+\.(?:js|css|woff2?|ttf|svg|png|webmanifest))"/g;
  const urls = new Set();
  for (const match of html.matchAll(assetPattern)) {
    try {
      urls.add(new URL(match[1], SCOPE_URL).href);
    } catch {
      /* битый адрес в HTML — пропускаем */
    }
  }

  await Promise.all(
    [...urls].map((url) => (PRECACHE_URLS.includes(url) ? undefined : precacheUrl(cache, url))),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(PRECACHE_URLS.map((url) => precacheUrl(cache, url)));
      await precacheBuildAssets(cache);
      // Новый worker активируется сразу; страницу не перезагружаем.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

/**
 * Оболочка (навигация): сеть → кэш. Свежий index.html сразу кладём в кэш,
 * чтобы следующий офлайн-запуск тоже открыл приложение.
 * @param {Request} request
 */
async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(SHELL_URL, response.clone());
    return response;
  } catch (error) {
    const cached =
      (await cache.match(request)) ||
      (await cache.match(SHELL_URL)) ||
      (await cache.match(INDEX_URL));
    if (cached) return cached;
    throw error;
  }
}

/**
 * Ресурсы с хешем в имени: кэш → сеть. Найденный ответ докладываем в кэш,
 * чтобы офлайн работало всё, что уже открывал пользователь.
 * @param {Request} request
 */
async function cacheFirst(request) {
  if (request.headers.has('range')) return fetch(request);

  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok && response.type === 'basic' && response.status !== 206) {
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Чужой домен (в приложении таких запросов нет) и сам worker — без вмешательства.
  if (url.origin !== self.location.origin) return;
  if (url.pathname === new URL('sw.js', SCOPE_URL).pathname) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(cacheFirst(request));
});
