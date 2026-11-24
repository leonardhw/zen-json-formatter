// Draws the extension icon (the wordmark's green { } tile) as PNGs at 16/32/48/128 px.
// No dependencies: vector shapes rendered with 8×8 supersampling, encoded with node:zlib.
// Run: node scripts/generate-icons.mjs  →  public/icons/icon-<size>.png
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const TILE = [0x17, 0x6b, 0x47]; // --accent (light)
const GLYPH = [0xf4, 0xff, 0xf7]; // --accent-ink (light)

// Per size: tile inset, corner radius and brace stroke, in pixels. Small sizes fill the canvas and
// use a heavier stroke so the braces stay legible; 128 keeps Chrome's suggested padding.
const SIZES = {
  16: { inset: 0, radius: 3.5, stroke: 1.6 },
  32: { inset: 1, radius: 6.5, stroke: 2.6 },
  48: { inset: 2, radius: 9, stroke: 3.6 },
  128: { inset: 8, radius: 24, stroke: 8.5 },
};

/** Points along a quadratic Bézier. */
function quad(p0, c, p1, steps = 12) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return [
      (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t ** 2 * p1[0],
      (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t ** 2 * p1[1],
    ];
  });
}

/** The left brace in tile units (0..1); the right one is its mirror. */
function leftBrace() {
  const x = 0.31, tip = 0.215, top = 0.26, bottom = 0.74, end = 0.4;
  return [
    ...quad([end, top], [x, top], [x, top + 0.09]),
    ...quad([x, 0.45], [x, 0.5], [tip, 0.5]),
    ...quad([tip, 0.5], [x, 0.5], [x, 0.55]),
    ...quad([x, bottom - 0.09], [x, bottom], [end, bottom]),
  ].reduce((segments, point, index, points) => {
    // Join consecutive points into segments, bridging the straight runs between curves.
    if (index > 0) segments.push([points[index - 1], point]);
    return segments;
  }, []);
}

const LEFT = leftBrace();
const SEGMENTS = [...LEFT, ...LEFT.map(([a, b]) => [[1 - a[0], a[1]], [1 - b[0], b[1]]])];

function distanceToSegment(px, py, [[ax, ay], [bx, by]]) {
  const dx = bx - ax, dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function insideRoundedRect(x, y, left, size, radius) {
  const right = left + size;
  const cx = Math.min(Math.max(x, left + radius), right - radius);
  const cy = Math.min(Math.max(y, left + radius), right - radius);
  return x >= left && x <= right && y >= left && y <= right && Math.hypot(x - cx, y - cy) <= radius;
}

function render(size) {
  const { inset, radius, stroke } = SIZES[size];
  const tile = size - 2 * inset;
  const samples = 8;
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let tileHits = 0, glyphHits = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples, py = y + (sy + 0.5) / samples;
          if (!insideRoundedRect(px, py, inset, tile, radius)) continue;
          tileHits += 1;
          const ux = (px - inset) / tile, uy = (py - inset) / tile;
          const near = SEGMENTS.some((segment) => distanceToSegment(ux, uy, segment) * tile <= stroke / 2);
          if (near) glyphHits += 1;
        }
      }
      const alpha = tileHits / samples ** 2;
      const mix = tileHits ? glyphHits / tileHits : 0;
      const offset = (y * size + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[offset + channel] = Math.round(TILE[channel] * (1 - mix) + GLYPH[channel] * mix);
      }
      pixels[offset + 3] = Math.round(alpha * 255);
    }
  }
  return encodePng(size, pixels);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    rows[y * (size * 4 + 1)] = 0; // filter: none
    pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = new URL("../public/icons/", import.meta.url);
mkdirSync(outDir, { recursive: true });
for (const size of Object.keys(SIZES).map(Number)) {
  writeFileSync(new URL(`icon-${size}.png`, outDir), render(size));
  console.log(`public/icons/icon-${size}.png`);
}
