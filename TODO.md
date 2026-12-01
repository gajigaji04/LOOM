# TODO

## 로드맵

- [x] Phase 0+1. 셋업, 게임 루프, 렌더링, 입력, 에셋 로딩
- [x] Phase 2. 타일맵, 카메라, 디버그 표시
- [x] Phase 3. 플레이어 칸 단위 이동, 타일 충돌
- [x] Phase 4. 맵 오브젝트(NPC), 오브젝트 충돌, 상호작용
- [x] Phase 5. 대화 시스템 (단독 버전), 입력 잠금
- [x] Phase 6. 이벤트 실행기, 스위치, 변수, 조건 분기, 아이템, 조건부 페이지 (+ 대사 비트음)
- [ ] Phase 7. 맵 이동, 게임 상태 정리, 최소 메뉴 ← **다음** (설계 전)
- [ ] Phase 8. 세이브 / 로드
- [ ] Phase 9. 작은 게임 1편 제작
- [ ] Phase 10. 에디터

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

**측정하지 못한 것 / 확인할 것:** 연속 `text` 사이 1프레임 창 깜빡임(다음 프레임 이어가기의 부작용). 거슬리면 대화가 닫힌 프레임에 실행기를 바로 이어가도록 바꾼다(입력을 읽지 않으므로 안전).

---

## 이후 Phase로 넘길 메모

- **Phase 7:**
  - 대사 비트음의 끄기·음량은 최소 메뉴와 함께.
  - `dialogue`·`interpreter`·오브젝트·플레이어를 GameState로. 메뉴가 생겨 update 분기가 넷이 되면 구조 재검토.
  - 시작 시 검사(참조·대사 폭)는 지금 `START_MAP`만 한다. 맵을 불러올 때마다로.
  - 밟기 트리거는 맵 이동과 함께. 지금 겉모습 없는·통과 가능한 페이지(열린 문)도 조사하면 "반응"으로 쳐서 그 프레임 이동을 건너뛴다(명령이 없어 눈에 띄지 않음). 트리거를 정할 때 함께 정리.
  - 대사에 아이템 이름 넣기(`\item[key]` 같은 치환)는 필요해지면.
- **Phase 8:** 대화·이벤트 실행 중 세이브는 허용하지 않는 것을 기본으로. GameState의 Map은 직렬화 시 변환 필요. 오브젝트 상태는 페이지가 스위치에서 계산되므로 저장할 것은 스위치·변수·아이템과 오브젝트 위치·방향뿐.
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
