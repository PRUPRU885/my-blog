// 모눈 수첩: 되돌리기/다시하기 스택 (스냅숏 방식, DOM 접근 없음, 입력 불변)

/** 두 격자의 내용이 같은지 */
const sameContent = (a, b) => {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

export const createHistory = (present, limit = 50) => ({ past: [], present, future: [], limit });

/** 새 상태 기록. 같은 상태면 그대로, 아니면 다시하기 비움 + 한도 초과분은 오래된 것부터 버림 */
export const pushState = (h, next) => {
  if (sameContent(h.present, next)) return h;
  let past = [...h.past, h.present];
  if (past.length > h.limit) past = past.slice(past.length - h.limit);
  return { past, present: next, future: [], limit: h.limit };
};

export const canUndo = (h) => h.past.length > 0;
export const canRedo = (h) => h.future.length > 0;

export const undo = (h) => {
  if (!canUndo(h)) return h;
  return {
    past: h.past.slice(0, -1),
    present: h.past[h.past.length - 1],
    future: [h.present, ...h.future],
    limit: h.limit,
  };
};

export const redo = (h) => {
  if (!canRedo(h)) return h;
  return {
    past: [...h.past, h.present],
    present: h.future[0],
    future: h.future.slice(1),
    limit: h.limit,
  };
};
