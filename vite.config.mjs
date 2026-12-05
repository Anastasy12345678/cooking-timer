import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Шаблон service worker (см. scripts/sw.template.js). */
const SW_TEMPLATE = fileURLToPath(new URL('./scripts/sw.template.js', import.meta.url));

/**
 * Strict CSP lives in index.html (see SECURITY-AUDIT.md, §4). The dev server,
 * however, injects an inline React Refresh preamble and connects to /@vite/client
 * over a WebSocket, both of which `script-src 'self'` / `default-src 'self'` block.
 * So the meta tag is stripped for the dev server only: `npm run build` output keeps it.
 */
function stripCspInDev() {
  return {
    name: 'kitchen-timer:strip-csp-in-dev',
    apply: /** @type {const} */ ('serve'),
    transformIndexHtml(html) {
      return html.replace(/\s*<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i, '');
    },
  };
}

/**
 * Базовый путь приложения. На GitHub Pages сайт живёт в подкаталоге
 * `/cooking-timer/`, поэтому сборка в CI запускается с `BASE_PATH=/cooking-timer/`.
 * Без переменной окружения base остаётся `/` — dev-сервер и preview работают как раньше.
 * Принимается и полный URL (например, для CDN): он используется без изменений.
 */
function resolveBase(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return '/';
  const withTrailingSlash = value.endsWith('/') ? value : `${value}/`;
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(withTrailingSlash)) return withTrailingSlash;
  return withTrailingSlash.startsWith('/') ? withTrailingSlash : `/${withTrailingSlash}`;
}

/**
 * Service worker (офлайн-режим, PWA). Пишется руками (scripts/sw.template.js),
 * новых зависимостей не требует: Vite только подставляет версию сборки.
 *
 * Версия — sha256 по base и именам файлов сборки (в них Vite уже зашил хеши
 * содержимого), поэтому у каждой сборки свой кэш `kitchen-timer-<версия>`:
 * при обновлении worker ставится заново, а старые кэши удаляются в activate.
 * Имя dist/sw.js фиксированное (без хеша) — иначе адрес регистрации и scope
 * пришлось бы дублировать в src/main.tsx.
 */
function serviceWorkerPlugin(basePath) {
  return {
    name: 'kitchen-timer:service-worker',
    apply: /** @type {const} */ ('build'),
    generateBundle(_options, bundle) {
      const fingerprint = [basePath, ...Object.keys(bundle).sort()].join('\n');
      const version = createHash('sha256').update(fingerprint).digest('hex').slice(0, 12);

      const template = readFileSync(SW_TEMPLATE, 'utf8');
      if (!template.includes('__BUILD_VERSION__')) {
        this.error('scripts/sw.template.js: не найден плейсхолдер __BUILD_VERSION__');
      }

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replaceAll('__BUILD_VERSION__', version),
      });
    },
  };
}

const basePath = resolveBase(process.env.BASE_PATH);

export default defineConfig({
  base: basePath,
  plugins: [react(), tailwindcss(), stripCspInDev(), serviceWorkerPlugin(basePath)],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // Автотесты (Vitest + React Testing Library): окружение jsdom,
  // общая настройка — src/test/setup.ts (jest-dom, localStorage, крипто, заглушки API).
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});
