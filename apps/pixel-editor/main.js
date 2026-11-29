// 모눈 수첩: 화면 (캔버스 그리기, 입력, 팔레트, 저장, 테마)
import {
  SIZE, createGrid, indexOf, getPixel, setPixels, floodFill, linePoints,
  isEmpty, normalizeColor, serialize, deserialize, countChanged,
} from './pixels.js';
import { createHistory, pushState, undo, redo, canUndo, canRedo } from './history.js';
import { toRGBA, makeFileName, SCALES, DEFAULT_SCALE } from './png.js';
import { PALETTE, colorName, inPalette, markColor } from './palette.js';

const STORAGE_KEY = 'pixel-editor:state';
const TOOL_NAMES = { pencil: '연필', eraser: '지우개', fill: '채우기', picker: '스포이트' };
const DEFAULT_COLOR = PALETTE[0].hex;

// ---------- 요소 ----------
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const wrap = document.getElementById('canvas-wrap');
const toolButtons = [...document.querySelectorAll('[data-tool]')];
const undoBtn = document.getElementById('undo');
const redoBtn = document.getElementById('redo');
const paletteEl = document.getElementById('palette');
const addSwatch = document.getElementById('swatch-add');
const customInput = document.getElementById('custom-input');
const currentSwatch = document.getElementById('current-swatch');
const currentName = document.getElementById('current-name');
const currentHex = document.getElementById('current-hex');
const eraserBadge = document.getElementById('eraser-badge');
const gridToggle = document.getElementById('grid-toggle');
const clearBtn = document.getElementById('clear');
const scaleInputs = [...document.querySelectorAll('input[name="scale"]')];
const scaleSize = document.getElementById('scale-size');
const saveBtn = document.getElementById('save');
const iosNote = document.getElementById('ios-note');
const help = document.getElementById('help');
const live = document.getElementById('live');

// ---------- 상태 ----------
const state = {
  history: createHistory(createGrid()),
  stroke: null, // { kind: 'pointer'|'keys', grid, last, pointerId }
  tool: 'pencil',
  color: DEFAULT_COLOR,
  custom: null,
  showGrid: true,
  scale: DEFAULT_SCALE,
  cursor: { x: 0, y: 0 },
  hover: null,
};

/** 지금 화면에 보일 그림 (획 중이면 작업용 배열) */
const workingGrid = () => state.stroke?.grid ?? state.history.present;

// ---------- 저장소 ----------
const load = () => {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return;
  }
  if (!raw) return;
  const saved = deserialize(raw);
  if (!saved) return; // 손상된 값이면 빈 판으로 시작
  state.history = createHistory(saved.pixels);
  state.color = saved.color;
  state.tool = saved.tool;
  state.showGrid = saved.showGrid;
  state.scale = saved.scale;
  state.custom = saved.custom;
};

const save = () => {
  try {
    localStorage.setItem(STORAGE_KEY, serialize({
      pixels: state.history.present,
      color: state.color,
      tool: state.tool,
      showGrid: state.showGrid,
      scale: state.scale,
      custom: state.custom,
    }));
  } catch (e) {
    // 저장할 수 없으면 메모리에서만 동작
  }
};

// ---------- 안내 (aria-live) ----------
let liveToggle = false;
const announce = (text) => {
  // 같은 문구가 이어져도 다시 읽히도록 끝에 보이지 않는 공백을 번갈아 붙임
  liveToggle = !liveToggle;
  live.textContent = liveToggle ? text : `${text} `;
};

const cellLabel = (x, y) => `${y + 1}행 ${x + 1}열`;
const cellColorLabel = (hex) => (hex === null ? '빈 칸' : colorName(hex));

// ---------- 캔버스 크기와 색 ----------
let dpr = 1;
let colors = {};

const readColors = () => {
  const cs = getComputedStyle(document.documentElement);
  const get = (name) => cs.getPropertyValue(name).trim();
  colors = {
    checkerA: get('--checker-a'),
    checkerB: get('--checker-b'),
    grid: get('--grid-line'),
    gridMajor: get('--grid-line-major'),
    cursor: get('--cursor'),
    bg: get('--bg'),
    text: get('--text'),
  };
};

