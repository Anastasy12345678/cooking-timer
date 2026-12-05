#!/usr/bin/env node
/**
 * Smoke-проверка опубликованной (или локально собранной) версии приложения.
 *
 * Запуск:
 *   npm.cmd run smoke                                   # http://localhost:4173/
 *   SMOKE_URL=https://example.com/ npm.cmd run smoke    # любой другой адрес
 *
 * Проверяет: ответ со статусом 200, наличие <div id="root"> и тега <script>
 * со ссылкой на JS-бандл. Любая проблема — сообщение и выход с кодом 1.
 * Зависимостей нет: только стандартные возможности Node (fetch).
 */
const DEFAULT_URL = 'http://localhost:4173/';

const url = (process.env.SMOKE_URL ?? '').trim() || DEFAULT_URL;

/** @param {string} message */
function fail(message) {
  console.error(`SMOKE FAIL: ${message}`);
  process.exit(1);
}

let response;
try {
  response = await fetch(url, { redirect: 'follow' });
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  fail(`не удалось запросить ${url} — ${reason}`);
}

if (response.status !== 200) {
  fail(`адрес ${url} ответил статусом ${response.status}, ожидался 200`);
}

const html = await response.text();

if (!/<div\b[^>]*\bid=["']root["']/i.test(html)) {
  fail('в HTML нет <div id="root"> — страница не той сборки');
}

const scriptTags = [...html.matchAll(/<script\b([^>]*)>/gi)].map((match) => match[1]);
const bundleSrc = scriptTags
  .map((attributes) => /\bsrc=["']([^"']+)["']/i.exec(attributes)?.[1])
  .find((src) => typeof src === 'string' && /\.m?js(\?|#|$)/i.test(src));

if (!bundleSrc) {
  fail('в HTML нет тега <script> со ссылкой на JS-бандл');
}

console.log(`SMOKE OK: ${url}`);
console.log(`  статус: 200`);
console.log(`  корень: <div id="root">`);
console.log(`  бандл: ${bundleSrc}`);
