// 순수 로직 테스트: node apps/pixel-editor/logic.test.js
import assert from 'node:assert/strict';
import {
  SIZE, createGrid, indexOf, getPixel, setPixels, floodFill, linePoints,
  isEmpty, normalizeColor, serialize, deserialize,
} from './pixels.js';
import { createHistory, pushState, undo, redo, canUndo, canRedo } from './history.js';
import { toRGBA, hexToRgb, makeFileName, SCALES, DEFAULT_SCALE } from './png.js';
import { PALETTE, colorName, isLight, markColor, contrastRatio } from './palette.js';

let passed = 0;
const test = (name, fn) => {
  fn();
  passed += 1;
  console.log(`통과: ${name}`);
};

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

test('createGrid: 길이 256, 모두 null', () => {
  const g = createGrid();
  assert.equal(g.length, 256);
  assert.ok(g.every((v) => v === null));
  assert.ok(isEmpty(g));
});

for (const [x0, y0, x1, y1] of [[0, 0, 5, 2], [5, 2, 0, 0], [0, 0, 0, 7], [3, 3, 3, 3], [15, 0, 0, 15], [2, 9, 7, 1]]) {
  test(`linePoints(${x0},${y0},${x1},${y1})`, () => {
    const pts = linePoints(x0, y0, x1, y1);
    assert.deepEqual(pts[0], { x: x0, y: y0 });
    assert.deepEqual(pts[pts.length - 1], { x: x1, y: y1 });
    for (let i = 1; i < pts.length; i += 1) assert.equal(cheb(pts[i - 1], pts[i]), 1);
    const keys = new Set(pts.map((p) => `${p.x},${p.y}`));
    assert.equal(keys.size, pts.length);
    assert.equal(pts.length, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) + 1);
  });
}

test('setPixels: 범위 밖 무시, 변화 없으면 같은 참조, 입력 불변', () => {
  const g = createGrid();
  const frozen = Object.freeze(g.slice());
  const a = setPixels(frozen, [{ x: 1, y: 1 }, { x: -1, y: 0 }, { x: 16, y: 3 }], '#2b2722');
  assert.notEqual(a, frozen);
  assert.equal(a[indexOf(1, 1)], '#2b2722');
  assert.equal(a.filter((v) => v !== null).length, 1);
  assert.ok(frozen.every((v) => v === null));
  assert.equal(setPixels(a, [{ x: 1, y: 1 }], '#2b2722'), a);
  assert.equal(setPixels(a, [{ x: 20, y: 20 }], '#2b2722'), a);
  assert.equal(setPixels(a, [], null), a);
});

test('floodFill: 빈 판 전체 → 256칸', () => {
  const g = floodFill(createGrid(), 4, 7, '#a4532c');
  assert.equal(g.filter((v) => v === '#a4532c').length, 256);
});

test('floodFill: 닫힌 고리 안쪽만, 대각선 틈으로 새지 않음', () => {
  // 3..7 사각 테두리
  let g = createGrid();
  const ring = [];
  for (let i = 3; i <= 7; i += 1) ring.push({ x: i, y: 3 }, { x: i, y: 7 }, { x: 3, y: i }, { x: 7, y: i });
  g = setPixels(g, ring, '#2b2722');
  const filled = floodFill(g, 5, 5, '#e0b23c');
  assert.equal(filled.filter((v) => v === '#e0b23c').length, 9);
  assert.equal(getPixel(filled, 0, 0), null);
  // 대각선으로만 이어진 벽: (0,1),(1,0) → (0,0)은 막혀야 함
  let d = setPixels(createGrid(), [{ x: 0, y: 1 }, { x: 1, y: 0 }], '#2b2722');
  d = floodFill(d, 5, 5, '#3f8f8a');
  assert.equal(getPixel(d, 0, 0), null);
  assert.equal(d.filter((v) => v === '#3f8f8a').length, 253);
});

test('floodFill: 다른 색 경계에서 멈춤, 색 영역 → null, 같은 색이면 같은 참조, 입력 불변', () => {
  let g = setPixels(createGrid(), [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }], '#d9533c');
  g = setPixels(g, [{ x: 3, y: 0 }], '#34508a');
  const before = g.slice();
  const erased = floodFill(g, 0, 0, null);
  assert.equal(getPixel(erased, 2, 0), null);
  assert.equal(getPixel(erased, 3, 0), '#34508a');
  assert.deepEqual(g, before);
  assert.equal(floodFill(g, 0, 0, '#d9533c'), g);
  assert.equal(floodFill(createGrid(), 0, 0, null).length, 256);
});

test('floodFill: 큰 영역 지그재그에서도 스택 넘침 없음', () => {
  let g = createGrid();
  for (let y = 1; y < SIZE; y += 2) {
    const gap = (y % 4 === 1) ? SIZE - 1 : 0;
    const pts = [];
    for (let x = 0; x < SIZE; x += 1) if (x !== gap) pts.push({ x, y });
    g = setPixels(g, pts, '#2b2722');
  }
  const f = floodFill(g, 0, 0, '#9cbf4a');
  assert.equal(f.filter((v) => v === '#9cbf4a').length, g.filter((v) => v === null).length);
});

