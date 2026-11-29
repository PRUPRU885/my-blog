// 숫자 포개기: 화면 그리기, 입력, 점수판, 저장소, 테마 토글, 음성 안내
import { SIZE, move, addRandomTile, canMove, newGame, maxTile } from './game.js';

const BEST_KEY = 'merge-tiles:best';
const MILESTONE = 1024;
const MOVE_MS = 110;
const GAIN_MS = 600;
const SWIPE_MIN = 30;

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const tilesEl = $('tiles');
const scoreEl = $('score');
const bestEl = $('best');
const gainEl = $('score-gain');
const liveEl = $('live');
const undoBtn = $('undo');
const newBtn = $('new-game');
const overOverlay = $('overlay-over');
const milestoneOverlay = $('overlay-milestone');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const fmt = (n) => n.toLocaleString('ko-KR');

// ---------- 저장소 (실패하면 메모리에서만 유지) ----------
const readBest = () => {
  try {
    const n = parseInt(localStorage.getItem(BEST_KEY) || '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (e) {
    return 0;
  }
};

const writeBest = (n) => {
  try {
    localStorage.setItem(BEST_KEY, String(n));
  } catch (e) {
    // 저장소를 쓸 수 없어도 이번 방문 동안은 메모리 값으로 유지
  }
};

// ---------- 상태 ----------
const state = {
  board: [],
  score: 0,
  best: readBest(),
  undoSnapshot: null,
  milestoneShown: false,
  over: false,
};

/** 화면 위 타일: 칸 번호 → { id, value, el } */
let tiles = new Map();
let nextId = 1;

/** 이동 애니메이션 뒤에 실행할 일(합친 타일·새 타일 그리기). 새 입력이 오면 즉시 실행 */
let pending = null;

const finishPending = () => {
  if (!pending) return;
  const { timer, fn } = pending;
  pending = null;
  clearTimeout(timer);
  fn();
};

const schedule = (fn) => {
  if (reducedMotion.matches) {
    fn();
    return;
  }
  pending = { fn, timer: setTimeout(finishPending, MOVE_MS) };
};

// ---------- 타일 그리기 ----------
const setPosition = (el, index) => {
  el.style.setProperty('--x', String(index % SIZE));
  el.style.setProperty('--y', String(Math.floor(index / SIZE)));
};

const createTile = (value, index, cls) => {
  const el = document.createElement('div');
  el.className = 'tile';
  el.dataset.value = value >= 2048 ? 'max' : String(value);
  el.dataset.digits = String(String(value).length);
  if (cls) el.classList.add(cls);
  const inner = document.createElement('span');
  inner.className = 'tile-inner';
  inner.textContent = String(value);
  el.append(inner);
  setPosition(el, index);
  tilesEl.append(el);
  const tile = { id: nextId++, value, el };
  tiles.set(index, tile);
  return tile;
};

/** 진행 중인 이동·부풂을 최종 상태로 스냅 */
const snapAnimations = () => {
  finishPending();
  tilesEl.classList.add('is-snapping');
  for (const { el } of tiles.values()) el.classList.remove('is-new', 'is-merged');
  void tilesEl.offsetWidth; // 강제 리플로로 전환 없이 최종 위치 반영
  tilesEl.classList.remove('is-snapping');
};

/** 판 전체를 새로 그림(새 게임·되돌리기) */
const renderAll = (animateNew) => {
  finishPending();
  tilesEl.textContent = '';
  tiles = new Map();
  state.board.forEach((value, index) => {
    if (value !== 0) createTile(value, index, animateNew ? 'is-new' : '');
  });
};

// ---------- 점수판 ----------
const renderScore = () => {
  scoreEl.textContent = fmt(state.score);
  bestEl.textContent = fmt(state.best);
};

const showGain = (gained) => {
  const span = document.createElement('span');
  span.className = 'score-gain';
  span.textContent = `+${fmt(gained)}`;
  gainEl.append(span);
  setTimeout(() => span.remove(), GAIN_MS);
};

const announce = (text) => {
  // 같은 문구가 이어져도 다시 읽히도록 비웠다가 채움
  liveEl.textContent = '';
  setTimeout(() => {
    liveEl.textContent = text;
  }, 30);
};

// ---------- 덮개 ----------
const overlayOpen = () => !overOverlay.hidden || !milestoneOverlay.hidden;

// 덮개가 열려 있는 동안 뒤의 타일을 보조기기 트리에서 숨김
const syncTilesHidden = () => {
  if (overlayOpen()) tilesEl.setAttribute('aria-hidden', 'true');
  else tilesEl.removeAttribute('aria-hidden');
};

const openOverlay = (el) => {
  el.hidden = false;
  syncTilesHidden();
  el.querySelector('button')?.focus();
};

const closeOverlays = () => {
  const hadFocus = overOverlay.contains(document.activeElement)
    || milestoneOverlay.contains(document.activeElement);
  overOverlay.hidden = true;
  milestoneOverlay.hidden = true;
  syncTilesHidden();
  if (hadFocus) boardEl.focus();
};

// ---------- 동작 ----------
const updateUndo = () => {
  undoBtn.disabled = !state.undoSnapshot;
};

const doMove = (dir) => {
  if (state.over || overlayOpen()) return;
  const res = move(state.board, dir);
  if (!res.moved) return; // 판이 안 바뀐 이동은 완전히 무시

  snapAnimations();

  state.undoSnapshot = {
    board: state.board,
    score: state.score,
    milestoneShown: state.milestoneShown,
  };

  const spawn = addRandomTile(res.board);
  const finalBoard = spawn ? spawn.board : res.board;

  // 기존 타일을 새 위치로 미끄러뜨림
  const nextTiles = new Map();
  const dying = [];
  const mergedAt = new Set();
  for (const m of res.moves) {
    const tile = tiles.get(m.from);
    if (!tile) continue;
    setPosition(tile.el, m.to);
    if (m.merged) {
      dying.push(tile);
      mergedAt.add(m.to);
    } else {
      nextTiles.set(m.to, tile);
    }
  }
  tiles = nextTiles;

  // 미끄러짐이 끝나면 합친 타일과 새 타일을 그림
  schedule(() => {
    for (const t of dying) t.el.remove();
    for (const index of mergedAt) createTile(res.board[index], index, 'is-merged');
    if (spawn) createTile(spawn.value, spawn.index, 'is-new');
  });

  state.board = finalBoard;
  state.score += res.gained;
  if (state.score > state.best) {
    state.best = state.score;
    writeBest(state.best);
  }
  renderScore();
  updateUndo();

  const messages = [];
  if (res.gained > 0) {
    showGain(res.gained);
    messages.push(`점수 ${fmt(state.score)}, ${fmt(res.gained)}점 획득`);
  }

  let showMilestone = false;
  if (!state.milestoneShown && maxTile(state.board) >= MILESTONE) {
    state.milestoneShown = true;
    showMilestone = true;
    messages.push(`${MILESTONE} 타일을 만들었습니다`);
  }

  if (!canMove(state.board)) {
    state.over = true;
    messages.push(`게임 오버. 최종 점수 ${fmt(state.score)}`);
  }

  if (messages.length) announce(messages.join('. '));

  if (showMilestone) openOverlay(milestoneOverlay);
  else if (state.over) openOverlay(overOverlay);
};

const undo = () => {
  const snap = state.undoSnapshot;
  if (!snap) return;
  state.board = snap.board;
  state.score = snap.score;
  state.milestoneShown = snap.milestoneShown;
  state.over = false;
  state.undoSnapshot = null; // 연속 되돌리기 불가 (최고 점수는 그대로)
  renderAll(false);
  renderScore();
  updateUndo();
  closeOverlays();
  announce(`되돌렸습니다. 점수 ${fmt(state.score)}`);
};

const startNewGame = () => {
  state.board = newGame();
  state.score = 0;
  state.milestoneShown = false;
  state.over = false;
  state.undoSnapshot = null;
  renderAll(true);
  renderScore();
  updateUndo();
  closeOverlays();
};

const continueAfterMilestone = () => {
  milestoneOverlay.hidden = true;
  syncTilesHidden();
  if (state.over) openOverlay(overOverlay);
  else boardEl.focus();
};

// ---------- 입력: 버튼 ----------
undoBtn.addEventListener('click', undo);
newBtn.addEventListener('click', () => {
  startNewGame();
  announce('새 게임을 시작했습니다');
});

boardEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const { action } = btn.dataset;
  if (action === 'undo') undo();
  else if (action === 'new') {
    startNewGame();
    announce('새 게임을 시작했습니다');
  } else if (action === 'continue') continueAfterMilestone();
});

