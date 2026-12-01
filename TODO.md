# TODO

## 로드맵

- [x] Phase 0+1. 셋업, 게임 루프, 렌더링, 입력, 에셋 로딩
- [x] Phase 2. 타일맵, 카메라, 디버그 표시
- [x] Phase 3. 플레이어 칸 단위 이동, 타일 충돌
- [x] Phase 4. 맵 오브젝트(NPC), 오브젝트 충돌, 상호작용
- [x] Phase 5. 대화 시스템 (단독 버전), 입력 잠금
- [ ] Phase 6. 이벤트 실행기, 스위치, 변수, 조건 분기, 아이템 ← **진행 중** (브랜치 `feat/event-system`)
- [ ] Phase 7. 맵 이동, 게임 상태 정리, 최소 메뉴
- [ ] Phase 8. 세이브 / 로드
- [ ] Phase 9. 작은 게임 1편 제작
- [ ] Phase 10. 에디터

---

## Phase 6 (진행 중)

**완료 기준 퍼즐:** 상자를 조사하면 열쇠를 얻고, 열쇠로 문을 열면 문이 사라져 지나갈 수 있다. 연 상자를 다시 조사하면 다른 대사.
**견적:** 약 +550~650줄. 위험: 6-2(개념), 6-5(데이터 구조 변경).

### 확정한 결정

- **오브젝트 상태 변화 = 조건부 페이지.** 페이지마다 조건, 겉모습(없으면 안 그림), solid, 명령. 조건이 맞는 마지막 페이지가 활성. 상태는 스위치에서 계산되므로 따로 저장하지 않는다.
- **명령:** 중첩 트리, `type` 필드로 구분.
  - `text`(`pages`, `message` 필드는 제거하고 이것으로 통일) / `setSwitch`(`id`, `value`) / `setVariable`(`id`, `op`: `set`·`add`, `value`) / `giveItem`·`takeItem`(`id`, `count`) / `if`(`condition`, `then`, `else`?)
- **조건:** `switch`(`id`, `value`) / `variable`(`id`, `op`: `==` `!=` `>` `>=` `<` `<=`, `value`) / `item`(`id`, `atLeast`). `if`와 페이지 조건이 같은 형식. 복합 조건 없음(중첩 `if`).
- **ID 선언:** `data/system.json`(`switches`, `variables`), `data/items.json`(`id`, `name`). 맵 로드 때 모든 참조를 검증.
- **모듈:** `database.ts`(정적 선언, 읽기 전용) / `gameState.ts`(스위치·변수·아이템 런타임 값, 함수로만 변경, 모르는 ID는 예외) / `events.ts`(명령·조건 타입과 검증) / `interpreter.ts`(스택 실행, 대화를 직접 열지 않고 결과로 요청).
- **update 분기:** 대화 중 → 대화 / 이벤트 실행 중 → 실행기 / 그 외 → 조사, 이동. 대화가 닫히면 **다음 프레임**에 실행기를 이어간다.
- 실행 조건은 조사만 (밟기는 Phase 7). 조사 대상 자동 돌아보기 유지.
- 가진 것보다 많이 `takeItem` → 콘솔 에러 + 0으로 맞춤.
- 디버그: F3 상태 패널(스위치, 변수, 아이템). F3의 브라우저 찾기 동작을 막는다.
- GameState는 지금은 스위치·변수·아이템만. Phase 7에서 플레이어, 맵, 오브젝트, 대화를 합친다.

### 6-1. 상태와 선언 (+100줄)
- [x] `public/data/system.json` `{ "switches": ["chest_opened", "door_open"], "variables": ["talk_count"] }`
- [x] `public/data/items.json` `[ { "id": "key", "name": "녹슨 열쇠" } ]`
- [x] `database.ts`: `Database`(switches·variables `ReadonlySet`, items `ReadonlyMap`), `loadDatabase`(두 파일 `Promise.all`), 검증(배열, 빈 ID, 목록 내 중복, `name`)
- [x] `gameState.ts`: `createGameState(db)`(스위치 false, 변수 0, 아이템 0개로 채움), `getSwitch`·`setSwitch`·`getVariable`·`setVariable`·`getItemCount`·`changeItemCount`, `describeGameState`
- [x] `debug.ts` 상태 패널 토글, `input.ts` F3 차단, `main.ts` 로드·생성·F3·표시
- [x] 검증: 빌드, Node로 선언 검증 에러와 gameState 동작(모르는 ID 예외, 0 미만 → 0), 브라우저 F3 패널(기본값 표시가 정상)

