// 규칙 테스트: node apps/merge-tiles/game.test.js
import assert from 'node:assert/strict';
import { slideLine, move, addRandomTile, canMove, newGame, maxTile } from './game.js';

let passed = 0;
const test = (name, fn) => {
  fn();
  passed += 1;
  console.log(`통과: ${name}`);
};

/** 정해진 값을 차례로 돌려주는 난수 */
const seq = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

test('[2,2,2,2] → [4,4,0,0], +8', () => {
  const r = slideLine([2, 2, 2, 2]);
  assert.deepEqual(r.line, [4, 4, 0, 0]);
  assert.equal(r.gained, 8);
  assert.deepEqual(r.merged, [true, true, false, false]);
});

test('[4,4,8,0] → [8,8,0,0] (16 아님), +8', () => {
  const r = slideLine([4, 4, 8, 0]);
  assert.deepEqual(r.line, [8, 8, 0, 0]);
  assert.equal(r.gained, 8);
});

test('[2,2,4,0] → [4,4,0,0]', () => {
  assert.deepEqual(slideLine([2, 2, 4, 0]).line, [4, 4, 0, 0]);
});

test('[2,0,2,4] → [4,4,0,0]', () => {
  assert.deepEqual(slideLine([2, 0, 2, 4]).line, [4, 4, 0, 0]);
});

test('[8,0,0,8] → [16,0,0,0]', () => {
  const r = slideLine([8, 0, 0, 8]);
  assert.deepEqual(r.line, [16, 0, 0, 0]);
  assert.equal(r.gained, 16);
});

test('[2,4,2,4] → 변화 없음', () => {
  const r = slideLine([2, 4, 2, 4]);
  assert.deepEqual(r.line, [2, 4, 2, 4]);
  assert.equal(r.moved, false);
  assert.equal(r.gained, 0);
  const b = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  assert.equal(move(b, 'left').moved, false);
});

test('[0,0,0,2] → [2,0,0,0]', () => {
  const r = slideLine([0, 0, 0, 2]);
  assert.deepEqual(r.line, [2, 0, 0, 0]);
  assert.equal(r.moved, true);
});

test('오른쪽 [2,2,2,0] → [0,0,2,4]', () => {
  const b = [2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const r = move(b, 'right');
  assert.deepEqual(r.board.slice(0, 4), [0, 0, 2, 4]);
  assert.equal(r.gained, 4);
  assert.equal(r.moved, true);
});

test('위/아래 이동은 열 기준', () => {
  const b = [
    2, 0, 0, 4,
    2, 0, 0, 0,
    0, 8, 0, 4,
    4, 8, 0, 2,
  ];
  assert.deepEqual(move(b, 'up').board, [
    4, 16, 0, 8,
    4, 0, 0, 2,
    0, 0, 0, 0,
    0, 0, 0, 0,
  ]);
  assert.deepEqual(move(b, 'down').board, [
    0, 0, 0, 0,
    0, 0, 0, 0,
    4, 0, 0, 8,
    4, 16, 0, 2,
  ]);
  assert.equal(move(b, 'up').gained, 4 + 16 + 8);
});

test('moves 정보: 출처와 도착, 합치기 표시', () => {
  const b = [2, 0, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const { moves } = move(b, 'left');
  assert.deepEqual(moves, [
    { from: 0, to: 0, merged: true },
    { from: 2, to: 0, merged: true },
    { from: 3, to: 1, merged: false },
  ]);
});

test('판이 안 바뀌는 이동: moved false, gained 0, 같은 판', () => {
  const b = [2, 4, 8, 16, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const r = move(b, 'left');
  assert.equal(r.moved, false);
  assert.equal(r.gained, 0);
  assert.deepEqual(r.board, b);
  // main.js는 moved가 false면 타일 생성·점수·되돌리기를 건드리지 않음
});

test('canMove: 꽉 찼지만 인접 같은 값 → true, 없으면 false', () => {
  const stuck = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  assert.equal(canMove(stuck), false);
  const horiz = stuck.slice();
  horiz[1] = 2;
  assert.equal(canMove(horiz), true);
  const vert = stuck.slice();
  vert[4] = 2;
  assert.equal(canMove(vert), true);
  const empty = stuck.slice();
  empty[15] = 0;
  assert.equal(canMove(empty), true);
});

test('고정 난수: 2(90%)/4(10%), 빈칸에만 생성', () => {
  const b = [2, 0, 4, 0, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8];
  const a = addRandomTile(b, seq(0, 0.89));
  assert.equal(a.index, 1);
  assert.equal(a.value, 2);
  const c = addRandomTile(b, seq(0.99, 0.9));
  assert.equal(c.index, 3);
  assert.equal(c.value, 4);
  for (let k = 0; k < 200; k += 1) {
    const r = addRandomTile(b);
    assert.ok(r.index === 1 || r.index === 3);
    assert.ok(r.value === 2 || r.value === 4);
  }
  const full = new Array(16).fill(2);
  assert.equal(addRandomTile(full), null);
});

test('newGame: 타일 2개, 고정 난수로 재현 가능', () => {
  const b = newGame(seq(0, 0.5));
  assert.equal(b.filter((v) => v !== 0).length, 2);
  assert.deepEqual(newGame(seq(0, 0.5)), b);
  assert.equal(b.length, 16);
});

test('maxTile', () => {
  assert.equal(maxTile([0, 2, 1024, 64, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 1024);
  assert.equal(maxTile(new Array(16).fill(0)), 0);
});

test('입력 배열 불변', () => {
  const line = [2, 2, 4, 0];
  const lineCopy = line.slice();
  slideLine(line);
  assert.deepEqual(line, lineCopy);

  const b = [2, 2, 0, 0, 0, 4, 4, 0, 0, 0, 0, 0, 8, 0, 0, 8];
  const bCopy = b.slice();
  for (const d of ['left', 'right', 'up', 'down']) move(b, d);
  addRandomTile(b);
  canMove(b);
  maxTile(b);
  assert.deepEqual(b, bCopy);
});

console.log(`\n${passed}개 테스트 모두 통과`);