const resize = () => {
  // 사용 가능한 폭에서 테두리 2px를 빼고 16의 배수로 내림 → 칸 크기 정수 px
  const available = wrap.clientWidth - 2;
  const cell = Math.min(32, Math.max(16, Math.floor(available / SIZE)));
  const display = cell * SIZE;
  canvas.style.width = `${display + 2}px`;
  canvas.style.height = `${display + 2}px`;
  dpr = window.devicePixelRatio || 1;
  const px = Math.round(display * dpr);
  if (canvas.width !== px || canvas.height !== px) {
    canvas.width = px;
    canvas.height = px;
  }
  scheduleRender();
};

// ---------- 그리기 ----------
let frame = 0;
// 마우스로 포커스한 뒤 키보드를 쓰기 시작해도 격자 커서가 보이도록 기억
let keyboardMode = false;

const matchesFocusVisible = () => {
  try {
    return canvas.matches(':focus-visible');
  } catch (e) {
    return false;
  }
};
const scheduleRender = () => {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    render();
  });
};

/** 칸 경계를 기기 픽셀 정수 좌표로 (분수 배율에서도 선이 흐려지지 않게) */
const edge = (i) => Math.round((i * canvas.width) / SIZE);

/** 칸 안쪽에 두께 t의 사각 테두리 (fillRect 4개라 선명함) */
const ringRect = (x0, y0, x1, y1, t, color) => {
  ctx.fillStyle = color;
  ctx.fillRect(x0, y0, x1 - x0, t);
  ctx.fillRect(x0, y1 - t, x1 - x0, t);
  ctx.fillRect(x0, y0 + t, t, y1 - y0 - 2 * t);
  ctx.fillRect(x1 - t, y0 + t, t, y1 - y0 - 2 * t);
};

const render = () => {
  const grid = workingGrid();
  const w = canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, w);

  // 1. 칸: 빈 칸은 4등분 체커보드, 색 칸은 전체 칠하기
  for (let y = 0; y < SIZE; y += 1) {
    const y0 = edge(y);
    const y1 = edge(y + 1);
    for (let x = 0; x < SIZE; x += 1) {
      const x0 = edge(x);
      const x1 = edge(x + 1);
      const hex = grid[indexOf(x, y)];
      if (hex === null) {
        const mx = Math.round((x0 + x1) / 2);
        const my = Math.round((y0 + y1) / 2);
        ctx.fillStyle = colors.checkerA;
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.fillStyle = colors.checkerB;
        ctx.fillRect(mx, y0, x1 - mx, my - y0);
        ctx.fillRect(x0, my, mx - x0, y1 - my);
      } else {
        ctx.fillStyle = hex;
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
  }

  // 2. 격자선 (화면 전용, 바깥 테두리는 CSS가 그림)
  const line = Math.max(1, Math.round(dpr));
  if (state.showGrid) {
    for (let i = 1; i < SIZE; i += 1) {
      const p = edge(i) - Math.floor(line / 2);
      ctx.fillStyle = i === SIZE / 2 ? colors.gridMajor : colors.grid;
      ctx.fillRect(p, 0, line, w);
      ctx.fillRect(0, p, w, line);
    }
  }

  // 3. 마우스 호버 미리보기
  if (state.hover) {
    const { x, y } = state.hover;
    // 이중선(--text 바깥 + --bg 안쪽): 어떤 칸 색 위에서도 둘 중 하나는 3:1 이상
    const x0 = edge(x);
    const y0 = edge(y);
    const x1 = edge(x + 1);
    const y1 = edge(y + 1);
    ringRect(x0, y0, x1, y1, line, colors.text);
    ringRect(x0 + line, y0 + line, x1 - line, y1 - line, line, colors.bg);
  }

  // 4. 키보드 격자 커서: 바깥 2px 강조색 + 1px 배경색 + 1px 글자색 3중선
  //    (팔레트 16색·체커보드 어느 칸 위에서도 셋 중 하나는 3:1 이상)
  if (document.activeElement === canvas && (keyboardMode || matchesFocusVisible())) {
    const { x, y } = state.cursor;
    const x0 = edge(x);
    const y0 = edge(y);
    const x1 = edge(x + 1);
    const y1 = edge(y + 1);
    const outer = Math.max(2, Math.round(2 * dpr));
    ringRect(x0, y0, x1, y1, outer, colors.cursor);
    ringRect(x0 + outer, y0 + outer, x1 - outer, y1 - outer, line, colors.bg);
    ringRect(x0 + outer + line, y0 + outer + line, x1 - outer - line, y1 - outer - line, line, colors.text);
  }
};

// ---------- 기록 ----------
const updateHistoryButtons = () => {
  undoBtn.disabled = !canUndo(state.history);
  redoBtn.disabled = !canRedo(state.history);
};

/** 새 그림을 한 단계로 기록 (같으면 무시) */
const commitGrid = (grid) => {
  const before = state.history;
  state.history = pushState(state.history, grid);
  updateHistoryButtons();
  scheduleRender();
  if (state.history !== before) save();
  return state.history !== before;
};

/** 진행 중인 획을 확정 (취소가 아니라 확정) */
const finishStroke = () => {
  if (!state.stroke) return;
  const { grid } = state.stroke;
  state.stroke = null;
  commitGrid(grid);
};

const doUndo = (fromKey) => {
  finishStroke();
  if (!canUndo(state.history)) {
    if (fromKey) announce('되돌릴 것이 없어요');
    return;
  }
  state.history = undo(state.history);
  updateHistoryButtons();
  scheduleRender();
  save();
  announce('되돌림');
};

const doRedo = (fromKey) => {
  finishStroke();
  if (!canRedo(state.history)) {
    if (fromKey) announce('다시 할 것이 없어요');
    return;
  }
  state.history = redo(state.history);
  updateHistoryButtons();
  scheduleRender();
  save();
  announce('다시 함');
};

// ---------- 도구·색 ----------
const updateToolUI = () => {
  for (const btn of toolButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.tool === state.tool));
  }
  eraserBadge.hidden = state.tool !== 'eraser';
};

