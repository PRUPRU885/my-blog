# spec: 모눈 수첩 (pixel-editor)

> Plan 단계 산출물입니다. Build 서브에이전트는 이 문서만 보고 `apps/pixel-editor/` 안에서 구현합니다.
> 사용자 요청: "픽셀 아트 에디터. 16×16 격자에 도트를 찍어서 그림을 그리고, 완성하면 PNG로 저장. 색상 팔레트도 넣어줘."

---

## 1. 개요

- **앱 이름**: 모눈 수첩
  - 근거: 모눈종이 수첩에 한 칸씩 색을 채우는 느낌. 블로그의 "종이·에세이" 톤과 이어지고, "픽셀 에디터"라는 도구 이름보다 친근하다.
- **한 줄 설명**: 16×16 모눈에 한 칸씩 색을 찍어 작은 그림을 그리고, PNG로 저장하는 도트 그림판.
- **폴더 이름**: `pixel-editor` (URL: `.../my-blog/apps/pixel-editor/`)
- 외부 라이브러리·CDN 사용 없음(필요 없음).

## 2. 기능

### 격자
- 크기 16×16 고정(크기 변경 기능 없음 — 요청 범위, 화면 단순화).
- 상태는 `(string|null)[256]`, 행 우선(`index = y * 16 + x`). 값은 소문자 `#rrggbb` 또는 `null`(투명 = 빈 칸). 반투명 색은 지원하지 않는다.

### 도구 (4개)

| 도구 | 동작 | 단축키 |
|---|---|---|
| 연필 | 현재 색으로 칸을 칠한다. 드래그하면 연속으로 칠한다. | `B` 또는 `P` |
| 지우개 | 칸을 투명(`null`)으로 만든다. 드래그 연속. | `E` |
| 채우기 | 누른 칸과 **같은 색(투명 포함)으로 상하좌우 연결된 영역**을 현재 색으로 바꾼다(4방향, 대각선 제외). 누른 칸이 이미 현재 색이면 아무 일도 없음(기록도 없음). | `F` |
| 스포이트 | 누른 칸의 색을 현재 색으로 가져온 뒤 **자동으로 연필로 돌아간다.** 투명 칸을 누르면 지우개로 전환한다. | `I` |

- 근거: 연필·지우개·채우기·스포이트는 도트 그림의 최소 필수 세트다. 16×16에서는 직선·사각형·원·좌우 대칭 도구의 이득이 작고, 버튼이 늘면 360px 화면이 복잡해지므로 넣지 않는다(열린 질문 2).
- 채우기·스포이트는 `pointerdown` 순간 1회만 적용(드래그 무시).

### 그 밖의 기능
- **격자선 표시 토글**: 넣는다. 기본값 켬. 격자선은 화면 표시용이며 PNG에는 들어가지 않는다. 단축키 `G`.
- **전체 지우기**: 넣는다. 확인 창(`confirm`) 없이 바로 지우되 **되돌리기로 복구 가능**(한 단계로 기록). 이미 빈 판이면 아무 일도 없음. 지운 뒤 `aria-live`로 "전체 지웠습니다. 되돌리기로 복구할 수 있어요" 안내.
- **되돌리기/다시하기**: 넣는다. **최대 50단계**.
  - 기록 단위: 연필·지우개는 `pointerdown`~`pointerup`까지의 **한 획 = 1단계**, 채우기 1회 = 1단계, 전체 지우기 = 1단계, 키보드로 칠한 1칸(또는 Shift 연속 칠하기 한 묶음, 5장) = 1단계.
  - 결과가 직전과 같으면(같은 색 위에 덧칠 등) 기록하지 않는다.
  - 새 동작이 기록되면 다시하기 스택은 비운다.
  - 색 선택·도구 전환·격자선 토글은 기록하지 않는다(그림만 되돌린다).
  - 50단계를 넘으면 가장 오래된 기록부터 버린다.
  - 근거: 256칸 스냅숏은 아주 작으므로(약 수 KB) 스냅숏 방식이 단순하고 안전하다.
- **자동 저장**: 넣는다. `localStorage` 키 `pixel-editor:state`.
  - 저장 내용: `{ "v": 1, "pixels": [...256], "color": "#rrggbb", "tool": "pencil", "showGrid": true, "scale": 16, "custom": "#rrggbb" | null }`
  - 시점: 획이 끝날 때, 채우기·전체 지우기·되돌리기·다시하기 후, 설정(색·도구·격자선·배율) 변경 후. 매 칸마다 저장하지 않는다.
  - 되돌리기 기록은 저장하지 않는다(새로고침하면 기록은 비고 그림만 남는다).
  - 읽기·쓰기 모두 `try/catch`. 읽은 값은 `deserialize`로 검증(길이 256, 각 값이 `null` 또는 `#rrggbb`)하고 하나라도 틀리면 통째로 무시하고 빈 판으로 시작. 저장 실패 시 메모리에서만 동작(오류 표시 없음).

## 3. 색상 팔레트

