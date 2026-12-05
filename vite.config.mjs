import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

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

export default defineConfig({
  plugins: [react(), tailwindcss(), stripCspInDev()],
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
