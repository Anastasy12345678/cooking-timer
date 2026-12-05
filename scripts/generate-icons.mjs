#!/usr/bin/env node
/**
 * Генератор иконок приложения (PWA) без внешних зависимостей и сервисов.
 *
 * Запуск: node scripts/generate-icons.mjs   (или npm run icons)
 *
 * Рисунок оригинальный: циферблат таймера — оранжевый круг (акцент темы
 * «Минимал», #FF9F0A), белые стрелки и оранжевая точка в центре на чёрном фоне
 * (#000000 — фон страницы в «Минимале»). Иконка не содержит чужих логотипов.
 *
 * Что создаётся в public/icons:
 *   icon-192.png, icon-512.png            — purpose "any"   (значок установки);
 *   icon-maskable-192.png, icon-maskable-512.png — purpose "maskable":
 *   тот же рисунок, но уменьшенный до безопасной зоны (Android/Chrome обрезает
 *   края маскируемой иконки в круг/квадрат/каплю, поэтому рисунок держим
 *   в центральных 80 % и оставляем сплошной чёрный фон без прозрачности).
 *
 * PNG собирается вручную: zlib.deflateSync для данных + CRC32 для чанков.
 * Сглаживание — суперсэмплинг 4×4 подпикселей на пиксель.
 * Скрипт детерминированный: повторный запуск даёт те же файлы.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/** Куда складывать PNG. */
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

/** Цвета: фон страницы и акцент темы «Минимал» (DESIGN.md §2), стрелки — белые. */
const BG = [0x00, 0x00, 0x00];
const ACCENT = [0xff, 0x9f, 0x0a];
const FACE = [0xff, 0xff, 0xff];

/** Палитра: индекс на подпиксель, потом переводим в RGB. */
const BACKDROP = 0;
const HANDS = 1;
const ACCENT_MARK = 2;

const SUBPIXELS = 4; // 4×4 отсчётов на пиксель

/* ------------------------------------------------------------------ */
/* Растровая часть                                                     */
/* ------------------------------------------------------------------ */

/**
 * Расстояние от точки (x, y) до отрезка (0,0)-(ax,ay) — для капсульных стрелок
 * с закруглёнными концами.
 */
function distanceToSegment(x, y, ax, ay) {
  const lengthSq = ax * ax + ay * ay;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (x * ax + y * ay) / lengthSq));
  const dx = x - ax * t;
  const dy = y - ay * t;
  return Math.hypot(dx, dy);
}

/**
 * Цвет одной точки рисунка.
 * @param {number} size сторона canvas
 * @param {number} scale масштаб рисунка (1 — «any», меньше — maskable)
 * @param {number} x
 * @param {number} y
 * @returns {number} индекс цвета
 */
function sampleColor(size, scale, x, y) {
  const center = size / 2;
  const px = x - center;
  const py = y - center;
  const distance = Math.hypot(px, py);

  // Геометрия в долях стороны: кольцо циферблата и две стрелки.
  const radius = 0.355 * size * scale;
  const ring = 0.075 * size * scale;
  const minuteLength = 0.62 * radius; // стрелка «на 12»
  const minuteHalf = 0.085 * radius;
  const hourLength = 0.42 * radius; // стрелка «на 3»
  const hourHalf = 0.115 * radius;
  const dotRadius = 0.105 * radius;

  // Центральная точка — поверх стрелок.
  if (distance <= dotRadius) return ACCENT_MARK;
  if (distance <= radius + ring / 2 && distance >= radius - ring / 2) return ACCENT_MARK;
  if (distanceToSegment(px, py, 0, -minuteLength) <= minuteHalf) return HANDS;
  if (distanceToSegment(px, py, hourLength, 0) <= hourHalf) return HANDS;
  return BACKDROP;
}

const PALETTE = [
  BG, // BACKDROP
  FACE, // HANDS
  ACCENT, // ACCENT_MARK
];

/**
 * Прямоугольник RGBA нужного размера.
 * @param {number} size
 * @param {number} scale
 * @returns {Buffer}
 */
function renderRgba(size, scale) {
  const pixels = Buffer.alloc(size * size * 4);
  const step = 1 / SUBPIXELS;
  const samples = SUBPIXELS * SUBPIXELS;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < SUBPIXELS; sy += 1) {
        for (let sx = 0; sx < SUBPIXELS; sx += 1) {
          const color = PALETTE[sampleColor(size, scale, x + (sx + 0.5) * step, y + (sy + 0.5) * step)];
          r += color[0];
          g += color[1];
          b += color[2];
        }
      }
      const offset = (y * size + x) * 4;
      pixels[offset] = Math.round(r / samples);
      pixels[offset + 1] = Math.round(g / samples);
      pixels[offset + 2] = Math.round(b / samples);
      pixels[offset + 3] = 0xff; // иконка непрозрачная: маска обрезается по краям
    }
  }

  return pixels;
}

/* ------------------------------------------------------------------ */
/* PNG                                                                 */
/* ------------------------------------------------------------------ */

/** Таблица CRC32 (полином 0xEDB88320), считается один раз. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** @param {Buffer} buffer @returns {number} */
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Чанк PNG: длина (4 байта) + тип (4) + данные + CRC32(тип + данные).
 * @param {string} type
 * @param {Buffer} data
 * @returns {Buffer}
 */
function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
}

/**
 * Собирает PNG (8 бит на канал, RGBA, без интерлейса) из пикселей.
 * @param {number} size
 * @param {Buffer} rgba
 * @returns {Buffer}
 */
function encodePng(size, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // глубина цвета
  ihdr[9] = 6; // truecolour + alpha
  ihdr[10] = 0; // сжатие deflate
  ihdr[11] = 0; // фильтрация — стандартная
  ihdr[12] = 0; // без интерлейса

  // Каждая строка: байт фильтра 0 + сами пиксели.
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ------------------------------------------------------------------ */
/* Запись файлов                                                       */
/* ------------------------------------------------------------------ */

/** «any» — рисунок на всю ширину, «maskable» — сжат до безопасной зоны. */
const SCALES = { any: 1, maskable: 0.74 };

mkdirSync(OUT_DIR, { recursive: true });

const written = [];
for (const size of [192, 512]) {
  for (const [purpose, scale] of Object.entries(SCALES)) {
    const name = purpose === 'any' ? `icon-${size}.png` : `icon-maskable-${size}.png`;
    const file = join(OUT_DIR, name);
    writeFileSync(file, encodePng(size, renderRgba(size, scale)));
    written.push(`${name} (${size}×${size}, ${purpose})`);
  }
}

console.log(`Иконки созданы в ${OUT_DIR}:`);
for (const line of written) console.log(`  ${line}`);
