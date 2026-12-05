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
 *   4) в HTML есть <script> со ссылкой на JS-бандл, и сам бандл отвечает 200.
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

/**
 * Одна полная проверка. Возвращает список проблем (пустой — всё в порядке).
 * @returns {Promise<{ problems: string[]; bundleUrl?: string }>}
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

  return { problems, bundleUrl };
}

let lastProblems = [];

for (let attempt = 1; attempt <= attempts; attempt += 1) {
  const { problems, bundleUrl } = await checkOnce();

  if (problems.length === 0) {
    console.log(`SMOKE OK: ${url}`);
    console.log('  статус: 200');
    console.log('  корень: <div id="root">');
    console.log(`  бандл: ${bundleUrl} (200)`);
    console.log('  CSP: мета-тег Content-Security-Policy на месте');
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
