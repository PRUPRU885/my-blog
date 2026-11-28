// 마크다운 → HTML 변환기 (외부 의존성 없음)

/** HTML 특수문자 이스케이프 */
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * front matter 파싱
 * @returns {{ data: Record<string, any>, content: string }}
 */
export function parseFrontMatter(src) {
  const text = src.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { data: {}, content: text };

  const data = {};
  for (const line of match[1].split('\n')) {
    const m = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    data[m[1]] = parseValue(m[2].trim());
  }
  return { data, content: text.slice(match[0].length) };
}

function parseValue(raw) {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw.startsWith('[') && raw.endsWith(']')) {
    return raw
      .slice(1, -1)
      .split(',')
      .map((v) => unquote(v.trim()))
      .filter(Boolean);
  }
  return unquote(raw);
}

function unquote(v) {
  if (v.length >= 2 && /^(["']).*\1$/.test(v)) return v.slice(1, -1);
  return v;
}

/** 제목 텍스트 → 앵커 id (한글 유지) */
export function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_-]/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** 마크다운 본문 → HTML */
export function parseMarkdown(src) {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const ctx = { usedIds: new Map() };
  return parseBlocks(lines, ctx).join('\n');
}

// ---------- 블록 파싱 ----------

const RE_FENCE = /^(\s*)(`{3,}|~{3,})\s*([^`\s]*)\s*$/;
const RE_HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const RE_QUOTE = /^\s{0,3}>\s?(.*)$/;
const RE_LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const RE_TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function parseBlocks(lines, ctx) {
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 빈 줄
    if (!line.trim()) {
      i++;
      continue;
    }

    // 1. 펜스 코드 블록
    const fence = line.match(RE_FENCE);
    if (fence) {
      const marker = fence[2];
      const lang = fence[3];
      const body = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(marker)) {
        body.push(lines[i]);
        i++;
      }
      i++; // 닫는 펜스
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      out.push(`<pre><code${cls}>${escapeHtml(body.join('\n'))}</code></pre>`);
      continue;
    }

    // 2. 제목
    const heading = line.match(RE_HEADING);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      const id = uniqueId(slugify(stripInline(text)), ctx);
      out.push(`<h${level} id="${escapeHtml(id)}">${parseInline(text)}</h${level}>`);
      i++;
      continue;
    }

    // 3. 수평선 (목록보다 먼저 판별: "- - -", "***")
    if (RE_HR.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }

    // 4. 인용문
    if (RE_QUOTE.test(line)) {
      const body = [];
      while (i < lines.length && lines[i].trim() && RE_QUOTE.test(lines[i])) {
        body.push(lines[i].match(RE_QUOTE)[1]);
        i++;
      }
      out.push(`<blockquote>\n${parseBlocks(body, ctx).join('\n')}\n</blockquote>`);
      continue;
    }

    // 5. 목록
    if (RE_LIST.test(line)) {
      const result = parseList(lines, i, ctx);
      out.push(result.html);
      i = result.next;
      continue;
    }

    // 6. 표
    if (line.includes('|') && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const result = parseTable(lines, i);
      out.push(result.html);
      i = result.next;
      continue;
    }

    // 7. 문단
    const para = [];
    while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) {
      para.push(lines[i]);
      i++;
    }
    out.push(`<p>${parseParagraph(para)}</p>`);
  }

  return out;
}

/** 문단을 끊는 블록 시작인지 */
function startsBlock(lines, i) {
  const line = lines[i];
  return (
    RE_FENCE.test(line) ||
    RE_HEADING.test(line) ||
    RE_HR.test(line) ||
    RE_QUOTE.test(line) ||
    RE_LIST.test(line)
  );
}

function parseParagraph(lines) {
  return lines
    .map((l, idx) => {
      const isLast = idx === lines.length - 1;
      const hardBreak = !isLast && (/ {2,}$/.test(l) || /\\$/.test(l));
      const text = l.replace(/\\$/, '').trim();
      return parseInline(text) + (hardBreak ? '<br>' : '');
    })
    .join('\n');
}

function uniqueId(base, ctx) {
  const id = base || 'section';
  const count = ctx.usedIds.get(id) || 0;
  ctx.usedIds.set(id, count + 1);
  return count === 0 ? id : `${id}-${count + 1}`;
}

// ---------- 목록 ----------

function indentOf(line) {
  const m = line.match(/^(\s*)/);
  return m[1].replace(/\t/g, '    ').length;
}

