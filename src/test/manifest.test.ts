/**
 * Manifest (PWA) и его подключение: поля, адреса с учётом base, иконки.
 *
 * Проверки читают реальные файлы репозитория (public/manifest.webmanifest,
 * public/icons/*.png, index.html) — то есть то, что попадёт в сборку.
 * Иконки разбираются из PNG-заголовка: заявленный в манифесте размер должен
 * совпадать с настоящим.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Окружение тестов — jsdom, поэтому import.meta.url указывает не на файл;
// берём файлы от корня проекта (его и использует Vitest).
const ROOT = process.cwd();
const MANIFEST_FILE = join(ROOT, 'public', 'manifest.webmanifest');
const ICONS_DIR = join(ROOT, 'public', 'icons');
const INDEX_FILE = join(ROOT, 'index.html');

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

interface Manifest {
  name: string;
  short_name: string;
  lang: string;
  start_url: string;
  scope: string;
  display: string;
  background_color: string;
  theme_color: string;
  icons: ManifestIcon[];
}

const manifest = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as Manifest;

/** Размер PNG из заголовка IHDR (ширина и высота — 4 байта big-endian с 16-го байта). */
function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(file);
  const signature = bytes.subarray(0, 8).toString('hex');
  expect(signature, `${file}: не PNG`).toBe('89504e470d0a1a0a');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Относительный адрес из манифеста → путь к файлу в public/icons. */
function iconFile(src: string): string {
  return join(ICONS_DIR, src.replace(/^icons\//, ''));
}

describe('Manifest (PWA)', () => {
  it('описывает приложение по-русски и устанавливается в отдельном окне', () => {
    expect(manifest.name).toBe('Кухонный таймер');
    expect(manifest.short_name).toBe('Таймер');
    expect(manifest.lang).toBe('ru');
    expect(manifest.display).toBe('standalone');
    // Цвета темы «Минимал» (DESIGN.md §2): фон страницы и цвет адресной строки.
    expect(manifest.background_color).toBe('#000000');
    expect(manifest.theme_color).toBe('#000000');
  });

  it('start_url и scope относительные, поэтому работают с любым base (BASE_PATH)', () => {
    // «./» манифест разрешает от своего адреса: /manifest.webmanifest → /,
    // /cooking-timer/manifest.webmanifest → /cooking-timer/. Абсолютный «/»
    // сломал бы публикацию на GitHub Pages.
    for (const field of [manifest.start_url, manifest.scope] as const) {
      expect(field).toBe('./');
      expect(field.startsWith('/')).toBe(false);
    }
  });

  it('содержит иконки 192 и 512 для any и maskable, файлы существуют', () => {
    const expected: Array<{ sizes: string; purpose: string }> = [
      { sizes: '192x192', purpose: 'any' },
      { sizes: '512x512', purpose: 'any' },
      { sizes: '192x192', purpose: 'maskable' },
      { sizes: '512x512', purpose: 'maskable' },
    ];

    for (const { sizes, purpose } of expected) {
      const icon = manifest.icons.find((item) => item.sizes === sizes && item.purpose === purpose);
      expect(icon, `нет иконки ${sizes} с purpose "${purpose}"`).toBeDefined();
      expect(icon?.type).toBe('image/png');
      // Пути относительные — иначе на GitHub Pages иконки отдадут 404.
      expect(icon?.src.startsWith('icons/')).toBe(true);

      const file = iconFile(icon?.src ?? '');
      expect(existsSync(file), `нет файла ${file}`).toBe(true);

      const [width, height] = icon?.sizes.split('x').map(Number) ?? [];
      expect(pngSize(file)).toEqual({ width, height });
    }
  });

  it('подключён в index.html, путь к манифесту начинается с корня (Vite добавит base)', () => {
    const html = readFileSync(INDEX_FILE, 'utf8');
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
  });
});

describe('CSP пропускает манифест и service worker', () => {
  const html = readFileSync(INDEX_FILE, 'utf8');
  const csp = /http-equiv="Content-Security-Policy"[\s\S]*?content="([^"]+)"/i.exec(html)?.[1] ?? '';

  it('мета-тег Content-Security-Policy на месте', () => {
    expect(csp).not.toBe('');
  });

  it('разрешены только свои manifest и worker', () => {
    const directives = new Map(
      csp.split(';').map((part) => {
        const [name, ...values] = part.trim().split(/\s+/);
        return [name, values];
      }),
    );

    expect(directives.get('manifest-src')).toEqual(["'self'"]);
    expect(directives.get('worker-src')).toEqual(["'self'"]);
    // Политику не расширяли: скрипты по-прежнему только свои.
    expect(directives.get('script-src')).toEqual(["'self'"]);
    expect(directives.get('default-src')).toEqual(["'self'"]);
  });
});
