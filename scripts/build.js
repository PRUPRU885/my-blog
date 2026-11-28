// 빌드 진입점: posts/*.md → dist/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter, parseMarkdown, escapeHtml } from './markdown.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSTS_DIR = path.join(ROOT, 'posts');
const TEMPLATES_DIR = path.join(ROOT, 'templates');
const ASSETS_DIR = path.join(ROOT, 'assets');
const DIST_DIR = path.join(ROOT, 'dist');

const SITE = {
  title: '나의 블로그',
  description: '생각과 기록을 남기는 곳',
};

const FILE_RE = /^(\d{4}-\d{2}-\d{2})-(.+)\.md$/;

/** {{key}}는 이스케이프, {{{key}}}는 HTML 그대로 */
function render(template, vars) {
  return template
    .replace(/\{\{\{\s*(\w+)\s*\}\}\}/g, (_, k) => (vars[k] ?? ''))
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => escapeHtml(vars[k] ?? ''));
}

function readTemplate(name) {
  return fs.readFileSync(path.join(TEMPLATES_DIR, name), 'utf8');
}

/** 2026-11-28 → 2026년 11월 28일 */
function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 읽는 시간: 공백 제외 글자 수 기준 분당 500자 */
function readingMinutes(markdown) {
  const chars = markdown.replace(/```[\s\S]*?```/g, '').replace(/\s/g, '').length;
  return Math.max(1, Math.round(chars / 500));
}

function renderTags(tags) {
  if (!tags.length) return '';
  const items = tags.map((t) => `<li>#${escapeHtml(t)}</li>`).join('');
  return `<ul class="tags" aria-label="태그">${items}</ul>`;
}

function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];
  const posts = [];

  for (const file of fs.readdirSync(POSTS_DIR).sort()) {
    if (!file.endsWith('.md')) continue;
    const m = file.match(FILE_RE);
    if (!m) {
      console.warn(`⚠ 파일명 형식이 YYYY-MM-DD-slug.md가 아니어서 건너뜀: ${file}`);
      continue;
    }

    try {
      const src = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
      const { data, content } = parseFrontMatter(src);
      if (data.draft === true) continue;

      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(data.date || '')) ? data.date : m[1];
      const tags = Array.isArray(data.tags) ? data.tags : data.tags ? [String(data.tags)] : [];

      posts.push({
        file,
        slug: m[2],
        title: data.title || m[2],
        description: data.description || '',
        date,
        tags,
        html: parseMarkdown(content),
        minutes: readingMinutes(content),
      });
    } catch (err) {
      throw new Error(`${file} 처리 중 오류: ${err.message}`);
    }
  }

  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

/** 이전 글 = 더 오래된 글(왼쪽), 다음 글 = 더 최신 글(오른쪽) */
function pageNav(newer, older) {
  if (!newer && !older) return '';
  const link = (p, cls, label) =>
    p
      ? `<a class="${cls}" href="../${escapeHtml(p.slug)}/"><span class="post-nav-label">${label}</span><span class="post-nav-title">${escapeHtml(p.title)}</span></a>`
      : '<span></span>';
  return `<nav class="post-nav" aria-label="이전/다음 글">${link(older, 'post-nav-prev', '← 이전 글')}${link(newer, 'post-nav-next', '다음 글 →')}</nav>`;
}

function build() {
  const started = Date.now();
  const layout = readTemplate('layout.html');
  const postTpl = readTemplate('post.html');
  const indexTpl = readTemplate('index.html');
  const year = String(new Date().getFullYear());

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const posts = loadPosts();

  // 글 페이지
  posts.forEach((post, idx) => {
    const root = '../../';
    const body = render(postTpl, {
      title: post.title,
      date: post.date,
      dateText: formatDate(post.date),
      minutes: String(post.minutes),
      tags: renderTags(post.tags),
      content: post.html,
      nav: pageNav(posts[idx - 1], posts[idx + 1]),
    });
    const page = render(layout, {
      root,
      pageTitle: `${post.title} | ${SITE.title}`,
      description: post.description || SITE.description,
      siteTitle: SITE.title,
      year,
      main: body,
    });
    const outDir = path.join(DIST_DIR, 'posts', post.slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'index.html'), page);
  });

  // 목록 페이지
  const items = posts
    .map(
      (p) => `<li>
  <article class="post-item">
    <h2 class="post-item-title"><a href="./posts/${escapeHtml(p.slug)}/">${escapeHtml(p.title)}</a></h2>
    <p class="post-meta"><time datetime="${escapeHtml(p.date)}">${formatDate(p.date)}</time> · ${p.minutes}분</p>
    ${p.description ? `<p class="post-item-desc">${escapeHtml(p.description)}</p>` : ''}
    ${renderTags(p.tags)}
  </article>
</li>`
    )
    .join('\n');

  const list = posts.length
    ? `<ul class="post-list">\n${items}\n</ul>`
    : '<p class="empty">아직 글이 없습니다.</p>';

  const indexPage = render(layout, {
    root: './',
    pageTitle: SITE.title,
    description: SITE.description,
    siteTitle: SITE.title,
    year,
    main: render(indexTpl, { siteTitle: SITE.title, siteDescription: SITE.description, list }),
  });
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), indexPage);

  // 정적 파일 복사
  if (fs.existsSync(ASSETS_DIR)) {
    fs.cpSync(ASSETS_DIR, path.join(DIST_DIR, 'assets'), { recursive: true });
  }

  console.log(`✓ 글 ${posts.length}개 빌드 완료 (dist/, ${Date.now() - started}ms)`);
}

try {
  build();
} catch (err) {
  console.error(`✗ 빌드 실패: ${err.message}`);
  process.exit(1);
}