const setTool = (tool, { announceIt = false } = {}) => {
  if (state.stroke?.kind === 'keys') finishStroke();
  state.tool = tool;
  updateToolUI();
  save();
  if (announceIt) announce(TOOL_NAMES[tool]);
};

/** 견본 목록 순서: 기본 16색 + (있으면) 사용자 색 */
const swatchColors = () => {
  const list = PALETTE.map((c) => c.hex);
  // 예전에 저장된 값이 팔레트 색과 같아도 순환이 멈추지 않도록 중복은 뺌
  if (state.custom && !list.includes(state.custom)) list.push(state.custom);
  return list;
};

const CHECK_SVG = '<svg class="swatch-check" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

const makeSwatch = (hex, label, isCustom) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'swatch';
  btn.dataset.hex = hex;
  if (isCustom) btn.dataset.custom = 'true';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.innerHTML = CHECK_SVG;
  // 견본 바탕과 체크 색은 그림 데이터에서 나옴 (UI 토큰 규칙의 예외)
  btn.style.backgroundColor = hex;
  btn.style.color = markColor(hex);
  btn.setAttribute('aria-pressed', 'false');
  return btn;
};

const paletteButtons = PALETTE.map((c) => makeSwatch(c.hex, `${c.name} ${c.hex}`, false));
let customButton = null;

const buildPalette = () => {
  for (const btn of paletteButtons) paletteEl.insertBefore(btn, addSwatch);
};

const updateCustomSwatch = () => {
  if (customButton) {
    customButton.remove();
    customButton = null;
  }
  if (state.custom && !inPalette(state.custom)) {
    customButton = makeSwatch(state.custom, `직접 고른 색 ${state.custom}`, true);
    paletteEl.insertBefore(customButton, addSwatch);
    customInput.value = state.custom;
  }
};

const updateColorUI = () => {
  const usingCustom = !inPalette(state.color);
  for (const btn of paletteEl.querySelectorAll('.swatch[data-hex]')) {
    const selected = btn.dataset.custom === 'true'
      ? usingCustom && btn.dataset.hex === state.color
      : btn.dataset.hex === state.color;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', String(selected));
  }
  currentSwatch.style.backgroundColor = state.color;
  currentName.textContent = colorName(state.color);
  currentHex.textContent = state.color;
};

/** 현재 색 바꾸기. 지우개·스포이트였다면 연필로 돌아감 */
const setColor = (hex, { announceIt = false, persist = true } = {}) => {
  state.color = hex;
  if (!inPalette(hex) && state.custom !== hex) {
    state.custom = hex;
    updateCustomSwatch();
  }
  if (state.tool === 'eraser' || state.tool === 'picker') setTool('pencil');
  updateColorUI();
  if (persist) save();
  if (announceIt) announce(`색: ${colorName(hex)}`);
};

const cycleColor = (step) => {
  const list = swatchColors();
  const i = list.indexOf(state.color);
  const next = list[((i < 0 ? (step > 0 ? -1 : 0) : i) + step + list.length) % list.length];
  setColor(next, { announceIt: true });
};