### 기본 팔레트 (16색)
블로그의 아이보리·먹색·테라코타를 뼈대로 두고, 그림에 필요한 색상환 범위(빨강~보라, 피부·나무 톤)를 채도 조금 낮춘 "물감" 느낌으로 맞췄다. 표 순서대로 4열×4행으로 배치한다.

| # | 이름(`aria-label`용) | HEX |
|---|---|---|
| 1 | 먹색 | `#2b2722` |
| 2 | 잿빛 | `#6f675d` |
| 3 | 모래색 | `#b8ad9e` |
| 4 | 아이보리 | `#faf7f2` |
| 5 | 밤색 | `#6b4128` |
| 6 | 테라코타 | `#a4532c` |
| 7 | 살구색 | `#f2a97e` |
| 8 | 다홍 | `#d9533c` |
| 9 | 분홍 | `#e68aa6` |
| 10 | 겨자색 | `#e0b23c` |
| 11 | 연두 | `#9cbf4a` |
| 12 | 숲색 | `#3e6b48` |
| 13 | 청록 | `#3f8f8a` |
| 14 | 하늘색 | `#7fb3d5` |
| 15 | 남색 | `#34508a` |
| 16 | 보라 | `#7a5a9e` |

- 팔레트 HEX는 **그림 데이터**이므로 `palette.js`에 상수로 둔다(UI 색 토큰 규칙의 예외). 견본 테두리·선택 표시 등 UI 요소의 색은 전부 CSS 변수로.
- 기본 현재 색: 먹색 `#2b2722`.

### 사용자 지정 색
- 넣는다. 팔레트 마지막(17번째 자리)에 "직접 고르기" 버튼을 두고, 내부에 `<input type="color">`를 둔다(시각적으로는 견본 모양, 입력 요소는 버튼 영역 전체를 덮는 투명 레이어 또는 `label`로 연결).
- 고른 색은 `custom` 슬롯 하나에 저장되고(마지막에 고른 색으로 교체), 그 견본을 눌러 다시 선택할 수 있다. `input` 이벤트에서 현재 색으로 즉시 반영, `change`에서 저장.
- 스포이트로 기본 팔레트에 없는 색을 집으면 그 색이 `custom` 슬롯에 들어간다.

### 현재 색 표시
- 팔레트 위에 "현재 색" 칸: 큰 견본(44×44px 이상) + 색 이름(팔레트 색이면 이름, 아니면 "직접 고른 색") + HEX 텍스트(`#a4532c`, 보조 텍스트색, 고정폭 숫자).
- 지우개 도구일 때는 현재 색 칸 옆에 "지우개 사용 중" 표시(색은 유지).
- 선택된 팔레트 견본: 2px `--accent` 바깥 링 + 견본 중앙에 체크 표시(색에만 의존하지 않게). 체크 아이콘 색은 먹색/아이보리 중 견본과의 대비율이 더 높은 쪽을 JS로 고른다(`palette.js`의 `markColor`).

### 투명(빈 칸) 처리
- 빈 칸은 `null`. 화면에서는 **체커보드**(2×2 작은 사각형이 아니라 칸 하나를 4등분한 연한 두 색)로 표시해 "투명"임을 드러낸다.
- 체커보드 색은 CSS 변수 `--checker-a`, `--checker-b`(라이트: `#faf7f2` / `#efe8dd`, 다크: `#24211d` / `#2c2824`). PNG에는 체커보드가 들어가지 않는다(투명 유지).

## 4. PNG 저장

- **배율 옵션**: `1×`(16px), `8×`(128px), `16×`(256px), `32×`(512px). 기본값 **16×**. 세그먼트 버튼(라디오 그룹)으로 고르고, 옆에 결과 크기 "256 × 256 px"를 보조 텍스트로 표시.
  - 근거: 1×는 원본 보관용, 16×는 SNS·블로그에 올리기 적당한 크기, 32×는 큰 화면용.
- **만드는 방법**: 화면 캔버스를 복사하지 않고, 별도의 오프스크린 `<canvas>`(`document.createElement('canvas')`, 크기 `16·s × 16·s`)에 그린다.
  - `png.js`의 `toRGBA(pixels, scale)`로 RGBA 바이트 배열을 만든 뒤 `new ImageData(data, w, h)` → `ctx.putImageData(...)`. 각 원본 픽셀을 `s×s` 블록으로 정수 복제하므로 보간이 전혀 일어나지 않아 **흐려지지 않는다**(nearest-neighbor와 같은 결과). `drawImage` 확대나 CSS 확대를 쓰지 않는다.
  - 투명 칸은 알파 0(`[0,0,0,0]`), 색 칸은 알파 255. 배경을 칠하지 않으므로 **투명 배경 유지**.
