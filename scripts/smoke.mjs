#!/usr/bin/env node
/**
 * Smoke-проверка опубликованной (или локально собранной) версии приложения.
 *
 * Запуск:
 *   npm.cmd run smoke                                       # http://localhost:4173/
 *   SMOKE_URL=https://example.com/ npm.cmd run smoke        # любой другой адрес
 *
 * Что проверяется на каждом шаге:
 *   1) страница отвечает статусом 200;
 *   2) в HTML есть <div id="root">;
 *   3) в HTML есть мета-тег Content-Security-Policy;
 *   4) в HTML есть <script> со ссылкой на JS-бандл, и сам бандл отвечает 200;
 *   5) в HTML есть <link rel="manifest">, манифест отвечает 200 и разбирается как
 *      JSON, а все его иконки существуют (отвечают 200 и отдаются как image/png).
 *
 * Для опубликованной версии на GitHub Pages проверка повторяется несколько раз
 * с паузой: после публикации сайт может отдавать старую версию или 404 до минуты.
 * По умолчанию 10 попыток с паузой 6 с (~1 минута); для localhost/127.0.0.1 —
 * одна попытка без паузы, как раньше.
 * Настройки: SMOKE_ATTEMPTS и SMOKE_DELAY_MS (миллисекунды).
 * Любая проблема — сообщение и выход с кодом 1.
 * Зависимостей нет: только стандартные возможности Node (fetch, setTimeout).
 */
const DEFAULT_URL = 'http://localhost:4173/';
const DEFAULT_ATTEMPTS = 10;
const DEFAULT_DELAY_MS = 6_000;
const LOCAL_HOSTS = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(\/|$)/i;

const url = (process.env.SMOKE_URL ?? '').trim() || DEFAULT_URL;
const isLocal = LOCAL_HOSTS.test(url);
const attempts = readNumber(process.env.SMOKE_ATTEMPTS, isLocal ? 1 : DEFAULT_ATTEMPTS);
const delayMs = readNumber(process.env.SMOKE_DELAY_MS, isLocal ? 0 : DEFAULT_DELAY_MS);

