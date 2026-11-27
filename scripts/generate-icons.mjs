/**
 * Erzeugt die PWA-Icons (PNG) als Pixel-Art ohne externe Abhängigkeiten (eigener PNG-Encoder).
 * Aufruf: npm run icons
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../public/icons/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const C = {
  bg: hex('#2b2433'),
  bg2: hex('#9fd0e6'),
  cream: hex('#f4ead2'),
  ink: hex('#2b2433'),
  roof: hex('#b9563f'),
  roofL: hex('#cc6c52'),
  roofD: hex('#97422f'),
  wall: hex('#ecc7a0'),
  wallD: hex('#d6ab82'),
  door: hex('#7a5134'),
  win: hex('#7fb3cf'),
  grass: hex('#7fb85e'),
  grassD: hex('#6aa24f'),
  metal: hex('#9aa3ad'),
  metalD: hex('#6c7480'),
  plate: hex('#d0573f'),
  plateD: hex('#97422f'),
  sun: hex('#f2c94c'),
};

/** 32×32 Logo: Haus mit Hantel auf grünem Hügel. */
function drawLogo(set) {
  // Hügel
  for (let y = 22; y < 32; y++) for (let x = 0; x < 32; x++) set(x, y, (x + y) % 7 === 0 ? C.grassD : C.grass);
  for (let x = 0; x < 32; x++) set(x, 22, C.grassD);
  // Sonne
  for (let y = 3; y < 9; y++) for (let x = 23; x < 29; x++) if ((x - 25.5) ** 2 + (y - 5.5) ** 2 < 8) set(x, y, C.sun);
  // Haus
  for (let y = 15; y < 23; y++) for (let x = 7; x < 21; x++) set(x, y, x < 9 ? C.wallD : C.wall);
  for (let y = 0; y < 8; y++) {
    const half = y + 2;
    for (let x = 14 - half; x < 14 + half; x++) set(x, 8 + y, y === 7 ? C.roofD : x < 14 - half + 2 ? C.roofL : C.roof);
  }
  for (let y = 18; y < 23; y++) for (let x = 12; x < 16; x++) set(x, y, C.door);
  for (let y = 16; y < 19; y++) for (let x = 17; x < 20; x++) set(x, y, C.win);
  for (let y = 16; y < 19; y++) for (let x = 8; x < 11; x++) set(x, y, C.win);
  // Hantel
  for (let x = 5; x < 27; x++) set(x, 26, C.metal), set(x, 27, C.metalD);
  for (const px of [4, 7, 24, 27]) for (let y = 23; y < 31; y++) for (let x = px; x < px + 2; x++) set(x, y, y > 28 || x === px + 1 ? C.plateD : C.plate);
}

function makeIcon(size, padding, maskable) {
  const px = new Uint8Array(size * size * 4);
  const fill = (x0, y0, w, h, c) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const i = (y * size + x) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = c[3];
    }
  };
  // Hintergrund (abgerundet bzw. vollflächig für maskable)
  const r = maskable ? 0 : Math.round(size * 0.18);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const cx = x < r ? r : x >= size - r ? size - r - 1 : x;
      const cy = y < r ? r : y >= size - r ? size - r - 1 : y;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) fill(x, y, 1, 1, (x + y) % 2 ? C.bg : C.bg);
    }
  const inner = size - padding * 2;
  const scale = Math.floor(inner / 32);
  const off = Math.floor((size - scale * 32) / 2);
  // cremefarbener Rahmen
  fill(off - scale, off - scale, scale * 34, scale * 34, C.cream);
  fill(off, off, scale * 32, scale * 32, C.bg2);
  drawLogo((x, y, c) => fill(off + x * scale, off + y * scale, scale, scale, c));
  return encodePng(size, size, px);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const files = {
  'icon-192.png': makeIcon(192, 16, false),
  'icon-512.png': makeIcon(512, 40, false),
  'icon-512-maskable.png': makeIcon(512, 100, true),
  'apple-touch-icon.png': makeIcon(180, 14, true),
  'favicon.png': makeIcon(64, 0, false),
};
for (const [name, data] of Object.entries(files)) writeFileSync(new URL(name, OUT), data);
console.log('Icons erzeugt:', Object.keys(files).join(', '));