function parseList(lines, start, ctx) {
  const first = lines[start].match(RE_LIST);
  const baseIndent = first[1].replace(/\t/g, '    ').length;
  const ordered = /\d/.test(first[2]);
  const startNum = ordered ? parseInt(first[2], 10) : 1;
  const items = [];
  let i = start;

  while (i < lines.length) {
    const m = lines[i].match(RE_LIST);
    if (!m || indentOf(lines[i]) !== baseIndent || /\d/.test(m[2]) !== ordered) break;

    // 항목 내용의 기준 들여쓰기 (마커 뒤 텍스트 위치)
    const contentIndent = baseIndent + m[2].length + 1;
    const body = [m[3]];
    let loose = false;
    i++;

    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) {
        // 빈 줄 다음에도 들여쓴 내용이 이어지면 같은 항목
        const nextIdx = nextNonEmpty(lines, i);
        if (nextIdx !== -1 && indentOf(lines[nextIdx]) > baseIndent) {
          loose = true;
          body.push('');
          i++;
          continue;
        }
        break;
      }
      if (indentOf(l) > baseIndent) {
        body.push(l.slice(Math.min(contentIndent, indentOf(l))));
        i++;
        continue;
      }
      // 들여쓰기 없는 이어지는 줄(lazy continuation)
      if (!startsBlock(lines, i)) {
        body.push(l.trim());
        i++;
        continue;
      }
      break;
    }

    items.push(renderListItem(body, loose, ctx));

    // 항목 사이 빈 줄 처리
    if (i < lines.length && !lines[i].trim()) {
      const nextIdx = nextNonEmpty(lines, i);
      if (nextIdx !== -1) {
        const nm = lines[nextIdx].match(RE_LIST);
        if (nm && indentOf(lines[nextIdx]) === baseIndent && /\d/.test(nm[2]) === ordered) {
          i = nextIdx;
          continue;
        }
      }
      break;
    }
  }

  const tag = ordered ? 'ol' : 'ul';
  const startAttr = ordered && startNum !== 1 ? ` start="${startNum}"` : '';
  return { html: `<${tag}${startAttr}>\n${items.join('\n')}\n</${tag}>`, next: i };
}

function nextNonEmpty(lines, i) {
  for (let j = i; j < lines.length; j++) if (lines[j].trim()) return j;
  return -1;
}

function renderListItem(body, loose, ctx) {
  // 하위 블록이 없는 짧은 항목은 <p> 없이 출력
  const blocks = parseBlocks(body, ctx);
  if (!loose) {
    const html = blocks.map((b) => b.replace(/^<p>([\s\S]*)<\/p>$/, '$1')).join('\n');
    return `<li>${html}</li>`;
  }
  return `<li>\n${blocks.join('\n')}\n</li>`;
}

// ---------- 표 ----------

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  // 인라인 코드 안의 |와 \| 는 셀 구분자가 아님
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let k = 0; k < s.length; k++) {
    const ch = s[k];
    if (ch === '\\' && s[k + 1] === '|') {
      cur += '|';
      k++;
    } else if (ch === '`') {
      inCode = !inCode;
      cur += ch;
    } else if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseTable(lines, start) {
  const header = splitRow(lines[start]);
  const aligns = splitRow(lines[start + 1]).map((c) => {
    const left = c.startsWith(':');
    const right = c.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    if (left) return 'left';
    return '';
  });

  const cell = (tag, text, idx) => {
    const align = aligns[idx] ? ` style="text-align:${aligns[idx]}"` : '';
    return `<${tag}${align}>${parseInline(text || '')}</${tag}>`;
  };

  const rows = [];
  let i = start + 2;
  while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
    const cells = splitRow(lines[i]);
    rows.push(`<tr>${header.map((_, idx) => cell('td', cells[idx], idx)).join('')}</tr>`);
    i++;
  }

  const thead = `<thead><tr>${header.map((h, idx) => cell('th', h, idx)).join('')}</tr></thead>`;
  const tbody = rows.length ? `<tbody>${rows.join('')}</tbody>` : '';
  return { html: `<div class="table-wrap"><table>${thead}${tbody}</table></div>`, next: i };
}

// ---------- 인라인 파싱 ----------

/** 위험한 URL 스킴 차단 */
function safeUrl(url) {
  const trimmed = url.trim();
  if (/^\s*(javascript|vbscript|data):/i.test(trimmed) && !/^data:image\//i.test(trimmed)) return '#';
  return trimmed;
}

/** id 생성용: 마크다운 기호 제거한 순수 텍스트 */
function stripInline(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~]/g, '');
}

export function parseInline(text) {
  const slots = [];
  const hold = (html) => {
    slots.push(html);
    return `\u0000${slots.length - 1}\u0000`;
  };

  // 1. 인라인 코드를 먼저 빼둔다
  let s = text.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) =>
    hold(`<code>${escapeHtml(code.trim())}</code>`)
  );

  // 2. 백슬래시 이스케이프 (\* 등)
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!~|>])/g, (_, ch) => hold(escapeHtml(ch)));

  // 3. 나머지 텍스트 이스케이프
  s = escapeHtml(s);

  // 4. 이미지
  s = s.replace(/!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+&quot;([^)]*?)&quot;)?\s*\)/g, (_, alt, src, title) => {
    const t = title ? ` title="${title}"` : '';
    return hold(`<img src="${safeUrl(src)}" alt="${alt}"${t} loading="lazy">`);
  });

  // 5. 링크
  s = s.replace(/\[([^\]]+)\]\(\s*([^)\s]+)(?:\s+&quot;([^)]*?)&quot;)?\s*\)/g, (_, label, href, title) => {
    const url = safeUrl(href);
    const t = title ? ` title="${title}"` : '';
    const ext = /^https?:\/\//i.test(url) ? ' rel="noopener"' : '';
    return `<a href="${url}"${t}${ext}>${label}</a>`;
  });

  // 6. 강조
  s = s
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/\*(?=\S)([\s\S]*?\S)\*/g, '<em>$1</em>')
    .replace(/(^|[^\p{L}\p{N}])_(?=\S)([\s\S]*?\S)_(?![\p{L}\p{N}])/gu, '$1<em>$2</em>');

  // 7. 자리표시자 복원 (중첩된 자리표시자도 풀릴 때까지)
  let prev;
  do {
    prev = s;
    s = s.replace(/\u0000(\d+)\u0000/g, (_, n) => slots[Number(n)]);
  } while (s !== prev);

  return s;
}
