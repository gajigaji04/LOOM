# TODO

## 로드맵

- [x] Phase 0+1. 셋업, 게임 루프, 렌더링, 입력, 에셋 로딩
- [x] Phase 2. 타일맵, 카메라, 디버그 표시
- [x] Phase 3. 플레이어 칸 단위 이동, 타일 충돌
- [x] Phase 4. 맵 오브젝트(NPC), 오브젝트 충돌, 상호작용
- [x] Phase 5. 대화 시스템 (단독 버전), 입력 잠금
- [ ] Phase 6. 이벤트 실행기, 스위치, 변수, 조건 분기, 아이템 ← **다음**
- [ ] Phase 7. 맵 이동, 게임 상태 정리, 최소 메뉴
- [ ] Phase 8. 세이브 / 로드
- [ ] Phase 9. 작은 게임 1편 제작
- [ ] Phase 10. 에디터

---

## Phase 6 (다음)

- [ ] `feat/dialogue-system` PR 및 머지
- [ ] 설계 검토: 이벤트 데이터 형식(명령 목록), 이벤트 실행기(대기하는 명령, 대화를 명령으로 흡수), 스위치, 변수, 조건 분기, 아이템(id와 개수), 작업 목록
- [ ] 구현 (설계 확정 후 단계별로)

---

## 완료: Phase 5 (브랜치 `feat/dialogue-system`)