- **파일 이름**: `moneun-YYYYMMDD-HHmmss-{배율}x.png` (예: `moneun-20261129-143005-16x.png`). 로컬 시간 기준. `png.js`의 `makeFileName(date, scale)`.
- **다운로드 방식**: `canvas.toBlob(cb, 'image/png')` → `URL.createObjectURL(blob)` → 임시 `<a download="...">`를 문서에 붙여 `click()` → 제거 → `setTimeout(() => URL.revokeObjectURL(url), 1000)`.
  - `toBlob`이 `null`을 주거나 없으면 `canvas.toDataURL('image/png')`로 대체.
  - 저장 후 `aria-live`로 "PNG로 저장했습니다 (256×256)" 안내.
- **빈 판 저장**: 막지 않는다(투명 PNG가 저장됨). 다만 "빈 그림을 저장했습니다" 로 안내 문구만 바꾼다.
- **iOS Safari 등 제약**
  - iOS 13+ Safari는 `a[download]`를 지원하지만, 이미지가 "다운로드" 폴더(파일 앱)로 가거나 미리보기가 열리는 등 동작이 기기·버전마다 다르다. 사진 앱에 바로 저장되지 않는다.
  - 인앱 브라우저(카카오톡, 인스타그램 등)에서는 다운로드가 막힐 수 있다.
  - 대응: 저장 버튼 아래에 작은 보조 문구 "아이폰에서는 '파일' 앱의 다운로드 폴더에 저장돼요"를 **iOS로 판단될 때만** 표시(`/iP(hone|ad|od)/` 또는 `navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1`). `navigator.share` 파일 공유는 넣지 않는다(열린 질문 5).
  - `blob:` URL을 새 창으로 여는 방식은 쓰지 않는다(팝업 차단).

## 5. 조작

### 마우스·터치 (Pointer Events)
- 캔버스에 `pointerdown`/`pointermove`/`pointerup`/`pointercancel`/`lostpointercapture`.
- `pointerdown`: `event.isPrimary`가 아니면 무시. `button !== 0`(마우스 오른쪽·가운데)이면 무시. `canvas.setPointerCapture(pointerId)`로 캔버스 밖으로 나가도 획 유지.
- 좌표 → 칸: `x = floor((clientX - rect.left) / rect.width * 16)`, `y`도 같은 방식, `0..15`로 clamp. 캔버스 밖 좌표는 clamp하지 말고 **획 중에는 경계까지만 그리기**(clamp한 값으로 선 잇기 — 캡처 중이므로 이게 자연스럽다).
- **빠진 칸 없이 선 잇기**: `pointermove`마다 직전 칸 → 현재 칸을 `linePoints`(브레젠험)로 이어 모든 칸을 칠한다. 같은 칸이면 무시. `getCoalescedEvents()`가 있으면 그 이벤트들을 차례로 처리.
- 획 진행 중에는 작업용 배열에 칠하고 화면을 즉시 다시 그린다. `pointerup`/`pointercancel`/`lostpointercapture`에서 획을 확정해 기록 1단계 + 자동 저장.
  - `pointercancel`도 취소가 아니라 **확정**으로 처리한다(이미 그린 것이 사라지면 당황스럽다).
- 두 번째 손가락: `isPrimary`가 아니므로 무시(획은 첫 손가락 기준 유지).
- 캔버스에 **`touch-action: none`** — 캔버스 위 드래그 중 스크롤·확대·당겨서 새로고침 방지. 캔버스 밖(팔레트·버튼 영역)은 스크롤 정상. `user-select: none`, `-webkit-touch-callout: none`도 캔버스에.
- 마우스 호버 시 현재 칸에 얇은 외곽선 미리보기(터치에서는 없음, `pointerType === 'mouse'`일 때만).

### 키보드 단축키
`keydown`은 `document`에서 받되, 포커스가 `input`(색 선택 등)에 있으면 단축키 무시. Ctrl/Meta/Alt 조합은 아래 명시한 것만 처리. 한글 자판에서도 동작하도록 **`event.code`** 기준(`KeyB`, `KeyE` …).

| 키 | 동작 |
|---|---|
| `B` / `P` | 연필 |
| `E` | 지우개 |
| `F` | 채우기 |
| `I` | 스포이트 |
| `G` | 격자선 켜기/끄기 |
| `[` / `]` | 팔레트 이전/다음 색(17번째 사용자 색 포함, 끝에서 순환) |
| `Ctrl/Cmd+Z` | 되돌리기 (`preventDefault`) |
| `Ctrl/Cmd+Shift+Z`, `Ctrl+Y` | 다시하기 (`preventDefault`) |
| `Ctrl/Cmd+S` | PNG 저장 (`preventDefault`로 브라우저 저장 대화상자 방지) |

- 전체 지우기에는 단축키를 두지 않는다(실수 방지).

