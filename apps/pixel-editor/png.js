// 모눈 수첩: PNG용 RGBA 데이터와 파일 이름 (DOM 접근 없음, 입력 불변)
import { SIZE } from './pixels.js';

export const SCALES = [1, 8, 16, 32];
export const DEFAULT_SCALE = 16;

/** '#rrggbb' → [r, g, b] */
export const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** 각 칸을 scale×scale 블록으로 정수 복제한 RGBA 배열(보간 없음). 투명 칸은 0,0,0,0 */
export const toRGBA = (grid, scale) => {
  if (!Number.isInteger(scale) || scale < 1) {
    throw new RangeError('scale은 1 이상의 정수여야 합니다');
  }
  const w = SIZE * scale;
  const data = new Uint8ClampedArray(w * w * 4);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const hex = grid[y * SIZE + x];
      if (hex === null || hex === undefined) continue;
      const [r, g, b] = hexToRgb(hex);
      for (let dy = 0; dy < scale; dy += 1) {
        let p = ((y * scale + dy) * w + x * scale) * 4;
        for (let dx = 0; dx < scale; dx += 1) {
          data[p] = r;
          data[p + 1] = g;
          data[p + 2] = b;
          data[p + 3] = 255;
          p += 4;
        }
      }
    }
  }
  return data;
};

const pad = (n) => String(n).padStart(2, '0');

/** 로컬 시간 기준 'moneun-YYYYMMDD-HHmmss-16x.png' */
export const makeFileName = (date, scale) => {
  const ymd = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const hms = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `moneun-${ymd}-${hms}-${scale}x.png`;
};