### 6-2. 실행기와 대사 흡수 (+180줄, 핵심)
- [x] `events.ts` 명령 타입·검증, `interpreter.ts`(스택, 대기), `text` 명령, update 분기 셋, `message` 제거·`field.json` 변환

### 6-3. 스위치, 변수, 조건 분기 (+100줄)
- [ ] `setSwitch`, `setVariable`, `if`, 조건 평가, ID 참조 검증

### 6-4. 아이템 (+50줄)
- [ ] `giveItem`, `takeItem`, `item` 조건

### 6-5. 조건부 페이지와 퍼즐 (+150줄)
- [ ] 오브젝트 페이지 구조, 활성 페이지 계산(충돌·그리기·조사), Phase 4 검증 규칙 재검토, 상자/열쇠/문 퍼즐 배치

---

## 이후 Phase로 넘길 메모

- **Phase 7:** 대사 비트음(Phase 6 중 추가, `audio.ts`)의 끄기·음량은 최소 메뉴와 함께. `dialogue`·오브젝트·플레이어를 GameState로. 대사 폭 검증은 지금 `START_MAP`만 하므로 맵을 불러올 때마다로. 메뉴가 생겨 update 분기가 넷이 되면 구조 재검토. 밟기 트리거는 맵 이동과 함께.
- **Phase 8:** 대화·이벤트 실행 중 세이브는 허용하지 않는 것을 기본으로. GameState의 Map은 직렬화 시 변환 필요.
- 이동 중에 누른 확인 키는 버려진다 (지금까지 불편 없음).
- color 오브젝트도 조사하면 런타임 `facing`이 바뀐다 (겉모습엔 영향 없음). 방향 고정 속성은 필요해지면.
- upper 레이어는 항상 캐릭터를 덮는다 (나무 앞에 서도 잎이 머리를 덮을 수 있음). y 정렬은 스프라이트가 16px보다 커질 때.
- 맵 JSON, `player.png` 생성 스크립트는 저장소 밖에 있다 (맵은 직접 편집, NPC 시트는 `tools/`).
- 헤드리스 Chrome + CDP(`Input.dispatchKeyEvent`, `Page.captureScreenshot`)로 키 입력 시나리오를 자동 확인할 수 있다 (스크립트는 저장소 밖).

---

## 완료 요약

단계별 상세 기록(결정 이유, 측정값, 커밋 해시)은 정리 전 TODO.md에 있다: `git show 61cc3b3:TODO.md`

| Phase | 브랜치 / PR | 핵심 |
|---|---|---|
| 0+1 | (main) | Vite+TS, 정수 배율 canvas, rAF 루프(dt 초, 상한 0.1), 입력 held/pressed, 디버그 오버레이, Promise 이미지 로딩 |
| 2 | `feat/tilemap-camera` #1 | JSON 맵·타일셋과 검증, lower/upper 레이어, 카메라·컬링, F2 격자 |
| 3 | `feat/player-movement-collision` #2 | 논리/표시 위치 분리, 칸 예약, 남은 시간 이어 쓰기, `passable`, 스프라이트 시트·걷기 애니메이션 |
| 4 | `feat/map-objects` #3 | 오브젝트 정의/런타임 분리, `validate`·`direction`·`characterSprite` 분리, NPC 시트 생성기, 오브젝트 충돌, 확인 키 조사 |
| 5 | `feat/dialogue-system` #4 | Galmuri11 + A'안 선명 글자(측정으로 결정), 대화창, 입력 잠금 분기, 타자기·▼ |