### 키보드만으로 그리기: 넣는다
- 캔버스는 `tabindex="0"`. 포커스되면 **격자 커서**(2px `--accent` 사각 외곽선 + 안쪽 1px `--bg` 선, 어떤 색 위에서도 보이게)가 보인다. 커서 위치는 상태로 유지(기본 (0,0), 마우스로 칠하면 마지막 칸으로 이동).
- 캔버스 포커스 중:
  - 방향키: 커서 1칸 이동(`preventDefault`로 스크롤 방지). 경계에서 멈춤.
  - `Space` / `Enter`: 현재 도구를 커서 칸에 적용(연필·지우개 1칸, 채우기, 스포이트). 1단계 기록.
  - `Shift` + 방향키: 이동하면서 **도착 칸에 연필/지우개 적용**. Shift를 누르고 있는 동안의 연속 칠하기를 한 묶음(1단계)으로 기록하고 `keyup`(Shift)에서 확정. 채우기·스포이트 도구일 때는 그냥 이동.
  - `Home`/`End`: 행 처음/끝, `Ctrl+Home`/`Ctrl+End`: (0,0)/(15,15).
- 커서 이동 시 `aria-live`로 "5행 3열, 테라코타" 또는 "5행 3열, 빈 칸" 안내(8장).

## 6. 화면 구성

### 레이아웃 스케치 (모바일 기준, 위에서 아래로)

```
┌───────────────────────────────┐
│ ← 블로그로                  [◐] │  헤더: 돌아가기 링크 + 테마 토글 (merge-tiles와 동일)
│                               │
│ 모눈 수첩                       │  세리프 제목
│ ──                            │  강조색 짧은 선
│ 한 칸씩 찍어 작은 그림을 그려요.    │  보조 텍스트
│                               │
│ ┌───────────────────────────┐ │
│ │▦▦▦▦▦▦▦▦▦▦▦▦▦▦▦▦│ │  캔버스 320×320 (칸 20px)
│ │      ... 16 × 16 ...      │ │  1px --border 테두리
│ └───────────────────────────┘ │
│                               │
│ [✎][⌫][▨][⊙]   [↶][↷]          │  도구 4개 | 되돌리기·다시하기 (모두 44px 정사각)
│                               │
│ ■ 테라코타  #a4532c              │  현재 색
│ [■][■][■][■][■][■][■][■][■]    │  팔레트: 360px에서 9열 × 2행
│ [■][■][■][■][■][■][■][■][+]    │  (16색 + 직접 고르기)
│                               │
│ ☑ 격자선      [ 전체 지우기 ]     │  보조 도구
│                               │
│ 저장 크기 [1×][8×][16×][32×]    │  배율 세그먼트 + "256 × 256 px"
│ [      PNG로 저장       ]        │  주 버튼 (강조색 테두리, 폭 100%)
│ (iOS일 때만 안내 문구)            │
│                               │
│ 단축키: B 연필 · E 지우개 ...      │  <details>로 접힌 도움말 (보조 텍스트)
│           · · ·               │  푸터 구분 (블로그와 동일)
└───────────────────────────────┘
```

### 크기
- 본문 폭 `max-width: 28rem`(모바일), 가운데 정렬, 좌우 여백 16px 이상.
- **캔버스 표시 크기**: 사용 가능한 폭을 16의 배수로 내림해 칸 크기를 정수 px로 맞춘다(격자선이 흐려지지 않게).
  - `cell = clamp(floor(availableWidth / 16), 16, 32)`, `display = cell * 16`. JS에서 `ResizeObserver`로 캔버스 컨테이너 폭을 보고 계산해 `canvas.style.width/height`를 설정.
  - 360px 폭: 360 − 32(여백) = 328 → 칸 **20px**, 캔버스 **320px**. 414px: 382 → 칸 23px, 368px.
  - 캔버스 내부 해상도는 `display × devicePixelRatio`(정수로 반올림)로 두고 `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`, `imageSmoothingEnabled = false`.
- **팔레트 견본**: 최소 44×44px 터치 영역. 360px에서는 328px 폭에 `repeat(auto-fill, minmax(44px, 1fr))` 간격 4px → 6~7열로 자연스럽게 줄바꿈되어도 된다(위 스케치는 예시). 견본 모서리 `var(--radius)`(4px), 1px `--border` 테두리(아이보리 견본이 배경에 묻히지 않게).
- 도구·되돌리기·다시하기·테마 토글·격자선 토글(라벨 포함 영역)·배율 버튼·전체 지우기·저장 버튼: **모두 최소 44×44px**.
- 도구 아이콘은 인라인 SVG(`currentColor`), 선택된 도구는 `--code-bg` 바탕 + `--accent` 테두리 + 아이콘 `--accent`.

### 넓은 화면 확장 (`min-width: 768px`)
- 본문 폭 `max-width: 56rem`. 2열 그리드: 왼쪽 캔버스(칸 최대 32px → 512px), 오른쪽 세로 패널(도구 → 현재 색 → 팔레트 4열 → 격자선·전체 지우기 → 배율·저장 → 도움말).
- 단축키 도움말은 넓은 화면에서 펼친 상태가 기본.