test('history: 50단계 초과 시 오래된 것 버림', () => {
  let h = createHistory(createGrid());
  for (let i = 0; i < 60; i += 1) h = pushState(h, setPixels(createGrid(), [{ x: i % 16, y: Math.floor(i / 16) }], '#2b2722'));
  assert.equal(h.past.length, 50);
  let n = 0;
  while (canUndo(h)) { h = undo(h); n += 1; }
  assert.equal(n, 50);
  assert.equal(h.present[indexOf(9, 0)], '#2b2722');
});

test('history: 새 push 후 future 비움, 같은 상태 무시, undo→redo 동일, 경계 무동작', () => {
  const a = createGrid();
  const b = setPixels(a, [{ x: 0, y: 0 }], '#2b2722');
  const c = setPixels(b, [{ x: 1, y: 0 }], '#2b2722');
  let h = createHistory(a);
  assert.equal(undo(h), h);
  assert.equal(redo(h), h);
  h = pushState(h, b);
  h = pushState(h, c);
  assert.equal(pushState(h, c), h);
  assert.equal(pushState(h, c.slice()), h);
  const u = undo(h);
  assert.equal(u.present, b);
  assert.ok(canRedo(u));
  assert.deepEqual(redo(u).present, c);
  assert.equal(redo(h), h);
  const n = pushState(u, setPixels(b, [{ x: 5, y: 5 }], '#a4532c'));
  assert.equal(n.future.length, 0);
  assert.equal(h.past.length, 2);
});

test('toRGBA: 16배 블록 복제, 투명 알파 0, 색 알파 255', () => {
  const g = setPixels(createGrid(), [{ x: 3, y: 5 }], '#a4532c');
  const d = toRGBA(g, 16);
  assert.equal(d.length, 256 * 256 * 4);
  const [r, gg, b] = hexToRgb('#a4532c');
  for (let py = 0; py < 256; py += 1) {
    for (let px = 0; px < 256; px += 1) {
      const i = (py * 256 + px) * 4;
      const inside = px >= 48 && px <= 63 && py >= 80 && py <= 95;
      if (inside) assert.deepEqual([d[i], d[i + 1], d[i + 2], d[i + 3]], [r, gg, b, 255]);
      else assert.deepEqual([d[i], d[i + 1], d[i + 2], d[i + 3]], [0, 0, 0, 0]);
    }
  }
  assert.equal(toRGBA(g, 1).length, 1024);
  assert.throws(() => toRGBA(g, 0));
  assert.throws(() => toRGBA(g, 1.5));
  assert.deepEqual(SCALES, [1, 8, 16, 32]);
  assert.equal(DEFAULT_SCALE, 16);
});

test('makeFileName: 0 채움', () => {
  assert.equal(makeFileName(new Date(2026, 0, 1, 9, 5, 3), 16), 'moneun-20260101-090503-16x.png');
  assert.equal(makeFileName(new Date(2026, 10, 29, 14, 30, 5), 32), 'moneun-20261129-143005-32x.png');
});

test('serialize/deserialize: 왕복과 잘못된 값', () => {
  const state = { pixels: setPixels(createGrid(), [{ x: 2, y: 2 }], '#7fb3d5'), color: '#2b2722', tool: 'pencil', showGrid: true, scale: 16, custom: null };
  const back = deserialize(serialize(state));
  assert.deepEqual(back, { v: 1, ...state });
  const base = JSON.parse(serialize(state));
  assert.equal(deserialize(JSON.stringify({ ...base, pixels: base.pixels.slice(1) })), null);
  assert.equal(deserialize(JSON.stringify({ ...base, pixels: ['red', ...base.pixels.slice(1)] })), null);
  assert.equal(deserialize(JSON.stringify({ ...base, pixels: ['#ABCDEF', ...base.pixels.slice(1)] })), null);
  assert.equal(deserialize(JSON.stringify({ ...base, v: 2 })), null);
  assert.equal(deserialize(JSON.stringify({ ...base, tool: 'brush' })), null);
  assert.equal(deserialize(JSON.stringify({ ...base, scale: 4 })), null);
  assert.equal(deserialize('{깨진'), null);
  assert.equal(deserialize('null'), null);
});

test('normalizeColor', () => {
  assert.equal(normalizeColor('#ABC'), '#aabbcc');
  assert.equal(normalizeColor('#A4532C'), '#a4532c');
  assert.equal(normalizeColor('a4532c'), null);
  assert.equal(normalizeColor('#12345'), null);
  assert.equal(normalizeColor(null), null);
});

test('palette: 16색, 이름, 밝기', () => {
  assert.equal(PALETTE.length, 16);
  assert.ok(PALETTE.every((c) => normalizeColor(c.hex) === c.hex));
  assert.equal(colorName('#a4532c'), '테라코타');
  assert.equal(colorName('#123456'), '직접 고른 색');
  assert.equal(isLight('#faf7f2'), true);
  assert.equal(isLight('#2b2722'), false);
  for (const c of PALETTE) assert.ok(contrastRatio(c.hex, markColor(c.hex)) >= 3.5, c.name);
  assert.equal(markColor('#f2a97e'), '#2b2722');
});

console.log(`\n${passed}개 테스트 모두 통과`);