/** @param {string | undefined} value @param {number} fallback */
function readNumber(value, fallback) {
  const parsed = Number.parseInt(String(value ?? '').trim(), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/** @param {number} ms */
function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** @param {unknown} error */
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

/** @param {string} html */
function findBundleSrc(html) {
  const scriptTags = [...html.matchAll(/<script\b([^>]*)>/gi)].map((match) => match[1]);
  return scriptTags
    .map((attributes) => /\bsrc=["']([^"']+)["']/i.exec(attributes)?.[1])
    .find((src) => typeof src === 'string' && /\.m?js(\?|#|$)/i.test(src));
}

/** @param {string} html */
function findManifestHref(html) {
  for (const [, attributes] of html.matchAll(/<link\b([^>]*)>/gi)) {
    if (!/\brel=["']manifest["']/i.test(attributes)) continue;
    const href = /\bhref=["']([^"']+)["']/i.exec(attributes)?.[1];
    if (href) return href;
  }
  return undefined;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Проверка манифеста (PWA): ссылка в HTML, статус 200, поля и иконки.
 * @param {string} html
 * @returns {Promise<{ problems: string[]; manifestUrl?: string }>}
 */
async function checkManifest(html) {
  const problems = [];

  const href = findManifestHref(html);
  if (!href) {
    problems.push('в HTML нет <link rel="manifest"> — приложение не устанавливается (PWA)');
    return { problems };
  }

  let manifestUrl;
  try {
    manifestUrl = new URL(href, url).toString();
  } catch {
    problems.push(`не удалось разобрать адрес манифеста «${href}»`);
    return { problems };
  }

  let response;
  try {
    response = await fetch(manifestUrl, { redirect: 'follow' });
  } catch (error) {
    problems.push(`не удалось запросить манифест ${manifestUrl} — ${errorMessage(error)}`);
    return { problems, manifestUrl };
  }

  if (response.status !== 200) {
    problems.push(`манифест ${manifestUrl} ответил статусом ${response.status}, ожидался 200`);
    return { problems, manifestUrl };
  }

  let manifest;
  try {
    manifest = JSON.parse(await response.text());
  } catch (error) {
    problems.push(`манифест ${manifestUrl} не разбирается как JSON — ${errorMessage(error)}`);
    return { problems, manifestUrl };
  }

  if (!manifest || typeof manifest !== 'object') {
    problems.push(`манифест ${manifestUrl} — не объект JSON`);
    return { problems, manifestUrl };
  }

  if (typeof manifest.name !== 'string' || manifest.name.trim() === '') {
    problems.push('в манифесте нет названия (name)');
  }
  if (manifest.display !== 'standalone') {
    problems.push(`в манифесте display = ${JSON.stringify(manifest.display)}, ожидался "standalone"`);
  }
  for (const field of ['start_url', 'scope']) {
    if (typeof manifest[field] !== 'string' || manifest[field] === '') {
      problems.push(`в манифесте нет поля ${field}`);
    }
  }

  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  if (icons.length === 0) problems.push('в манифесте нет иконок (icons)');

  const sizes = new Set(icons.map((icon) => icon?.sizes));
  for (const size of ['192x192', '512x512']) {
    if (!sizes.has(size)) problems.push(`в манифесте нет иконки ${size}`);
  }

  for (const icon of icons) {
    const src = icon?.src;
    if (typeof src !== 'string' || src === '') {
      problems.push('в манифесте есть иконка без src');
      continue;
    }

    let iconUrl;
    try {
      iconUrl = new URL(src, manifestUrl).toString();
    } catch {
      problems.push(`не удалось разобрать адрес иконки «${src}» из манифеста`);
      continue;
    }

    try {
      const iconResponse = await fetch(iconUrl, { redirect: 'follow' });
      if (iconResponse.status !== 200) {
        problems.push(`иконка ${iconUrl} ответила статусом ${iconResponse.status}, ожидался 200`);
        continue;
      }
      const contentType = (iconResponse.headers.get('content-type') ?? '').toLowerCase();
      if (!contentType.includes('image/png')) {
        problems.push(`иконка ${iconUrl} отдана как «${contentType || 'без Content-Type'}», ожидался image/png`);
      }
      const header = new Uint8Array(await iconResponse.arrayBuffer()).slice(0, 8);
      if (header.length !== 8 || !PNG_SIGNATURE.every((byte, index) => header[index] === byte)) {
        problems.push(`иконка ${iconUrl} — не PNG`);
      }
    } catch (error) {
      problems.push(`не удалось запросить иконку ${iconUrl} — ${errorMessage(error)}`);
    }
  }

  return { problems, manifestUrl };
}

/**
 * Одна полная проверка. Возвращает список проблем (пустой — всё в порядке).
 * @returns {Promise<{ problems: string[]; bundleUrl?: string; manifestUrl?: string }>}
 */
async function checkOnce() {
  let response;
  try {
    response = await fetch(url, {
      redirect: 'follow',
      headers: { 'cache-control': 'no-cache' },
    });
  } catch (error) {
    return { problems: [`не удалось запросить ${url} — ${errorMessage(error)}`] };
  }

  if (response.status !== 200) {
    return { problems: [`адрес ${url} ответил статусом ${response.status}, ожидался 200`] };
  }

  let html;
  try {
    html = await response.text();
  } catch (error) {
    return { problems: [`не удалось прочитать ответ ${url} — ${errorMessage(error)}`] };
  }

  const problems = [];

  if (!/<div\b[^>]*\bid=["']root["']/i.test(html)) {
    problems.push('в HTML нет <div id="root"> — страница не той сборки');
  }

  if (!/Content-Security-Policy/i.test(html)) {
    problems.push('в HTML нет мета-тега Content-Security-Policy');
  }

  const bundleSrc = findBundleSrc(html);
  if (!bundleSrc) {
    problems.push('в HTML нет тега <script> со ссылкой на JS-бандл');
    return { problems };
  }

  let bundleUrl;
  try {
    bundleUrl = new URL(bundleSrc, url).toString();
  } catch {
    problems.push(`не удалось разобрать адрес бандла «${bundleSrc}»`);
    return { problems };
  }

  try {
    const bundleResponse = await fetch(bundleUrl, { redirect: 'follow' });
    if (bundleResponse.status !== 200) {
      problems.push(`бандл ${bundleUrl} ответил статусом ${bundleResponse.status}, ожидался 200`);
    } else {
      const bundle = await bundleResponse.text();
      if (bundle.trim() === '') problems.push(`бандл ${bundleUrl} пустой`);
    }
  } catch (error) {
    problems.push(`не удалось запросить бандл ${bundleUrl} — ${errorMessage(error)}`);
  }

  // Манифест: ссылка в HTML, ответ 200, поля и иконки.
  const manifest = await checkManifest(html);
  problems.push(...manifest.problems);

  return { problems, bundleUrl, manifestUrl: manifest.manifestUrl };
}

let lastProblems = [];

for (let attempt = 1; attempt <= attempts; attempt += 1) {
  const { problems, bundleUrl, manifestUrl } = await checkOnce();

  if (problems.length === 0) {
    console.log(`SMOKE OK: ${url}`);
    console.log('  статус: 200');
    console.log('  корень: <div id="root">');
    console.log(`  бандл: ${bundleUrl} (200)`);
    console.log('  CSP: мета-тег Content-Security-Policy на месте');
    console.log(`  манифест: ${manifestUrl} (200, иконки 192/512 на месте)`);
    if (attempt > 1) console.log(`  попытка: ${attempt} из ${attempts}`);
    process.exit(0);
  }

  lastProblems = problems;
  const waitNote = attempt < attempts ? `, пауза ${delayMs} мс и повтор` : '';
  console.warn(`SMOKE: попытка ${attempt}/${attempts} не удалась${waitNote}:`);
  for (const problem of problems) console.warn(`  - ${problem}`);

  if (attempt < attempts && delayMs > 0) await sleep(delayMs);
}

console.error(`SMOKE FAIL: ${url} не прошёл проверку за ${attempts} попыт.(-ы):`);
for (const problem of lastProblems) console.error(`  - ${problem}`);
process.exit(1);