### 색 토큰과 라이트/다크 모드
- 블로그 기본 토큰(`--bg`, `--text`, `--muted`, `--border`, `--accent`, `--code-bg`)을 `assets/style.css`와 같은 값으로 **앱 `style.css`에 복사해 정의**(merge-tiles와 동일, 블로그 CSS 참조 금지). 추가 토큰:
  - `--checker-a`, `--checker-b` (3장 값)
  - `--grid-line`: 라이트 `rgba(43, 39, 34, 0.14)`, 다크 `rgba(235, 229, 219, 0.14)`
  - `--grid-line-major`: 8칸마다 가운데 선, 라이트 `rgba(43, 39, 34, 0.28)`, 다크 `rgba(235, 229, 219, 0.28)` (16×16 중심 잡기용)
  - `--cursor`: `var(--accent)`
- 캔버스는 CSS 변수를 직접 못 쓰므로 `getComputedStyle(document.documentElement)`로 위 값을 읽어 그린다. **테마가 바뀌면 다시 읽고 다시 그린다**: `matchMedia('(prefers-color-scheme: dark)')`의 `change` + `<html>`의 `data-theme` 변경(`MutationObserver`).
- 그림의 색(팔레트·사용자 색)은 테마와 무관하게 그대로 그린다. PNG가 기준.
- 테마 처리: 블로그와 같은 방식. 기본 `prefers-color-scheme`, 수동 선택은 `<html data-theme>`, 저장 키 **`theme`**(블로그와 공유), `try/catch`. `<head>`에 인라인 테마 스크립트(merge-tiles `index.html`과 같은 코드). 토글 로직은 앱 `main.js`에 복사(블로그 `theme.js` 참조 금지), `aria-label` "다크 모드로 전환"/"라이트 모드로 전환" 갱신.
- 애니메이션: 테마 전환 색 변화 0.25s 정도만. `prefers-reduced-motion: reduce`에서 transition 끔. 그리기 자체에는 애니메이션 없음.

## 7. 렌더링 방식: `<canvas>` 선택

- **선택**: 화면 표시에 `<canvas>` 하나(그림 + 체커보드 + 격자선 + 커서/호버를 한 번에 다시 그림). PNG 내보내기는 별도 오프스크린 캔버스.
- **근거**
  1. 드래그 칠하기의 좌표 → 칸 계산이 단순하고(사각형 하나 기준), 브레젠험 선 잇기와 바로 맞물린다. DOM 256칸은 `elementFromPoint`/칸별 이벤트가 필요하고 터치 드래그에서 `pointerenter`가 칸마다 오지 않는다(포인터 캡처 시).
  2. 256칸 전체 다시 그리기는 1ms 미만이라 부분 갱신 최적화가 필요 없다. 코드가 "상태 → 전체 그리기" 한 방향으로 단순해진다.
  3. 격자선 토글·체커보드·커서를 그리기 순서로만 처리하면 되고, DOM 256개 요소 + 스타일 계산보다 가볍다.
  4. 고DPI 화면에서도 `devicePixelRatio` 처리로 선명하다.
- **단점과 보완**: 캔버스는 보조기기에 내용이 안 보인다 → 키보드 격자 커서 + `aria-live` 칸 안내 + 캔버스 `aria-label`/설명으로 보완(8장). 256개 버튼 격자(`role="grid"`)보다 Tab 부담도 적다.
- **그리기 순서**(`render()` 한 함수):
  1. 칸마다: 값이 `null`이면 체커보드(칸을 2×2로 나눠 `--checker-a/b` 교차), 아니면 색으로 칸 전체 `fillRect`.
  2. `showGrid`면 칸 경계에 1px 선(`--grid-line`), 8번째 경계는 `--grid-line-major`. 선은 0.5px 오프셋으로 선명하게(dpr 반영).
  3. 마우스 호버 칸 외곽선(마우스일 때만).
  4. 캔버스에 포커스가 있고 `:focus-visible` 상황(키보드로 들어온 경우)이면 격자 커서. 판단은 `canvas.matches(':focus-visible')`.
- 다시 그리기는 `requestAnimationFrame`으로 한 프레임에 한 번만(여러 이벤트가 몰려도).

## 8. 접근성

