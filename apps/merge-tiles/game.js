// 숫자 포개기: 순수 게임 로직 (DOM 접근 없음, 입력 배열을 바꾸지 않음)

export const SIZE = 4;
const CELLS = SIZE * SIZE;

/**
 * 한 줄을 왼쪽(앞쪽)으로 밀어 합친다. 출처 위치도 함께 돌려준다(내부용).
 * sources[i]는 결과 i칸을 만든 원래 칸 번호들의 배열.
 */
function slideLineDetailed(line) {
  const tiles = [];
  line.forEach((value, i) => {
    if (value !== 0) tiles.push({ value, from: i });
  });

  const out = [];
  let gained = 0;
  let i = 0;
  while (i < tiles.length) {
    const cur = tiles[i];
    const next = tiles[i + 1];
    if (next && next.value === cur.value) {
      // 합쳐진 타일은 이번 이동에서 다시 합쳐지지 않으므로 두 칸 건너뜀
      const value = cur.value * 2;
      gained += value;
      out.push({ value, sources: [cur.from, next.from], merged: true });
      i += 2;
    } else {
      out.push({ value: cur.value, sources: [cur.from], merged: false });
      i += 1;
    }
  }

  const result = new Array(line.length).fill(0);
  const merged = new Array(line.length).fill(false);
  const sources = new Array(line.length).fill(null);
  out.forEach((t, idx) => {
    result[idx] = t.value;
    merged[idx] = t.merged;
    sources[idx] = t.sources;
  });
  const moved = result.some((v, idx) => v !== line[idx]);
  return { line: result, gained, merged, moved, sources };
}

/** 왼쪽 기준 한 줄 처리 */
export function slideLine(line) {
  const { line: result, gained, merged, moved } = slideLineDetailed(line);
  return { line: result, gained, merged, moved };
}

/** 방향별로 "앞쪽부터" 읽는 칸 번호 목록(줄 4개) */
function lineIndices(dir) {
  const lines = [];
  for (let k = 0; k < SIZE; k += 1) {
    const idx = [];
    for (let j = 0; j < SIZE; j += 1) {
      if (dir === 'left') idx.push(k * SIZE + j);
      else if (dir === 'right') idx.push(k * SIZE + (SIZE - 1 - j));
      else if (dir === 'up') idx.push(j * SIZE + k);
      else if (dir === 'down') idx.push((SIZE - 1 - j) * SIZE + k);
      else throw new Error(`알 수 없는 방향: ${dir}`);
    }
    lines.push(idx);
  }
  return lines;
}

/** 판 전체 이동. moves는 애니메이션용 타일 이동 정보 */
export function move(board, dir) {
  const next = board.slice();
  const moves = [];
  let gained = 0;

  for (const idx of lineIndices(dir)) {
    const values = idx.map((i) => board[i]);
    const res = slideLineDetailed(values);
    gained += res.gained;
    res.line.forEach((value, pos) => {
      next[idx[pos]] = value;
      const src = res.sources[pos];
      if (!src) return;
      for (const s of src) {
        moves.push({ from: idx[s], to: idx[pos], merged: res.merged[pos] });
      }
    });
  }

  const moved = next.some((v, i) => v !== board[i]);
  return { board: next, moved, gained, moves };
}

/** 빈칸 중 한 곳에 2(90%) 또는 4(10%)를 놓는다. 빈칸이 없으면 null */
export function addRandomTile(board, random = Math.random) {
  const empty = [];
  board.forEach((v, i) => {
    if (v === 0) empty.push(i);
  });
  if (empty.length === 0) return null;
  const index = empty[Math.min(empty.length - 1, Math.floor(random() * empty.length))];
  const value = random() < 0.9 ? 2 : 4;
  const next = board.slice();
  next[index] = value;
  return { board: next, index, value };
}

/** 더 움직일 수 있는지(빈칸 또는 인접한 같은 값) */
export function canMove(board) {
  for (let i = 0; i < CELLS; i += 1) {
    const v = board[i];
    if (v === 0) return true;
    const col = i % SIZE;
    if (col < SIZE - 1 && board[i + 1] === v) return true;
    if (i + SIZE < CELLS && board[i + SIZE] === v) return true;
  }
  return false;
}

/** 새 판: 빈 판에 타일 2개 */
export function newGame(random = Math.random) {
  let board = new Array(CELLS).fill(0);
  for (let n = 0; n < 2; n += 1) {
    const res = addRandomTile(board, random);
    if (res) board = res.board;
  }
  return board;
}

/** 판에서 가장 큰 값 */
export function maxTile(board) {
  return board.reduce((m, v) => (v > m ? v : m), 0);
}
