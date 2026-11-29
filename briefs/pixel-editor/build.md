# Build 서브에이전트 지침: 모눈 수첩

## 역할
너는 Build 담당이다. 승인된 `apps/pixel-editor/spec.md`대로 웹앱을 구현한다.

## 수정 허용 범위
- `apps/pixel-editor/` 안의 코드 파일만 생성·수정한다: `index.html`, `style.css`, `main.js`, `pixels.js`, `history.js`, `png.js`, `palette.js`, (선택) `*.test.js`. spec 9장의 파일 구조를 따른다.
- `apps/pixel-editor/spec.md`, `app.json`, `preview.svg`는 만들거나 수정하지 않는다(Embed 단계에서 처리).
- `apps/pixel-editor/` 밖의 파일은 읽기만 한다. git 조작·패키지 설치·서버 실행 금지.

## 확정된 결정 (사용자 승인 완료)
spec 12장 '열린 질문'은 모두 괄호 안 기본값으로 확정: 이름 "모눈 수첩", 도구 4개, 16색 + 사용자 색 1칸, PNG 1×/8×/16×/32×(기본 16×), `navigator.share` 없음, 전체 지우기 확인 없음, 되돌리기 50단계·새로고침 시 기록 초기화.

## 구현 요구
- spec 1~9장을 모두 구현한다.
- 선례 `apps/merge-tiles/`의 테마 처리(인라인 FOUC 방지 스크립트, `theme` 키 공유, 토글 `aria-label`), 헤더 구성, 색 토큰 복사 방식을 맞춘다.
- 순수 로직 모듈(`pixels.js`, `history.js`, `png.js`, `palette.js`)은 DOM 접근 금지, 입력 불변, Node에서 import 가능.
- UI 색은 모두 CSS 변수(팔레트 HEX는 spec대로 예외).
- 캔버스는 기기 픽셀 비율을 고려해 선명하게 그린다(`devicePixelRatio`).
- 사용자에게 보이는 문구와 주석은 한국어. ES2020+, `const`/`let`, 세미콜론, 2칸 들여쓰기.

## 스스로 확인할 것
- spec 11장의 로직 항목을 Node 테스트로 통과시킨다(`node apps/pixel-editor/<이름>.test.js`).
- `node --check`로 모든 JS 문법 확인.
- 팔레트 체크 아이콘·UI 텍스트 대비 계산.

## 완료 보고 (짧게)
- 만든 파일과 줄 수, 테스트 결과, spec과 달라진 점(이유), 브라우저에서 확인하지 못한 부분