// ---------- 그리기 동작 ----------
/** 스포이트: 색을 집고 연필로, 빈 칸이면 지우개로 */
const pickAt = (x, y, fromKey) => {
  const hex = getPixel(workingGrid(), x, y);
  if (hex === null) {
    setTool('eraser');
    if (fromKey) announce('빈 칸, 지우개로 전환');
    return;
  }
  setColor(hex);
  setTool('pencil');
  if (fromKey) announce(`${colorName(hex)} 선택, 연필로 전환`);
};

const fillAt = (x, y, fromKey) => {
  const before = state.history.present;
  const next = floodFill(before, x, y, state.color);
  if (next === before) {
    if (fromKey) announce('이미 같은 색이에요');
    return;
  }
  const count = countChanged(before, next);
  commitGrid(next);
  if (fromKey) announce(`${count}칸 채움`);
};

const paintColor = () => (state.tool === 'eraser' ? null : state.color);

// ---------- 포인터 ----------
const cellFromEvent = (e) => {
  const rect = canvas.getBoundingClientRect();
  // 테두리 1px를 뺀 안쪽 영역 기준
  const inner = rect.width - 2;
  const rx = (e.clientX - rect.left - 1) / inner;
  const ry = (e.clientY - rect.top - 1) / inner;
  const clamp = (v) => Math.min(SIZE - 1, Math.max(0, Math.floor(v * SIZE)));
  return { x: clamp(rx), y: clamp(ry), inside: rx >= 0 && rx < 1 && ry >= 0 && ry < 1 };
};

const sameCell = (a, b) => a && b && a.x === b.x && a.y === b.y;

canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  keyboardMode = false;
  finishStroke();
  const cell = cellFromEvent(e);
  state.cursor = { x: cell.x, y: cell.y };

  if (state.tool === 'fill') {
    fillAt(cell.x, cell.y, false);
    return;
  }
  if (state.tool === 'picker') {
    pickAt(cell.x, cell.y, false);
    scheduleRender();
    return;
  }
  state.stroke = {
    kind: 'pointer',
    pointerId: e.pointerId,
    last: { x: cell.x, y: cell.y },
    grid: setPixels(state.history.present, [cell], paintColor()),
  };
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) {
    // 캡처를 못 하면 캔버스 밖에서 손을 떼도 획이 확정되도록 window에서 받음
    const onEnd = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      endPointer(ev);
    };
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  }
  scheduleRender();
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') {
    const cell = cellFromEvent(e);
    const hover = cell.inside ? { x: cell.x, y: cell.y } : null;
    const unchanged = hover === null ? state.hover === null : sameCell(hover, state.hover);
    if (!unchanged) {
      state.hover = hover;
      scheduleRender();
    }
  }
  const stroke = state.stroke;
  if (!stroke || stroke.kind !== 'pointer' || stroke.pointerId !== e.pointerId) return;
  const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
  const list = events.length > 0 ? events : [e];
  const color = paintColor();
  for (const ev of list) {
    const cell = cellFromEvent(ev);
    if (sameCell(cell, stroke.last)) continue;
    const points = linePoints(stroke.last.x, stroke.last.y, cell.x, cell.y);
    stroke.grid = setPixels(stroke.grid, points, color);
    stroke.last = { x: cell.x, y: cell.y };
  }
  state.cursor = { ...stroke.last };
  scheduleRender();
});