- [x] `feat/map-objects` PR 및 머지 (#3)
- [x] 설계 검토와 견적 (예상 +300~350줄, 새 파일 `dialogue.ts`, 커밋 4개 → 실제로는 `pixelText.ts`도 추가)
- [x] 브랜치 생성 `feat/dialogue-system`
- [x] 구현 (5-1 → 5-2 → 5-3 → 5-4)

### 확정한 결정

- [x] 진행 순서: **5-1 폰트 시험을 가장 먼저**. 결과를 보고 5-2의 그리기 방식을 확정한다
- [x] 글자 그리기: 픽셀 웹폰트 + canvas. 5-1 측정 결과 `fillText` 그대로(A안)는 흐려서 **A'안**(x + 0.5, 알파 임계값)으로 확정
- [x] 폰트: Galmuri (SIL OFL). 폰트 파일과 라이선스는 `public/assets/fonts/`
- [x] 대사 데이터: 오브젝트의 `message` 배열 (선택 필드, 원소 하나 = 한 페이지, 줄바꿈은 `\n` 직접). Phase 6에서 이벤트 명령으로 흡수할 임시 형식
- [x] 줄바꿈: 데이터에 직접 적고, 로드할 때 줄 수와 창 너비(`measureText`)를 검증
- [x] 페이지당 3줄
- [x] 대화창은 월드 렌더링과 분리: upper 레이어와 디버그 격자까지 그리고 `ctx.restore()`한 뒤, 화면 좌표로 그린다. 이름 창, 선택지가 나중에 추가되어도 같은 "화면 고정 UI" 자리에 더한다
- [x] 입력 잠금: update 안에서 분기 하나. 대화 중에는 대화 진행 입력만 처리하고 조사, 이동은 하지 않는다
- [x] 대화가 끝나는 프레임에는 이동 입력을 처리하지 않는다 (닫는 프레임은 대화 분기에서 끝남). 방향키를 계속 누르고 있으면 다음 프레임부터 걷는다
- [x] 타자기 효과: Phase 5에 포함 (5-4)
- [x] 브랜치: `feat/dialogue-system`

### 5-1. 폰트 시험 — `a013cb1` (시험 패널 제거는 5-2 커밋)
- [x] 폰트 확보: Galmuri v2.40.4 공식 릴리스에서 `Galmuri11.woff2`(권장 12px, 약 500KB)와 `OFL.txt`
- [x] `assets.ts`: `loadFont(family, path)` — `FontFace` API, `BASE_URL` 기준 경로, 실패 시 경로가 담긴 에러
- [x] `main.ts` 시작 순서에 폰트 로드 추가 (이미지, 맵과 함께 `Promise.all`)
- [x] 임시 시험 패널 `fontTest.ts` (F3 토글, 화면 좌표, F3은 `input.ts`에서 브라우저 기본 동작 차단): 권장 크기 / 다른 크기, 정수 / 소수 좌표, 대조용 시스템 폰트, 한글·영문·숫자·문장부호 샘플
- [x] 객관 지표: 시험 글자 영역의 "중간색 픽셀 수"를 `getImageData`로 세서 디버그에 표시 (0이면 완전히 선명)
- [x] 헤드리스 Chrome 사전 측정 (아래 결과)
- [x] 결정: **A'안** (x + 0.5로 그린 뒤 알파 임계값 128로 0/255 분리). 시험 패널(`fontTest.ts`)과 F3 차단 제거

#### 5-1 사전 측정 결과 (헤드리스 Chrome, 대화창 배경 위 흰 글자, 중간색 / 칠한 픽셀)
- 12px 정수 x: 818 / 1044 — 대부분 회색. 획 일부가 흐림
- 12px x +0.5: 530 / 806 — 획 전체가 고르게 회색
- 11px, 13px: 더 나쁨 / 시스템 sans-serif 12px: 1088 / 1091 (거의 전부 회색)
- y 오프셋(0 ~ 0.75)은 결과 차이 없음 → Chrome이 글자 y를 정수 픽셀로 맞춤
- A' x +0.5, 임계 128 / 64: 칠한 픽셀 657 / 657 — 임계값과 무관하게 같음 = 안정, 모양도 깨끗
- A' 정수 x, 임계 128 / 64: 456 / 856 — 임계값에 따라 획이 끊기거나 뭉툭 = 불안정
- 한글 1자 12px → 대화창 글자 영역 288px에 24자

### 5-2. 대화창 그리기 — `c8b2e73`
- [x] `pixelText.ts`: A'안 한 줄 그리기(`drawLine`, 줄 이미지 캐시), 폭 재기(`measureLine`), 폰트 상수
- [x] `dialogue.ts`: `Dialogue`(`pages`, `pageIndex`, `elapsed`), `openDialogue`, `checkPagesFit`(3줄, 288px = 한글 24자), `drawDialogue`
- [x] `mapObjects.ts`: `message` 선택 필드, JSON 모양 검증 (비어 있지 않은 문자열 배열)
- [x] `main.ts`: 폰트 로드 뒤 대사 폭 검증, 조사 → 대화 열기, 화면 고정 UI 자리에 그리기, 디버그 `대화 n/m 페이지`, `START_MAP` 상수
- [x] `field.json`: 표지판 1페이지 2줄, villager 3페이지(1~3줄), traveler 2페이지
- [x] 검증: 빌드, CDP로 키 입력해 villager / 표지판 대화창 캡처, 폭 검증(24자 통과, 25자 실패), 줄 수 검증, `message` 모양 검증 6종
- [x] 브라우저 확인

### 5-3. 입력 잠금과 흐름 — `5e17bfe`
- [x] `dialogue.ts`: `updateDialogue(dialogue, dt, confirmPressed)` → `'open' | 'closed'`. 넘기면 `elapsed` 초기화. 닫기(`dialogue = null`)는 `main.ts`가 결과를 보고 한다
- [x] `main.ts` update 맨 앞 분기: 대화 중 → `updateDialogue`만, 아니면 → 조사 / 이동
- [x] 같은 확인 키가 두 번 쓰이지 않음: 여는 Z는 첫 페이지를 넘기지 않고, 닫는 Z는 다시 말을 걸지 않음. 닫는 프레임에는 이동하지 않음
- [x] 검증: CDP 시나리오 — 대화 중 방향키 무시, Z로 1 → 2 → 3페이지 → 닫힘, 닫은 뒤 재오픈 없음(조사 횟수 그대로), 다시 Z로 재대화, 방향키를 누른 채 닫으면 이후 걷기
- [x] 브라우저 확인

### 5-4. 타자기 효과
- [x] `dialogue.ts`: 보이는 글자 수 = `floor(elapsed × 30자/초)` (줄바꿈 제외), 별도 타이머 없음
- [x] 나오는 중에 확인 키 → 전부 보이기만 (건너뛰기 = `elapsed`를 "다 나온 시점 + 한 글자분"으로 옮김, 부동소수점 누락 방지)
- [x] ▼ 넘김 표시: 다 나온 뒤에만, 0.4초 간격 깜빡임, "다 나온 뒤 흐른 시간"에서 계산. 5×3 픽셀 `fillRect`
- [x] `pixelText.ts`: `drawLine`의 `visibleChars` — 잘린 문자열 이미지를 새로 만들지 않고 전체 줄 이미지에서 앞부분 폭만큼 잘라 그림 (캐시가 글자 수만큼 늘지 않게)
- [x] 디버그: `대화 n/m 페이지, 글자 a/b`
- [x] 검증: 빌드, Node로 진행/건너뛰기/넘기기/닫기 흐름과 길이 1~300 건너뛰기 누락 0건, CDP 캡처(중간 10/21자, 완료 + ▼)
- [ ] 브라우저 확인

### 다음 단계로 넘길 메모

- `message`는 Phase 6에서 이벤트 명령("대사 표시")으로 흡수한다. 대화창은 그대로 두고, "누가 대화를 여는가"만 `tryInteract` → 이벤트 실행기로 바뀐다. 실행기는 대화가 닫힐 때까지 다음 명령으로 넘어가지 않고 기다려야 한다.
- update의 대화/필드 분기는 Phase 6에서 "이벤트 실행 중" 분기로 넓어진다. 메뉴(Phase 7)가 생겨 분기가 셋 이상이 되면 구조를 다시 본다.
- 대화 상태(`dialogue`)는 `main.ts`의 변수다. Phase 7에서 GameState로 옮긴다. 대화 중 세이브는 허용하지 않는 것을 기본으로 한다 (Phase 8).
- 대사 폭 검증은 시작 맵(`START_MAP`)만 한다. Phase 7에서 맵을 불러올 때마다 하도록 옮긴다.
- 이동 중에 누른 확인 키는 여전히 버려진다 (Phase 4 메모). 대화 흐름에서는 불편이 없었다.
- 헤드리스 Chrome + CDP(`Input.dispatchKeyEvent`, `Page.captureScreenshot`)로 키 입력 시나리오를 자동으로 확인할 수 있다. 스크립트는 저장소 밖(임시 폴더)에 있다.

---

## 완료: Phase 4 (브랜치 `feat/map-objects`)

- [x] `feat/player-movement-collision` PR 및 머지 (#2)
- [x] 설계 검토: 맵 오브젝트 데이터 구조, NPC 배치, 오브젝트 충돌, 조사 키와 상호작용 대상 탐색, y 정렬, 작업 목록
- [x] 브랜치 생성 `feat/map-objects`
- [x] 구현 (4-1 → 4-2 → 4-3)

### 확정한 결정

- [x] 오브젝트 데이터 위치: 맵 JSON 안의 `objects` 배열 (별도 파일 아님)
- [x] `solid`: 기본값 없는 필수 필드 (`passable`과 같은 규칙)
- [x] 겉모습: `sprite`(시트 이름)와 `color` 중 정확히 하나
- [x] `text`(대사), `trigger`(실행 조건)는 아직 넣지 않음 (Phase 5, 6에서 결정)
- [x] 확인 키: `KeyZ`, `Space`, `Enter`. `isPressed`(방금 누름) 기준이라 누르고 있어도 반복되지 않음
- [x] 그리기 순서: 고정 순서 lower → 오브젝트 → 플레이어 → upper (y 정렬은 하지 않음)
- [x] NPC 이동: Phase 4에서 제외
- [x] NPC 스프라이트: 플레이어와 같은 48×64 시트 규격, 생성 스크립트는 `tools/`에, PNG는 `public/assets/`에
- [x] `test.png` 삭제 (맵 오브젝트로 대체)
- [x] 정의/상태 분리: `MapObjectDef`(JSON, 읽기 전용)와 `MapObject`(런타임: 위치, 방향). 충돌, 조사, 그리기는 모두 `MapObject`를 받는다
- [x] 의존 방향: `tilemap.ts` → `mapObjects.ts` 한 방향. 공통 JSON 검증 함수는 `validate.ts`로 분리해 순환을 막는다
- [x] 모듈 분리 (A안): `validate.ts`(JSON 검증), `direction.ts`(방향, 의존 없음), `characterSprite.ts`(시트 그리기). `player.ts`는 플레이어 이동만, `mapObjects.ts`는 오브젝트 정의와 런타임 상태
- [x] `objects` 필드: 모든 맵에 필수. 오브젝트가 없으면 `"objects": []`, 누락은 검증 오류
- [x] `facing`: 생략하면 `"down"` (빠뜨려도 화면에서 바로 보이므로 조용한 버그가 아님)
- [x] 통행 불가 타일 위의 오브젝트는 허용, 같은 칸에 오브젝트 둘 이상은 검증 오류

### 의존 그래프 (순환 없음, 화살표 = import)

```
direction.ts, constants.ts, assets.ts, validate.ts   ← 다른 모듈을 import하지 않음
characterSprite.ts → constants, direction
player.ts          → constants, direction, characterSprite
mapObjects.ts      → constants, direction, characterSprite, validate, assets
tilemap.ts         → constants, assets, validate, mapObjects
main.ts            → 전부
```

### 4-1. 오브젝트 데이터와 그리기 — `7906bee`
- [x] ① `validate.ts`: `tilemap.ts`의 `JsonObject`, `isObject`, `fail`, `readString`, `readBoolean`, `readPositiveInt` 이동, `readInteger` 추가 (동작 변경 없음)
- [x] ② `direction.ts`: `Direction`, `DIRECTION_VECTORS`, `oppositeDirection` (import 없음)
- [x] ③ `characterSprite.ts`: 시트 배치(행/열 상수), `drawCharacterFrame(ctx, sheet, x, y, facing, column)`. `player.ts`는 프레임 선택만 하고 이 함수로 그림
- [x] ④ `mapObjects.ts`: `MapObjectDef`(readonly, `appearance`는 판별 유니온), `MapObject`(`def`, `tileX`, `tileY`, `facing`), `parseObjects`, `createMapObjects`, `loadObjectSprites`, `drawMapObjects`
- [x] ⑤ `tilemap.ts`: `TileMap.objects`, `parseMap`에서 `parseObjects` 호출 (`objects` 필수)
- [x] ⑥ `tools/make-npc-sprite.mjs` → `public/assets/npc.png` (Node 내장 `zlib`, 의존성 추가 없음)
- [x] ⑦ `field.json`: 표지판 (3, 3) color, NPC (12, 8) down, NPC (5, 11) right
- [x] ⑧ `main.ts`: 시작 순서에 스프라이트 로딩, 런타임 오브젝트 생성, 그리기 순서 lower → 오브젝트 → 플레이어 → upper
- [x] ⑨ `testImage` 코드와 `public/assets/test.png` 삭제, `CLAUDE.md` 구조 설명과 `assets.ts` 주석 예시 경로 수정
- [x] 검증: 단계마다 `npm run build`, 브라우저 확인, 검증 에러 9종은 Node에서 `parseObjects`에 직접 넣어 확인

### 4-2. 오브젝트 충돌 — `fdc85b4`
- [x] `mapObjects.ts`: `findObjectAt`, `isBlockedByObject` (런타임 위치 기준 선형 탐색)
- [x] `main.ts`: `getBlockReason`(타일 → 오브젝트 순) 하나로 `canEnter`와 디버그 표시가 같은 판정을 씀. `player.ts`는 변경 없음
- [x] F2 격자: 막힌 이유별 색 (빨강 = 타일, 보라 = solid 오브젝트)
- [x] 디버그 앞 칸: 막힌 이유, 오브젝트 id / solid / 런타임 위치와 방향
- [x] 브라우저 확인

### 4-3. 상호작용 — `99529f9`
- [x] `isConfirmPressed` (`main.ts`): `KeyZ` / `Space` / `Enter`, `isPressed` 기준이라 누르고 있어도 한 번만
- [x] `tryInteract`: 멈춰 있을 때만, 앞 칸의 오브젝트를 런타임 위치로 찾음
- [x] update 순서: 조사 → (조사하지 않았으면) 이동. 조사한 프레임에는 이동하지 않음
- [x] 반응: 대상의 런타임 `facing`을 `oppositeDirection(플레이어 방향)`으로. 정의는 건드리지 않음
- [x] 디버그: `조사 <id> (누적 N회)`
- [x] 브라우저 확인

### 다음 단계로 넘길 메모

- Phase 3 메모의 "NPC가 생기면 y 정렬이 필요하다"는 정정한다. 스프라이트가 16×16이면 캐릭터끼리 겹치지 않는다. y 정렬은 스프라이트가 한 칸보다 키가 커질 때 필요하다.
- 이동 중에 누른 확인 키는 버려진다 (멈춘 뒤 다시 눌러야 함). 불편하면 Phase 5에서 "입력 예약"을 검토한다.
- color 오브젝트(표지판)도 조사하면 런타임 `facing`이 바뀐다. 그리기가 방향을 쓰지 않아 겉모습은 그대로다. 방향 고정 속성은 필요해지면 정의에 더한다.
- Phase 5: 대사 데이터 형식, 대화 중 입력 잠금. `tryInteract`의 "반응"이 대화 시작으로 바뀌고, `isConfirmPressed`가 대화 넘기기에도 쓰인다.

---

## 완료: Phase 3 (브랜치 `feat/player-movement-collision`)

### 적용한 결정 (설계 검토 없이 추천안으로 적용, 필요하면 재검토)

- [x] 이동 속도: 한 칸 0.25초 (초당 4칸, `MOVE_SECONDS_PER_TILE`)
- [x] 방향키 동시 입력: 고정 우선순위 위 → 아래 → 왼쪽 → 오른쪽
- [x] 짧게 누르기: 바로 한 칸 이동 (제자리 방향 전환 없음)
- [x] 이동 중 입력: 무시 (칸 중간에서 꺾지 않음)
- [x] 통행 판정: lower 레이어만, 타일셋의 `passable`은 기본값 없는 필수 필드
- [x] 스프라이트: 48×64 시트 (4방향 × 서기/왼발/오른발), 스크립트로 생성

### 3-1. 칸 단위 이동 — `2c28842`
- [x] `player.ts`: 논리 위치(`tileX/Y`)와 표시 위치(보간) 분리
- [x] 이동 시작 시 도착 칸을 논리 위치로 (칸 예약)
- [x] 도착하고 남은 시간을 다음 이동에 이어 씀 (끊김 방지)
- [x] 막혀도 방향은 바뀜, 플레이어는 맵을 모르고 `canEnter` 함수만 받음

### 3-2. 타일 충돌 — `04b8415`
- [x] 타일셋 `passable` 필드와 검증
- [x] `tilemap.ts`의 `isPassable`: 맵 밖, 빈 칸, 통행 불가 타일은 막힘
- [x] F2 격자에서 통행 불가 칸 빨강 표시, 디버그에 앞 칸 정보

### 3-3. 스프라이트와 걷기 애니메이션 — `5b93f87`
- [x] `public/assets/player.png` 스프라이트 시트
- [x] `drawImage` 9인자로 시트에서 한 칸 잘라 그리기
- [x] 프레임을 타이머가 아니라 이동 상태(진행도, `stepCount`)에서 계산

### 다음 단계로 넘길 메모

- `canEnter`에 "그 칸에 NPC나 오브젝트가 있는가"를 더하면 오브젝트 충돌이 된다 (Phase 4).
- `getFacingTile`(앞 칸)은 조사 대상 탐색에 그대로 쓸 수 있다 (Phase 4).
- NPC가 생기면 캐릭터끼리 앞뒤 순서(y 정렬)가 필요하다. 지금은 플레이어 하나라 순서 문제가 없다.
- 웃는 얼굴(`testImage`)은 아직 임시 물체로 남아 있다. Phase 4에서 맵 오브젝트로 대체한다.
- 스프라이트 생성 스크립트는 저장소 밖(임시 폴더)에 있다. 이미지를 바꾸려면 직접 그리거나 다시 만들어야 한다.

---

## 완료: Phase 2 (브랜치 `feat/tilemap-camera`)

### 적용한 결정 (설계 검토 없이 추천안으로 적용, 필요하면 재검토)

- [x] 레이어 데이터: 1차원 숫자 배열, `(x, y)` = `data[y * width + x]`, `0` = 빈 칸. JSON은 한 줄이 맵의 한 행
- [x] 레이어 구성: `lower`, `upper` 두 개로 고정 (범용 N개 레이어 아님)
- [x] 타일셋: 별도 JSON 파일, 맵은 `"tileset": "basic"`처럼 이름으로 참조
- [x] JSON 검증: 직접 작성한 검증 함수. 틀리면 파일, 필드, (x, y)를 담은 메시지로 즉시 실패
- [x] 폴더: `src/` 평면 구조 유지 (`core/`, `map/` 분리는 보류)
- [x] 격자 토글 키: F2

### 2-1. 맵 데이터와 렌더링 — `031a790`
- [x] `public/data/maps/field.json` (30×20), `public/data/tilesets/basic.json`
- [x] `constants.ts`로 화면, 타일 크기 상수 분리
- [x] `assets.ts`: `loadJson` (`unknown` 반환, `response.ok` 확인)
- [x] `tilemap.ts`: 타입, `loadMap`(맵 → 타일셋 순서 로딩), `getTileId`, `drawLayer`, 검증

### 2-2. 카메라 — `8c08b8b`
- [x] `camera.ts`: 대상 중심 따라가기, 맵 경계에서 정지, 맵이 화면보다 작으면 가운데 정렬
- [x] `ctx.save` → `translate(-카메라)` → 월드 그리기 → `restore`
- [x] 컬링: 화면에 걸치는 칸만 그림 (300~336칸 / 600칸)

### 2-3. upper 레이어 — `25db7c5`
- [x] 타일 추가: 나무 밑동(lower), 나무 잎, 아치(upper)
- [x] 그리는 순서: lower → 물체, box → upper

### 2-4. 디버그 보강 — `502fa7c`
- [x] F2 격자 토글, box가 선 칸 강조 (1px `fillRect`)
- [x] box가 선 칸의 lower/upper 타일 이름 표시

### 다음 단계로 넘길 메모

- 맵 JSON 생성 스크립트는 저장소 밖(임시 폴더)에 있다. 이후 맵은 JSON을 직접 편집한다.
- 지금은 upper 레이어가 무조건 캐릭터를 덮는다. 나무 "앞"에 서도 잎이 머리를 덮을 수 있다. 캐릭터끼리의 앞뒤(y 정렬)는 Phase 4에서 다룬다.
- Phase 3에서 타일셋에 통행 가능 여부 필드를 추가하면 `parseTileset` 검증도 함께 고친다.
- 웃는 얼굴(`testImage`)은 임시 물체다. Phase 4에서 맵 오브젝트로 대체한다.

---

## 완료: Phase 0+1

### 확정한 결정

- [x] 프로젝트 루트: LOOM 폴더 자체
- [x] timestep: 가변 dt + 상한 0.1초 (`loop.ts`의 `MAX_DELTA_SECONDS`)
- [x] dt 단위: 초
- [x] 입력의 프레임 종료 처리: `main.ts`의 update 마지막에서 `endInputFrame()` 호출 (loop는 input을 모름)
- [x] 디버그 표시: HTML `<div>` 오버레이
- [x] 이미지 로딩: Phase 1에 포함
- [x] 작성 스타일: 루프, 입력, 디버그, 에셋은 클래스 대신 모듈 함수

### 단계 1. 개발 환경 — `d6956bd`
- [x] Node.js LTS 확인 (v24)
- [x] Vite `vanilla-ts` 템플릿 (Vite 8, TypeScript 7), `npm install`
- [x] 템플릿 잔여물 정리
- [x] git 저장소, GitHub 원격 저장소 연결

### 단계 2. Canvas와 픽셀 스케일링 — `ee9bca0`
- [x] 320×240 canvas, `image-rendering: pixelated`
- [x] 물리 픽셀(devicePixelRatio) 기준 정수 배율, 위치도 물리 픽셀에 정렬
- [x] 16×16 체크무늬 격자(20×15칸)와 네 모서리 표시

### 단계 3. 게임 루프 — `bcb9bdf`
- [x] `loop.ts`: rAF, dt(초), 상한 0.1초, update → render
- [x] 그릴 때만 좌표 반올림

### 단계 4. 키보드 입력 — `172d587`
- [x] `input.ts`: held / pressed, `event.code`, `event.repeat` 무시, `preventDefault`, blur 시 초기화
- [x] 방향키 이동과 Z키 색 변경 데모

### 단계 5. 디버그 표시 — `36d80fd`
- [x] `debug.ts`: FPS(0.5초 평균, `performance.now()` 기준), dt, 좌표, 배율

### 단계 6. 이미지 로딩 — `7b8ac77`
- [x] `assets.ts`: Promise 기반 `loadImage`, 실패 시 경로가 담긴 에러, `BASE_URL` 기준 경로
- [x] 최상위 `await`로 "로드 완료 → 루프 시작"
- [x] `imageSmoothingEnabled = false`

### 다음 단계로 넘길 메모

- 데모 사각형(`main.ts`의 `box`)은 Phase 3에서 Player로 대체한다.
- ~~`drawTestPattern`은 Phase 2에서 타일맵 렌더링으로 대체한다.~~ (2-1에서 완료)
- 파일이 늘어나면 `core/` 폴더로 `loop`, `input`, `assets`, `debug`를 옮길지 검토한다. (Phase 2에서는 보류)
- ~~맵 JSON을 `fetch`할 때도 `BASE_URL` 기준 경로를 쓴다.~~ (2-1에서 `loadJson`으로 적용)