// ---------- 입력: 키보드 ----------
const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
// 한글 자판에서도 동작하도록 물리 키(code)로 판별
const WASD = { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' };

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const active = document.activeElement;
  const tag = active ? active.tagName : '';
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.isContentEditable;

  if (ARROWS[e.key]) {
    if (typing) return;
    e.preventDefault(); // 페이지 스크롤 방지
    doMove(ARROWS[e.key]);
    return;
  }

  const dir = WASD[e.code];
  if (dir) {
    if (typing || tag === 'BUTTON') return;
    doMove(dir);
  }
});

// ---------- 입력: 스와이프 (Pointer Events) ----------
let swipe = null;

boardEl.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.target.closest('button')) return;
  // 두 번째 손가락이 닿으면(멀티터치) 스와이프를 취소
  if (swipe) {
    swipe = null;
    return;
  }
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try {
    boardEl.setPointerCapture(e.pointerId);
  } catch (err) {
    // 캡처를 못 해도 pointerup은 대부분 보드에서 받음
  }
});

boardEl.addEventListener('pointerup', (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
  if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'right' : 'left');
  else doMove(dy > 0 ? 'down' : 'up');
});

const cancelSwipe = () => {
  swipe = null;
};
boardEl.addEventListener('pointercancel', cancelSwipe);
boardEl.addEventListener('lostpointercapture', cancelSwipe);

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

  media.addEventListener('change', updateLabel);
  updateLabel();
})();

// ---------- 시작 ----------
startNewGame();
