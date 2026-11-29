// 모눈 수첩: 격자 데이터 순수 로직 (DOM 접근 없음, 입력 불변)

export const SIZE = 16;
const COUNT = SIZE * SIZE;
const HEX6 = /^#[0-9a-f]{6}$/;

/** 빈 격자: 길이 256, 모두 null(투명) */
export const createGrid = () => new Array(COUNT).fill(null);

export const indexOf = (x, y) => y * SIZE + x;

export const inBounds = (x, y) =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export const getPixel = (grid, x, y) => (inBounds(x, y) ? grid[indexOf(x, y)] : null);

/** 여러 칸을 한 색으로 칠함. 바뀐 칸이 없으면 같은 배열 참조를 돌려줌 */
export const setPixels = (grid, points, color) => {
  let next = null;
  for (const { x, y } of points) {
    if (!inBounds(x, y)) continue;
    const i = indexOf(x, y);
    const source = next || grid;
    if (source[i] === color) continue;
    if (!next) next = grid.slice();
    next[i] = color;
  }
  return next || grid;
};

/** 4방향 채우기. 시작 칸과 같은 값(null 포함)으로 연결된 영역만 바꿈. 반복문 사용 */
export const floodFill = (grid, x, y, color) => {
  if (!inBounds(x, y)) return grid;
  const target = grid[indexOf(x, y)];
  if (target === color) return grid;
  const next = grid.slice();
  const stack = [indexOf(x, y)];
  next[stack[0]] = color;
  while (stack.length > 0) {
    const i = stack.pop();
    const cx = i % SIZE;
    const cy = (i - cx) / SIZE;
    const neighbors = [
      [cx - 1, cy],
      [cx + 1, cy],
      [cx, cy - 1],
      [cx, cy + 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (!inBounds(nx, ny)) continue;
      const ni = indexOf(nx, ny);
      if (next[ni] !== target) continue;
      next[ni] = color;
      stack.push(ni);
    }
  }
  return next;
};

/** 바뀐 칸 수 (채우기 안내용) */
export const countChanged = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) n += 1;
  }
  return n;
};

/** 브레젠험 직선: 양 끝 포함, 연속한 두 점은 체비쇼프 거리 1 */
export const linePoints = (x0, y0, x1, y1) => {
  const points = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    points.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return points;
};

export const isEmpty = (grid) => grid.every((v) => v === null);

/** #RGB / #RRGGBB(대소문자 무관) → 소문자 #rrggbb, 잘못되면 null */
export const normalizeColor = (str) => {
  if (typeof str !== 'string') return null;
  const s = str.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return HEX6.test(s) ? s : null;
};

const TOOLS = ['pencil', 'eraser', 'fill', 'picker'];
const SCALE_VALUES = [1, 8, 16, 32];

/** 저장 형식(v: 1)으로 직렬화 */
export const serialize = (state) =>
  JSON.stringify({
    v: 1,
    pixels: state.pixels,
    color: state.color,
    tool: state.tool,
    showGrid: state.showGrid,
    scale: state.scale,
    custom: state.custom ?? null,
  });

/** 저장 문자열 검증 후 상태로 복원. 하나라도 틀리면 null */
export const deserialize = (str) => {
  let data;
  try {
    data = JSON.parse(str);
  } catch (e) {
    return null;
  }
  if (!data || typeof data !== 'object' || data.v !== 1) return null;
  const { pixels, color, tool, showGrid, scale, custom } = data;
  if (!Array.isArray(pixels) || pixels.length !== COUNT) return null;
  if (!pixels.every((p) => p === null || (typeof p === 'string' && HEX6.test(p)))) return null;
  if (typeof color !== 'string' || !HEX6.test(color)) return null;
  if (!TOOLS.includes(tool)) return null;
  if (typeof showGrid !== 'boolean') return null;
  if (!SCALE_VALUES.includes(scale)) return null;
  if (!(custom === null || (typeof custom === 'string' && HEX6.test(custom)))) return null;
  return { v: 1, pixels: pixels.slice(), color, tool, showGrid, scale, custom };
};