- **도구 버튼**: `<div role="group" aria-label="도구">` 안의 `<button type="button" aria-pressed="true|false" aria-label="연필 (B)">`. 아이콘만 있으므로 `aria-label` 필수, `title`도 같은 문구(마우스 툴팁).
- **되돌리기/다시하기**: `aria-label="되돌리기 (Ctrl+Z)"`/`"다시하기 (Ctrl+Shift+Z)"`, 불가능할 때 `disabled`.
- **팔레트**: `<div role="group" aria-label="색상 팔레트">` 안의 버튼, `aria-label="테라코타 #a4532c"`, `aria-pressed`. 직접 고르기는 `<label>` + `<input type="color" aria-label="색 직접 고르기">`, 사용자 색 견본은 `aria-label="직접 고른 색 #xxxxxx"`.
- **배율**: `<fieldset>` + `<legend>저장 크기</legend>` + 라디오(`<input type="radio" name="scale">`)를 버튼처럼 스타일. 라벨 "16배 (256 × 256 px)".
- **격자선**: `<input type="checkbox">` + `<label>격자선</label>`.
- **캔버스**: `tabindex="0"`, `role="img"`는 쓰지 않는다(키보드 조작 대상이므로). `aria-label="그림판 16×16"` + `aria-describedby`로 숨김 설명 "방향키로 칸 이동, 스페이스로 칠하기, Shift+방향키로 이어 칠하기". 내부에 대체 텍스트 `<canvas>그림판</canvas>`.
- **`aria-live="polite"` 영역 하나**(시각적으로 숨김):
  - 커서 이동: "5행 3열, 테라코타" / "5행 3열, 빈 칸" (행·열은 1부터).
  - 키보드로 칠함: "5행 3열 칠함" / 채우기 "12칸 채움" / 스포이트 "테라코타 선택, 연필로 전환".
  - 도구·색 전환(단축키로 했을 때만, 버튼 클릭은 `aria-pressed`로 충분): "지우개", "색: 하늘색".
  - 되돌리기/다시하기: "되돌림" / "다시 함", 전체 지우기, 저장 안내(2·4장).
  - 마우스·터치 획마다는 읽지 않는다(수다 방지).
  - 연속 이동 시 마지막 문구만 남도록 같은 노드의 `textContent`를 교체.
- **포커스 표시**: 전역 `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`. 캔버스는 외곽선 + 내부 격자 커서 둘 다.
- **대비**: UI 텍스트·아이콘 WCAG AA(보조 텍스트 `--muted`는 블로그와 같은 값으로 이미 AA). 선택 상태는 색 + 테두리 + 체크/`aria-pressed`로 중복 표현. 격자 커서는 이중선이라 어떤 칸 색 위에서도 보인다.
- 문서 `lang="ko"`, `<title>모눈 수첩 | 나의 블로그</title>`, `meta description`, viewport 메타 필수.

## 9. 파일 구조

```
apps/pixel-editor/
├── spec.md        # 이 문서
├── index.html     # 마크업, 인라인 테마 스크립트, style.css·main.js 로드
├── style.css      # 색 토큰(라이트/다크), 레이아웃(모바일 우선 → 768px 2열), 버튼·팔레트, reduced-motion
├── pixels.js      # 순수 로직: 격자 데이터, 채우기, 선 잇기, 직렬화 (DOM 접근 금지)
├── history.js     # 순수 로직: 되돌리기/다시하기 스택 (DOM 접근 금지)
├── png.js         # 순수 로직: RGBA 픽셀 데이터 생성, 파일 이름 (DOM 접근 금지)
├── palette.js     # 기본 팔레트 상수 + 색 이름 찾기 (DOM 접근 금지)
└── main.js        # 화면: 캔버스 그리기, 포인터·키보드 입력, 팔레트 UI, 저장/다운로드, localStorage, 테마 토글, aria-live
```

- 모든 경로는 상대 경로(`./style.css`, `./main.js`). `/`로 시작 금지. 돌아가기 링크는 `../../`.
- 브라우저 JS는 ES 모듈: `<script type="module" src="./main.js">`, `main.js`가 나머지를 `import`.
- 순수 모듈은 **입력을 변경하지 않고 새 값을 반환**(불변). Node에서 `import`해 테스트 가능해야 한다(`document`, `window`, `localStorage`, `ImageData` 사용 금지).

### `pixels.js` 공개 API
- `SIZE = 16`
- `createGrid() → (string|null)[]` — 길이 256, 모두 `null`
- `indexOf(x, y) → number`, `inBounds(x, y) → boolean`
- `getPixel(grid, x, y) → string|null`
- `setPixels(grid, points: {x,y}[], color: string|null) → grid` — 범위 밖 점은 무시. 바뀐 칸이 없으면 **같은 배열 참조를 반환**(변화 감지용).
- `floodFill(grid, x, y, color: string|null) → grid` — 4방향, 시작 칸과 같은 값(`null` 포함)만. 시작 칸이 이미 `color`면 같은 참조 반환. 재귀 금지(스택/큐 반복문).
- `linePoints(x0, y0, x1, y1) → {x,y}[]` — 브레젠험, 양 끝 포함, 대각선·역방향 모두 빈칸 없이(연속한 두 점은 체비쇼프 거리 1).
- `isEmpty(grid) → boolean`
- `normalizeColor(str) → string|null` — `#RGB`/`#RRGGBB` 대소문자 → 소문자 `#rrggbb`, 잘못되면 `null`
- `serialize(state) → string`, `deserialize(str) → state|null` — 2장 저장 형식. 검증 실패 시 `null`.

### `history.js` 공개 API
- `createHistory(present, limit = 50) → { past: [], present, future: [], limit }`
- `pushState(h, next) → h` — `next === h.present`(같은 참조)이거나 내용이 같으면 `h` 그대로. 아니면 `present`를 `past`에 넣고 `future` 비움, `past`가 `limit` 초과 시 앞에서 버림.
- `undo(h) → h`, `redo(h) → h` — 불가능하면 `h` 그대로
- `canUndo(h)`, `canRedo(h) → boolean`

