# TODO

## 로드맵

- [x] Phase 0+1. 셋업, 게임 루프, 렌더링, 입력, 에셋 로딩
- [x] Phase 2. 타일맵, 카메라, 디버그 표시
- [x] Phase 3. 플레이어 칸 단위 이동, 타일 충돌
- [x] Phase 4. 맵 오브젝트(NPC), 오브젝트 충돌, 상호작용
- [x] Phase 5. 대화 시스템 (단독 버전), 입력 잠금
- [x] Phase 6. 이벤트 실행기, 스위치, 변수, 조건 분기, 아이템, 조건부 페이지 (+ 대사 비트음)
- [ ] Phase 7. 맵 이동, 게임 상태 정리, 최소 메뉴 ← **진행 중** (브랜치 `feat/map-transition-game-state`)
- [ ] Phase 8. 세이브 / 로드
- [ ] Phase 9. 작은 게임 1편 제작
- [ ] Phase 10. 에디터

---

## Phase 7 (진행 중)

**완료 기준:** 6-5 퍼즐로 문을 열고 들어가면 별도 맵 "비밀 정원"으로 이동하고, 정원 출구를 밟으면 들판의 문 앞으로 돌아온다. 메뉴(X/Esc)에서 녹슨 열쇠 보유 여부를 보고 소리를 켜고 끌 수 있다.
**견적:** 약 +450~550줄. 위험: 7-1(상태 위치 변경), 7-2(밟기 타이밍).

### 확정한 결정

- **상태는 수명으로 나눈다.**
  - 게임 내내 = `GameState`(스위치·변수·아이템, `mapId`, `player`). 세이브 단위.
  - 정적 = `database`, `world`(모든 맵·타일셋·시트).
  - 현재 맵 동안 = main의 `session`(맵·타일셋 참조, 오브젝트 런타임). 들어갈 때마다 새로 만든다.
  - 잠깐 = `dialogue`, `interpreter`, 메뉴, 전환. GameState에 넣지 않는다(실행 중 세이브 금지라 저장할 필요 없음).
  - Phase 6 메모의 "dialogue·interpreter를 GameState로"는 취소.
- **맵은 시작할 때 전부 미리 로드한다.** 목록은 `system.json` `"maps"`로 선언. 모든 맵의 참조·대사 폭·이동 목적지를 시작할 때 검사, 게임 중 비동기 없음.
- 시작 위치는 `system.json` `"start": { map, x, y, facing? }` (facing 기본 down). 걸을 수 있는 칸인지 시작할 때 검사.
- **전환 연출:** 검은 화면 페이드(나가기 0.2초 → 교체 → 들어오기 0.2초), `elapsed`에서 계산, 전환 중 입력 잠금.
- **이동:** `transfer` 명령 `{ map, x, y, facing? }`(facing 없으면 유지). 대기 명령이라 이동 뒤에도 같은 이벤트가 이어진다(실행기는 맵을 넘어 산다).
- **트리거:** 페이지 `trigger: "action" | "touch"`, 기본 `"action"`. `touch` + `solid: true`는 검증 오류.
  - 밟기는 **걸어서 도착했을 때만** 발동(`transfer`로 놓인 칸은 발동 안 함 → 무한 왕복 방지). 도착 칸에 밟기 이벤트가 있으면 다음 칸으로 이어 걷지 않고 멈춘다(`updatePlayer`가 `stopsAt` 판정 함수를 받음).
  - 조사는 "활성 페이지가 `action`이고 명령이 있을 때만". 명령 없는 오브젝트는 돌아보지도 않는다(열린 문 조사 문제 해결).
- **메뉴:** X/Esc로 열고 닫기, 필드에서 멈춰 있을 때만. 항목 아이템(보기 전용 하위 창, 가진 것만)·소리 켜기/끄기·닫기. `uiWindow.ts`(창 테두리, 대화창과 공유), `menu.ts`(dialogue와 같은 패턴). 소리 설정은 `audio.ts`에 두고 GameState에 넣지 않는다.
- **update 분기:** 전환 → 대화 → 실행기 → 메뉴 → 필드. if 사슬 유지(상태가 거의 겹치지 않음).
- **두 번째 맵:** 들판 오른쪽 아래 방을 건물(벽)로 채우고 문을 입구로. 문 페이지 1 = `touch` + `transfer garden`. `garden.json`에 방 안 표지판을 옮기고 출구 `touch` → 들판 문 앞.