const endPointer = (e) => {
  const stroke = state.stroke;
  if (!stroke || stroke.kind !== 'pointer' || stroke.pointerId !== e.pointerId) return;
  finishStroke();
};

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('lostpointercapture', endPointer);
canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'mouse' && state.hover) {
    state.hover = null;
    scheduleRender();
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('focus', scheduleRender);
canvas.addEventListener('blur', () => {
  keyboardMode = false;
  if (state.stroke?.kind === 'keys') finishStroke();
  scheduleRender();
});

// ---------- 키보드: 그림판 위 ----------
const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const announceCursor = () => {
  const { x, y } = state.cursor;
  announce(`${cellLabel(x, y)}, ${cellColorLabel(getPixel(workingGrid(), x, y))}`);
};

/** 커서 칸에 현재 도구 적용 (스페이스/엔터) */
const applyAtCursor = () => {
  finishStroke();
  const { x, y } = state.cursor;
  if (state.tool === 'fill') {
    fillAt(x, y, true);
  } else if (state.tool === 'picker') {
    pickAt(x, y, true);
  } else {
    const next = setPixels(state.history.present, [{ x, y }], paintColor());
    commitGrid(next);
    announce(`${cellLabel(x, y)} ${state.tool === 'eraser' ? '지움' : '칠함'}`);
  }
  scheduleRender();
};

canvas.addEventListener('keydown', (e) => {
  if (e.altKey || e.isComposing) return;
  const mod = e.ctrlKey || e.metaKey;
  const { x, y } = state.cursor;
  if (!keyboardMode && e.key !== 'Tab') {
    keyboardMode = true;
    scheduleRender();
  }

  if (ARROWS[e.key] && !mod) {
    e.preventDefault();
    const [dx, dy] = ARROWS[e.key];
    const nx = Math.min(SIZE - 1, Math.max(0, x + dx));
    const ny = Math.min(SIZE - 1, Math.max(0, y + dy));
    const moved = nx !== x || ny !== y;
    state.cursor = { x: nx, y: ny };
    const painting = e.shiftKey && (state.tool === 'pencil' || state.tool === 'eraser');
    if (painting && moved) {
      // Shift를 누르는 동안의 연속 칠하기는 한 묶음으로 기록
      if (!state.stroke) {
        state.stroke = { kind: 'keys', grid: state.history.present, last: { x, y } };
      }
      state.stroke.grid = setPixels(state.stroke.grid, [{ x: nx, y: ny }], paintColor());
      state.stroke.last = { x: nx, y: ny };
      announce(`${cellLabel(nx, ny)} ${state.tool === 'eraser' ? '지움' : '칠함'}`);
    } else {
      announceCursor();
    }
    scheduleRender();
    return;
  }

  if ((e.key === 'Home' || e.key === 'End') && !e.shiftKey) {
    e.preventDefault();
    const start = e.key === 'Home';
    if (mod) {
      state.cursor = start ? { x: 0, y: 0 } : { x: SIZE - 1, y: SIZE - 1 };
    } else {
      state.cursor = { x: start ? 0 : SIZE - 1, y };
    }
    announceCursor();
    scheduleRender();
    return;
  }

  if ((e.key === ' ' || e.key === 'Enter') && !mod) {
    e.preventDefault();
    applyAtCursor();
  }
});

document.addEventListener('keyup', (e) => {
  if (e.key === 'Shift' && state.stroke?.kind === 'keys') finishStroke();
});

// ---------- 키보드: 전역 단축키 ----------
const NON_TEXT_INPUTS = ['checkbox', 'radio', 'button', 'submit', 'reset'];

/** 글자·색 입력 요소 (여기서는 모든 단축키를 무시) */
const isTypingTarget = (el) =>
  el instanceof HTMLElement &&
  ((el.tagName === 'INPUT' && !NON_TEXT_INPUTS.includes(el.type)) ||
    el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

/** 체크박스·라디오 등: 한 글자 단축키만 무시하고 Ctrl/Cmd 조합은 처리 */
const isFormControl = (el) => el instanceof HTMLElement && el.tagName === 'INPUT';

document.addEventListener('keydown', (e) => {
  if (e.isComposing || isTypingTarget(e.target)) return;
  const mod = e.ctrlKey || e.metaKey;

  if (mod && !e.altKey) {
    if (e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey) doRedo(true);
      else doUndo(true);
    } else if (e.code === 'KeyY' && e.ctrlKey) {
      e.preventDefault();
      doRedo(true);
    } else if (e.code === 'KeyS') {
      e.preventDefault();
      if (!e.repeat) savePng();
    }
    return;
  }
  if (mod || e.altKey || isFormControl(e.target)) return;

  switch (e.code) {
    case 'KeyB':
    case 'KeyP':
      setTool('pencil', { announceIt: true });
      break;
    case 'KeyE':
      setTool('eraser', { announceIt: true });
      break;
    case 'KeyF':
      setTool('fill', { announceIt: true });
      break;
    case 'KeyI':
      setTool('picker', { announceIt: true });
      break;
    case 'KeyG':
      if (e.repeat) return;
      setShowGrid(!state.showGrid);
      announce(state.showGrid ? '격자선 켬' : '격자선 끔');
      break;
    case 'BracketLeft':
      cycleColor(-1);
      break;
    case 'BracketRight':
      cycleColor(1);
      break;
    default:
      return;
  }
  e.preventDefault();
});

// ---------- 버튼·입력 ----------
for (const btn of toolButtons) {
  btn.addEventListener('click', () => setTool(btn.dataset.tool));
}
undoBtn.addEventListener('click', () => doUndo(false));
redoBtn.addEventListener('click', () => doRedo(false));

paletteEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.swatch[data-hex]');
  if (btn) setColor(btn.dataset.hex);
});