### `png.js` 공개 API
- `hexToRgb(hex) → [r, g, b]`
- `toRGBA(grid, scale) → Uint8ClampedArray` — 길이 `(16·scale)² × 4`, 투명 칸 `0,0,0,0`, 색 칸 알파 255. `scale`은 1 이상 정수(아니면 예외).
- `SCALES = [1, 8, 16, 32]`, `DEFAULT_SCALE = 16`
- `makeFileName(date: Date, scale) → 'moneun-YYYYMMDD-HHmmss-16x.png'`

### `palette.js` 공개 API
- `PALETTE: { name: string, hex: string }[]` — 3장 표 16색, 순서 고정
- `colorName(hex) → string` — 팔레트 색이면 이름, 아니면 `'직접 고른 색'`
- `isLight(hex) → boolean` — 상대 휘도 0.5 이상(체크 아이콘 색 결정용)

### `main.js` 상태
`history`(present가 현재 그림), `stroke`(획 진행 중 작업 배열·직전 칸·pointerId), `tool`, `color`, `custom`, `showGrid`, `scale`, `cursor {x,y}`, `hover`. 획 중에는 `stroke.grid`를 그리고, 확정 시 `pushState`.

- 테스트 파일은 Build 범위에 넣지 않아도 된다. 원하면 Build가 `apps/pixel-editor/pixels.test.js` 등을 `node:assert/strict`로 추가해도 된다(`node apps/pixel-editor/pixels.test.js`로 실행, 배포에서 자동 제외).

## 10. 블로그 연동 (Embed 단계용 메모 — Build 범위 아님)

> 아래는 Embed 단계에서 처리한다. **Build 단계에서는 `apps/pixel-editor/` 밖의 파일(`scripts/`, `templates/`, `assets/` 등)을 건드리지 않는다.** `app.json`, `preview.svg`도 Embed 단계에서 만든다.

- 연동 구조는 이미 구현되어 있다: `scripts/build.js`가 `apps/{이름}/app.json`(`title`, `description`, `order`)과 `preview.svg`를 읽어 메인 페이지 "만든 것들" 카드를 만들고, `preview.svg`는 인라인으로 넣어 블로그 CSS(`assets/style.css`의 `.app-preview .pv-*`)로 색을 칠한다. `spec.md`, `review.md`, `app.json`, `preview.svg`, `*.test.js`는 `dist/`에 복사되지 않는다. 따라서 `scripts/build.js`는 수정할 필요가 없다.
- 앱 URL: `https://prupru885.github.io/my-blog/apps/pixel-editor/`

### `app.json`
```json
{
  "title": "모눈 수첩",
  "description": "16×16 모눈에 한 칸씩 색을 찍는 도트 그림판. 다 그리면 PNG로 저장해 보세요.",
  "order": 2
}
```

### `preview.svg` 아이디어
- merge-tiles처럼 `<svg class="app-preview" viewBox="0 0 120 120" ... aria-hidden="true" focusable="false">`, 색은 클래스로만(직접 색 금지).
- 바탕 `pv-board`(기존 클래스, `--code-bg`) 위에 16×16 모눈(칸 7.5) 중 아래 하트 도트 그림. 칸마다 `<rect x y width="7.5" height="7.5">`, 같은 클래스는 `<g class="...">`로 묶는다. 연한 격자선은 `<path class="pv-grid">` 하나로 그려도 좋다(선택).
- 도트 지도(`.` 빈 칸, `K` 외곽선, `A` 채움, `L` 하이라이트):

```
................
................
...KKK....KKK...
..KAAAK..KAAAK..
.KAAAAAKKAAAAAK.
.KALLAAAAAAAAAK.
.KALAAAAAAAAAAK.
.KAAAAAAAAAAAAK.
..KAAAAAAAAAAK..
...KAAAAAAAAK...
....KAAAAAAK....
.....KAAAAK.....
......KAAK......
.......KK.......
................
................
```

- `assets/style.css`에 추가할 클래스(Embed 단계):
  ```css
  .app-preview .pv-ink { fill: var(--text); }
  .app-preview .pv-fill { fill: var(--accent); }
  .app-preview .pv-light { fill: var(--bg); }
  .app-preview .pv-grid { fill: none; stroke: var(--border); stroke-width: 0.5; }
  ```
  (`K` → `pv-ink`, `A` → `pv-fill`, `L` → `pv-light`.) 라이트/다크 모두 블로그 변수로 자동 전환된다.

## 11. 검증 체크리스트 (Review 단계)