### 7-1. 상태 정리 (동작 변화 없음)
- [x] `system.json` `maps`, `start` 추가와 검증 (`database.ts`)
- [x] `world.ts`: 선언된 맵 전부·시트 미리 로드, `checkWorld`(모든 맵의 참조·대사 폭, 시작 위치 통행)
- [x] `GameState`에 `mapId`, `player`(시작 위치로 생성), `placePlayer`(맵 이동용)
- [x] main: `session`(`createSession`), 시작 순서 재구성, `START_MAP` 하드코딩 제거
- [x] 검증: 빌드, Node(start 검증 오류, 새 게임 상태), 헤드리스 Chrome(시작 화면과 콘솔 에러 없음)

### 7-2. 맵 이동
- [ ] `transfer` 명령(대기)과 참조 검사(맵 선언, 도착 칸 범위·통행)
- [ ] 페이지 `trigger`, 조사 조건 변경, `touch` + `solid` 검증
- [ ] `updatePlayer`의 `stopsAt`과 도착 결과, 밟기 판정
- [ ] 전환 상태·페이드, `enterMap`
- [ ] `field.json` 건물·문, `garden.json`, `system.json` maps
- [ ] 검증: Node(검증 오류, 트리거, 무한 왕복 없음), 브라우저(왕복, 걷던 중 출구에서 멈춤, 페이드 중 입력 잠금)

### 7-3. 최소 메뉴
- [ ] `uiWindow.ts`, `menu.ts`, 취소 키, `setSoundEnabled`, update 분기
- [ ] 검증: 브라우저(열기 조건, 커서, 아이템 표시, 소리 끄기)

---

## Phase 6 기록

**완료 기준 퍼즐:** 상자(3, 17)를 조사하면 열쇠를 얻고, 오른쪽 아래 방의 문(25, 14)을 열쇠로 열면 문이 사라져 지나갈 수 있다. 연 상자를 다시 조사하면 "빈 상자다." 방 안에 표지판(27, 16).

| 단계 | 내용 |
|---|---|
| 6-1 | `system.json`·`items.json` 선언, `database.ts`(검증), `gameState.ts`(기본값으로 채움, 모르는 ID 예외), F3 상태 패널 |
| 6-2 | `events.ts`(명령 문법), `interpreter.ts`(프레임 스택, 대기 명령은 요청으로), update 분기 셋, `message` → `text` 명령 |
| (부가) | `audio.ts` 대사 비트음: 사각파 합성, 2글자마다, 문자·숫자만, 확인 키 프레임 제외, AudioContext 지연 생성 |
| 6-3 | `setSwitch`·`setVariable`(정수)·`if`, `switch`·`variable` 조건, `checkCondition`(gameState), 트리 순회 `forEachCommand`, 참조 검사 |
| 6-4 | `giveItem`·`takeItem`(`count` ≥ 1), `item` 조건(`atLeast` ≥ 1), 아이템 참조는 `items.json` 기준 |
| 6-5 | 오브젝트 `pages`(축약형 없음), 활성 페이지 매번 계산(`ConditionCheck` 함수로 받음), 예전 형식 필드 에러, 방 벽 타일과 퍼즐 배치 |

**구현 중 정한 작은 결정 (이유)**
- ID 앞뒤 공백 금지 (`"key "`는 눈으로 `"key"`와 구별되지 않는다). 목록 안 중복은 오류 (Set에 넣으면 조용히 합쳐진다).
- 아이템 `name` 필수 (기본값으로 id를 보여주면 빠뜨려도 눈치채기 어렵다).
- 조사한 프레임에는 실행기를 만들기만 하고 다음 프레임에 실행 (명령 실행 위치를 update 분기 하나로). Z → 창까지 1프레임 늦음은 체감 불가.
- 파싱(`parseCommands`)과 참조 검사(`checkCommandRefs`)를 나눔 (맵·선언 `Promise.all` 유지, `checkPagesFit`과 같은 "파싱 → 나중 검사" 구조).
- 조건 평가는 실행기가 아니라 `gameState` (묻는 쪽이 `if`와 페이지 둘, 둘 다 이미 gameState에 의존).
- 실행기는 상태를 모듈 전역이 아니라 인자로 받음.
- `then`은 필수, `else`는 있으면 비어 있으면 안 됨 (`then`이 비어야 하면 조건을 뒤집는다).
- 변수 값 정수만 (`==` 비교가 부동소수점 오차로 틀어지지 않게). 변수끼리 계산 없음.
- `count`·`atLeast`는 1 이상, 필수. "가지고 있지 않다"는 `atLeast: 1`의 `else`.
- 아이템 획득 안내문 자동 표시 없음. `text` 명령으로 직접 쓴다 (연출을 데이터가 정하게).
- 오브젝트는 항상 `pages` (축약형 없음 = 택일 필드 없음). `facing`은 런타임 상태라 오브젝트에 하나.
- 활성 페이지가 없는 오브젝트 허용 ("스위치가 켜지면 나타나는" 오브젝트용).
- 겉모습 없음 + `solid` = 보이지 않는 벽, 허용 (F2 격자에 보임).
- 스프라이트는 비활성 페이지 것까지 미리 로드 (페이지가 바뀌는 순간 이미지가 없으면 안 그려진다).
- 같은 칸 오브젝트 하나 규칙 유지 (닫힌/열린 문을 두 오브젝트로 두지 않고 페이지로).
- 비트음은 Phase 6 범위 밖이지만 대화 코드 맥락이 살아 있을 때 같은 브랜치의 별도 커밋으로.