// 색 직접 고르기: input에서 즉시 반영, change에서 저장
customInput.addEventListener('input', () => {
  const hex = normalizeColor(customInput.value);
  if (!hex) return;
  // 팔레트에 있는 색이면 사용자 색 칸에 중복으로 넣지 않음 (setColor가 팔레트 밖 색만 custom에 넣음)
  setColor(hex, { persist: false });
});
customInput.addEventListener('change', () => {
  const hex = normalizeColor(customInput.value);
  if (hex) setColor(hex);
  save();
});

const setShowGrid = (on) => {
  state.showGrid = on;
  gridToggle.checked = on;
  scheduleRender();
  save();
};
gridToggle.addEventListener('change', () => setShowGrid(gridToggle.checked));

clearBtn.addEventListener('click', () => {
  finishStroke();
  if (isEmpty(state.history.present)) return;
  commitGrid(createGrid());
  announce('전체 지웠습니다. 되돌리기로 복구할 수 있어요');
});

const updateScaleUI = () => {
  const px = SIZE * state.scale;
  scaleSize.textContent = `${px} × ${px} px`;
  for (const input of scaleInputs) input.checked = Number(input.value) === state.scale;
};
for (const input of scaleInputs) {
  input.addEventListener('change', () => {
    const value = Number(input.value);
    if (!SCALES.includes(value)) return;
    state.scale = value;
    updateScaleUI();
    save();
  });
}

// ---------- PNG 저장 ----------
const triggerDownload = (href, name) => {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
};

function savePng() {
  finishStroke();
  const grid = state.history.present;
  const scale = state.scale;
  const px = SIZE * scale;
  // 화면 캔버스와 별개인 오프스크린 캔버스에 정수 배 복제 데이터를 그대로 넣음 (보간 없음)
  const out = document.createElement('canvas');
  out.width = px;
  out.height = px;
  const octx = out.getContext('2d');
  octx.putImageData(new ImageData(toRGBA(grid, scale), px, px), 0, 0);
  const name = makeFileName(new Date(), scale);
  const message = isEmpty(grid) ? `빈 그림을 저장했습니다 (${px}×${px})` : `PNG로 저장했습니다 (${px}×${px})`;

  const fallback = () => {
    triggerDownload(out.toDataURL('image/png'), name);
    announce(message);
  };

  if (typeof out.toBlob !== 'function') {
    fallback();
    return;
  }
  out.toBlob((blob) => {
    if (!blob) {
      fallback();
      return;
    }
    const url = URL.createObjectURL(blob);
    triggerDownload(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce(message);
  }, 'image/png');
}
saveBtn.addEventListener('click', savePng);

const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
iosNote.hidden = !isIOS;

// ---------- 테마 토글 (블로그 theme.js와 같은 로직) ----------
(() => {
  const root = document.documentElement;
  const button = document.querySelector('.theme-toggle');
  const media = window.matchMedia('(prefers-color-scheme: dark)');

  /** 지금 화면에 적용된 테마 */
  const current = () => root.getAttribute('data-theme') || (media.matches ? 'dark' : 'light');

  const updateLabel = () => {
    if (!button) return;
    const label = current() === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환';
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  };

  button?.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch (e) {
      // 저장소를 쓸 수 없어도 현재 페이지에서는 전환됨
    }
    updateLabel();
  });

  // 테마가 바뀌면 캔버스 색(체커보드·격자선·커서)을 다시 읽어 다시 그림
  const repaint = () => {
    readColors();
    scheduleRender();
  };
  media.addEventListener('change', () => {
    updateLabel();
    repaint();
  });
  new MutationObserver(repaint).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  updateLabel();
})();

// ---------- 시작 ----------
load();
buildPalette();
updateCustomSwatch();
updateToolUI();
updateColorUI();
updateScaleUI();
updateHistoryButtons();
gridToggle.checked = state.showGrid;
if (window.matchMedia('(min-width: 768px)').matches) help.open = true;
readColors();

if (typeof ResizeObserver === 'function') {
  new ResizeObserver(resize).observe(wrap);
}
// 브라우저 확대/축소로 devicePixelRatio가 바뀌는 경우도 다시 맞춤
window.addEventListener('resize', resize);
resize();
