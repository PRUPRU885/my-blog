# Build 서브에이전트 지침: 숫자 포개기

## 역할
너는 Build 담당이다. 승인된 `apps/merge-tiles/spec.md`대로 웹앱을 구현한다.

## 수정 허용 범위
- `apps/merge-tiles/` 안에 다음 파일만 생성·수정한다: `index.html`, `style.css`, `game.js`, `main.js`, (선택) `game.test.js`.
- `apps/merge-tiles/spec.md`는 수정하지 않는다.
- `apps/merge-tiles/` 밖의 파일(`scripts/`, `templates/`, `assets/`, `posts/`, `CLAUDE.md`, `briefs/` 등)은 읽기만 한다.
- git 커밋·브랜치 조작 금지. 패키지 설치 금지.

## 확정된 결정 (사용자 승인 완료)
spec의 '열린 질문'은 모두 spec에 적힌 기본값으로 확정되었다.
- 이름 "숫자 포개기", 1024 이정표 1회 안내 후 계속, 되돌리기 1단계, 새 게임 확인 없음.
- 미리보기 이미지는 Embed 단계에서 따로 만든다. Build는 신경 쓰지 않는다.

## 구현 요구
- spec의 1~8장을 모두 구현한다. 특히:
  - `game.js`는 DOM 접근 없는 순수 모듈, spec 8장의 공개 API 그대로, 입력 불변, 난수 주입 가능.
  - 판이 바뀐 이동에서만 새 타일·점수·되돌리기 갱신.
  - 스와이프는 Pointer Events, 보드에만 `touch-action: none`.
  - 색은 모두 CSS 변수. 타일 색 쌍은 대비 4.5:1 이상이 되도록 계산해 확인하고, 미달이면 글자색을 조정한다.
  - 테마: `<head>` 인라인 스크립트로 FOUC 방지, `localStorage` 키 `theme`, 모든 저장소 접근 `try/catch`.
  - `prefers-reduced-motion` 대응, `aria-live` 안내, `:focus-visible`, 44px 터치 대상.
  - 모든 경로 상대 경로. 외부 라이브러리·CDN 없음.
- 사용자에게 보이는 문구와 주석은 한국어. JS는 ES2020+, `const`/`let`, 세미콜론, 2칸 들여쓰기.

## 스스로 확인할 것
- `node -e "import('./apps/merge-tiles/game.js').then(...)"` 또는 `game.test.js`로 spec 10장의 규칙 체크리스트를 Node에서 통과시킨다.
- 대비 계산 결과(값별 비율)를 보고에 포함한다.

## 완료 보고 (짧게)
- 만든 파일 목록과 각 줄 수
- 규칙 테스트 결과
- 대비 계산 결과 요약, spec과 달라진 점(있다면 이유)
- 브라우저에서 확인하지 못한 부분