**측정하지 못한 것 / 확인할 것:** 연속 `text` 사이 1프레임 창 깜빡임(다음 프레임 이어가기의 부작용). 거슬리면 대화가 닫힌 프레임에 실행기를 바로 이어가도록 바꾼다(입력을 읽지 않으므로 안전).

---

## 이후 Phase로 넘길 메모

- 대사에 아이템 이름 넣기(`\item[key]` 같은 치환)는 필요해지면.
- **Phase 8:** 대화·이벤트 실행 중 세이브는 허용하지 않는 것을 기본으로. 저장 = GameState(스위치·변수·아이템 Map은 직렬화 시 변환, `mapId`, 플레이어 위치·방향). 오브젝트는 맵에 들어갈 때 정의로부터 다시 만들고 상태 변화는 페이지가 스위치에서 계산하므로 저장하지 않는다. 불러오기는 GameState를 만든 뒤 `createSession(gameState.mapId)`. 플레이어는 객체를 갈아 끼우지 말고 값을 바꾼다(`placePlayer`처럼).
- 반환값 없는 `switch`(`checkCommandRefs`, 실행기)는 명령이 늘 때 case 누락을 컴파일러가 잡지 못한다. 명령이 더 늘면 `never` 검사 도입.
- 이동 중에 누른 확인 키는 버려진다 (지금까지 불편 없음).
- color 오브젝트도 조사하면 런타임 `facing`이 바뀐다 (겉모습엔 영향 없음). 방향 고정 속성은 필요해지면.
- upper 레이어는 항상 캐릭터를 덮는다 (나무 앞에 서도 잎이 머리를 덮을 수 있음). y 정렬은 스프라이트가 16px보다 커질 때.
- 맵 JSON, `player.png` 생성 스크립트는 저장소 밖에 있다 (맵은 직접 편집, NPC 시트는 `tools/`).
- 헤드리스 Chrome + CDP(`Input.dispatchKeyEvent`, `Page.captureScreenshot`)로 키 입력 시나리오를 자동 확인할 수 있다 (스크립트는 저장소 밖).

---

## 완료 요약

Phase 5까지의 단계별 상세 기록(결정 이유, 측정값, 커밋 해시)은 정리 전 TODO.md에 있다: `git show 61cc3b3:TODO.md`

| Phase | 브랜치 / PR | 핵심 |
|---|---|---|
| 0+1 | (main) | Vite+TS, 정수 배율 canvas, rAF 루프(dt 초, 상한 0.1), 입력 held/pressed, 디버그 오버레이, Promise 이미지 로딩 |
| 2 | `feat/tilemap-camera` #1 | JSON 맵·타일셋과 검증, lower/upper 레이어, 카메라·컬링, F2 격자 |
| 3 | `feat/player-movement-collision` #2 | 논리/표시 위치 분리, 칸 예약, 남은 시간 이어 쓰기, `passable`, 스프라이트 시트·걷기 애니메이션 |
| 4 | `feat/map-objects` #3 | 오브젝트 정의/런타임 분리, `validate`·`direction`·`characterSprite` 분리, NPC 시트 생성기, 오브젝트 충돌, 확인 키 조사 |
| 5 | `feat/dialogue-system` #4 | Galmuri11 + A'안 선명 글자(측정으로 결정), 대화창, 입력 잠금 분기, 타자기·▼ |
| 6 | `feat/event-system` | 선언/상태 분리, 명령 트리와 스택 실행기, 스위치·변수·아이템·조건, 조건부 페이지, 상자·열쇠·문 퍼즐, 대사 비트음 |