**순수 로직 (Node에서 import)**
- [ ] `createGrid()` 길이 256, 모두 `null`
- [ ] `linePoints(0,0,5,2)`, `(5,2,0,0)`, `(0,0,0,7)`, `(3,3,3,3)`: 양 끝 포함, 연속 점 사이 체비쇼프 거리 1, 중복 없음
- [ ] `setPixels`: 범위 밖 무시, 변화 없으면 같은 참조, 입력 배열 불변
- [ ] `floodFill`: 빈 판 전체 채우기 → 256칸, 닫힌 고리 안쪽만 채움(대각선 틈으로 새지 않음, 4방향), 시작 칸과 다른 색 경계에서 멈춤, `null` 영역 채우기와 색 영역을 `null`로 채우기 모두 동작, 같은 색이면 같은 참조, 큰 영역에서도 스택 넘침 없음
- [ ] `history`: 50단계 초과 시 오래된 것 버림, 새 push 후 `future` 비움, 같은 상태 push 무시, undo→redo가 원래 상태와 동일, 경계에서 undo/redo 무동작
- [ ] `toRGBA(grid, 16)` 길이 `256·256·4`, 원본 (x,y) 색이 출력 `[x·16 .. x·16+15] × [y·16 .. y·16+15]` 블록 전체에 동일, 투명 칸 알파 0, 색 칸 알파 255, `scale` 1에서 길이 1024
- [ ] `makeFileName`: 0 채움 정확(1월 1일 09:05:03 → `...0101-090503...`)
- [ ] `deserialize`: 길이 다름, 잘못된 색 문자열, 깨진 JSON, `v` 다름 → `null`
- [ ] `normalizeColor('#ABC')` → `#aabbcc`

**화면·동작 (브라우저)**
- [ ] 빠르게 대각선·곡선 드래그해도 칸이 끊기지 않음(마우스·터치)
- [ ] 캔버스 밖으로 드래그해도 획 유지, 경계까지 그려짐, 밖에서 놓아도 확정
- [ ] 한 획 = 되돌리기 1단계, 채우기·전체 지우기 1단계, 되돌리기→새로 그리기 시 다시하기 비활성
- [ ] 되돌리기/다시하기 버튼 `disabled` 상태가 스택과 일치
- [ ] 스포이트: 색 집은 뒤 연필로 전환, 빈 칸 → 지우개, 팔레트 밖 색은 사용자 색 슬롯에 들어감
- [ ] 사용자 지정 색 선택·재선택, 새로고침 후 유지
- [ ] 격자선 토글, PNG에 격자선·체커보드 없음
- [ ] PNG: 각 배율에서 이미지 크기 정확(16/128/256/512), 투명 칸이 실제 투명(이미지 편집기에서 확인), 경계 흐림 없음, 파일 이름 규칙
- [ ] 새로고침 후 그림·색·도구·격자선·배율 복원, 저장소 차단(메서드 예외) 상태에서 오류 없음, 손상된 저장값이면 빈 판
- [ ] 모바일 폭: 캔버스 위 드래그 중 스크롤·확대 없음, 캔버스 밖은 스크롤 정상, 두 번째 손가락 무시
- [ ] 키보드만으로: 도구 선택, 색 선택, 커서 이동, 칠하기, Shift 연속 칠하기, 채우기, 되돌리기, 저장까지 가능. 방향키가 페이지를 스크롤하지 않음
- [ ] 단축키가 한글 자판에서도 동작, `input[type=color]` 포커스 중에는 무시, `Ctrl+S`가 브라우저 저장 창을 띄우지 않음
- [ ] `aria-pressed`(도구·팔레트), `aria-live` 문구(커서·채우기·저장), `:focus-visible` 외곽선과 격자 커서
- [ ] 라이트/다크 전환 시 캔버스 체커보드·격자선이 즉시 다시 그려짐, 새로고침 깜빡임 없음, 블로그와 테마 공유(`theme` 키)
- [ ] 고DPI 화면에서 격자선 선명, 360/414px에서 칸 크기가 정수 px(20/23px)
- [ ] 360px / 414px 가로 스크롤·깨짐 없음, 모든 터치 대상 44px 이상, 768px 이상에서 2열
- [ ] 모든 경로 상대 경로, 콘솔 오류 없음, UI 색이 전부 CSS 변수(팔레트 데이터 제외)

## 12. 열린 질문 (사용자 확인 — 괄호 안이 기본값)

1. 앱 이름 "모눈 수첩"으로 괜찮은가? (기본: 모눈 수첩 / 대안: "도트 수첩", "한 칸 그림")
2. 도구를 연필·지우개·채우기·스포이트 4개로 충분한가? 직선·사각형·좌우 대칭 그리기가 필요한가? (기본: 4개만)
3. 기본 팔레트 16색 구성(3장 표)이 괜찮은가? 더 적게(8색) 또는 블로그 톤만으로 좁힐지? (기본: 16색 + 사용자 색 1칸)
4. PNG 배율 1×/8×/16×/32×, 기본 16×(256px)로 괜찮은가? (기본: 그대로)
5. 모바일에서 `navigator.share`로 사진 앱 저장·공유를 추가할지? (기본: 넣지 않음, `a[download]`만)
6. 전체 지우기에 확인 단계가 필요한가? (기본: 확인 없음, 되돌리기로 복구)
7. 되돌리기 50단계, 새로고침 시 기록 초기화로 괜찮은가? (기본: 그대로)
