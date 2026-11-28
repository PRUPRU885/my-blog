# CLAUDE.md

이 파일은 이 저장소에서 작업하는 Claude Code에게 프로젝트 맥락과 규칙을 알려줍니다.

## 프로젝트 개요

`posts/` 폴더의 마크다운(`.md`) 파일을 읽어 정적 블로그 웹사이트(`dist/`)로 변환하는 프로젝트입니다.

- **프레임워크 없음**: 순수 HTML, CSS, JavaScript만 사용합니다. React, Vue, Svelte, Tailwind, Bootstrap, Next.js, Astro, Hugo 등은 사용하지 않습니다.
- **외부 의존성 없음**: `npm install`이 필요 없어야 합니다. 마크다운 파서도 직접 구현합니다(`marked`, `markdown-it` 등 사용 금지). 의존성을 추가해야 할 이유가 생기면 먼저 사용자에게 물어봅니다.
- **빌드는 Node.js 스크립트 하나**: Node 내장 모듈(`fs`, `path`)만 사용합니다.

## 디렉터리 구조

```
my-blog/
├── posts/               # 블로그 글 원본 (마크다운)
│   └── 2026-11-28-hello.md
├── templates/           # HTML 템플릿 ({{title}} 같은 자리표시자 사용)
│   ├── layout.html      # 공통 레이아웃 (head, header, footer)
│   ├── index.html       # 글 목록 페이지 본문
│   └── post.html        # 글 상세 페이지 본문
├── assets/
│   ├── style.css        # 전체 스타일 (CSS 변수 기반 테마)
│   ├── theme.js         # 다크 모드 토글
│   └── images/
├── scripts/
│   ├── build.js         # 빌드 진입점
│   └── markdown.js      # 마크다운 → HTML 변환기
└── dist/                # 빌드 결과물 (git에 커밋하지 않음)
```

## 명령어

```powershell
node scripts/build.js
```

```powershell
npx --yes serve dist
```

- 빌드 결과는 `dist/`에 생성됩니다. 빌드 전에 `dist/`를 비우고 새로 만듭니다.
- 로컬 확인은 정적 서버로 `dist/`를 띄웁니다(`python -m http.server -d dist`도 가능).

## 배포

- 저장소: https://github.com/PRUPRU885/my-blog
- 사이트: https://prupru885.github.io/my-blog/
- `main`에 푸시하면 `.github/workflows/deploy.yml`이 `node scripts/build.js`로 빌드해 `dist/`를 GitHub Pages에 배포합니다. `dist/`는 커밋하지 않습니다.
- 사이트가 `/my-blog/` 하위 경로에서 열리므로 템플릿의 링크와 자산 경로는 항상 `{{root}}` 기반 상대 경로로 씁니다(`/assets/...` 같은 절대 경로 금지).

## 글 작성 형식

각 마크다운 파일은 맨 위에 front matter를 둡니다.

```markdown
---
title: 첫 번째 글
date: 2026-11-28
description: 목록과 meta description에 쓰이는 한 줄 요약
tags: [일상, 개발]
draft: false
---

본문은 여기부터...
```

- 파일명 규칙: `YYYY-MM-DD-slug.md`. 출력 경로는 `dist/posts/slug/index.html`.
- `draft: true`인 글은 빌드에서 제외합니다.
- 목록 페이지는 `date` 기준 최신순으로 정렬합니다.
- front matter 파싱도 직접 구현합니다(단순 `key: value`와 `[a, b]` 배열만 지원하면 충분).

## 마크다운 변환기 (`scripts/markdown.js`)

지원 범위:

- 제목(`#`~`######`), 문단, 줄바꿈
- 굵게, 기울임, 취소선, 인라인 코드
- 링크, 이미지(`loading="lazy"` 추가)
- 순서 있는/없는 목록(중첩 포함), 인용문
- 코드 블록(```` ```lang ````) → `<pre><code class="language-lang">`
- 표(GFM 스타일), 수평선

규칙:

- 코드 블록과 인라인 코드 안의 내용은 반드시 HTML 이스케이프합니다(`&`, `<`, `>`, `"`).
- 블록 단위 파싱 → 인라인 파싱 순서로 처리합니다. 코드 블록은 인라인 변환에서 제외합니다.
- 제목에는 slug 기반 `id`를 붙여 앵커 링크가 가능하게 합니다(한글 유지).
- 변환기를 수정하면 `posts/`의 모든 글로 빌드해서 결과를 확인합니다.

## 디자인 원칙

**따뜻한 에세이형**입니다. 잡지처럼 글 읽는 느낌을 살리고, 장식보다 타이포그래피와 여백으로 승부합니다.

- 본문 폭: `max-width: 62ch` 내외, 가운데 정렬
- 글꼴: 웹폰트 없이 시스템 폰트만 사용
  - 제목, 사이트 이름, 인용문, 이전/다음 글 제목: 세리프 `"Noto Serif KR", "Nanum Myeongjo", "AppleMyungjo", "Batang"` 순
  - 본문: 산세리프 `"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR"` 순 (화면에서 긴 글은 산세리프가 더 읽기 편함)
- 본문 `font-size: 1.0625rem`~`1.125rem`, `line-height: 1.85`, 한글 가독성을 위해 `word-break: keep-all`
- 제목/본문/보조 텍스트 위계는 크기와 굵기, 색 대비로만 구분
- 색은 절제: 아이보리 배경, 먹색 텍스트, 보조 텍스트, 테두리, 테라코타 강조색 1개
- 강조색은 링크, 태그, 목록 기호, 인용문 테두리, 글 제목 아래 짧은 선에만 씁니다
- 수평선과 푸터 구분은 선 대신 가운데 점 세 개(`· · ·`)로 표현합니다
- 애니메이션은 테마 전환 정도로 최소화하고 `prefers-reduced-motion`을 존중

### 다크 모드

- 모든 색은 `:root`의 CSS 변수로 정의합니다. 컴포넌트에 색을 직접 쓰지 않습니다.
- 기본값은 OS 설정(`prefers-color-scheme`)을 따릅니다.
- 헤더의 토글 버튼으로 수동 전환하고, 선택은 `localStorage`에 저장합니다(`try/catch`로 감싸기).
- 수동 선택은 `<html data-theme="dark|light">`로 표현합니다.
- 깜빡임(FOUC) 방지: 테마 결정 스크립트는 `<head>` 안에 인라인으로 두어 CSS 적용 전에 실행합니다.
- 코드 블록, 인용문, 표, 이미지 테두리 등도 다크 모드에서 대비를 확인합니다.

```css
:root {
  --bg: #faf7f2; --text: #2b2722; --muted: #6f675d;
  --border: #e4ddd2; --accent: #a4532c; --code-bg: #f2ece3;
}
/* 다크 값: --bg: #1c1a17; --text: #ebe5db; --muted: #a39a8d;
   --border: #3a352f; --accent: #e0936a; --code-bg: #26231f; */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* 다크 값 */ }
}
:root[data-theme="dark"] { /* 다크 값 */ }
```

### 모바일 대응

- 모바일 우선(mobile-first)으로 작성하고 `min-width` 미디어 쿼리로 확장합니다.
- `<meta name="viewport" content="width=device-width, initial-scale=1">` 필수
- 좌우 여백은 최소 16px, 가로 스크롤이 생기면 안 됩니다.
- 코드 블록과 표는 자체적으로 `overflow-x: auto`
- 이미지는 `max-width: 100%; height: auto`
- 터치 대상(버튼, 링크)은 최소 44×44px
- 360px 폭에서 레이아웃이 깨지지 않는지 확인합니다.

## 코딩 규칙

- JavaScript: ES2020+ 문법, `const`/`let`, 세미콜론 사용, 2칸 들여쓰기
- 빌드 스크립트는 ES 모듈(`import`)을 씁니다. 루트 `package.json`에 `"type": "module"`만 두고 `dependencies`는 비워 둡니다.
- 브라우저용 JS는 번들러 없이 `<script defer>`로 불러옵니다. 페이지에 필요한 최소한만 둡니다.
- HTML은 시맨틱 태그(`header`, `main`, `article`, `nav`, `footer`, `time`)를 사용합니다.
- 접근성: 이미지 `alt`, 버튼 `aria-label`, 충분한 색 대비(WCAG AA), 키보드 포커스 표시
- 사용자에게 보이는 문구와 주석은 한국어로 작성합니다.
- `dist/`는 생성물이므로 직접 수정하지 않습니다. 항상 원본(`posts/`, `templates/`, `assets/`, `scripts/`)을 고칩니다.

## 작업 후 확인 사항

1. `node scripts/build.js`가 오류 없이 끝나는지
2. 목록 페이지와 글 페이지가 정상 렌더링되는지
3. 라이트/다크 모드 모두에서 읽기 편한지, 새로고침 시 깜빡임이 없는지
4. 모바일 폭(360~414px)에서 가로 스크롤이나 깨짐이 없는지
